#include "StageFlight.h"

#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageCamera.h"
#include "StageLaser.h"
#include "StageShow.h"
#include "StageSky.h"

#define LOCTEXT_NAMESPACE "StageFlight"

// Seconds, as in packages/viewer/src/viewer.ts: how long the camera takes into the flight at the start, after a step to another part, and when somebody lets it fly along again
static constexpr double ShortestJoin = 2.5, LongestJoin = 5, StepJoin = 1.6, BackJoin = 2.2;
static constexpr double JoinSpeed = 4;     // metres a second
static constexpr double LongestFrame = .1; // seconds. After a hiccup it goes on from where it was
static constexpr double LooksAhead = 900;  // centimetres, to the point that the camera turns round when somebody takes it

static Stage::FlightPose PoseOf(const FStageView& View)
{
	const FVector To = View.Look - View.At;
	return {View.At.X / 100, View.At.Z / 100, View.At.Y / 100, FMath::Atan2(To.X, To.Y), FMath::Atan2(To.Z, FMath::Sqrt(To.X * To.X + To.Y * To.Y)), View.Fov};
}

static FStageView LookFrom(const Stage::FlightPose& Pose)
{
	FStageView View;
	View.At = FVector(Pose.X, Pose.Z, Pose.Y) * 100;
	View.Look = View.At + FVector(FMath::Sin(Pose.Pan) * FMath::Cos(Pose.Tilt), FMath::Cos(Pose.Pan) * FMath::Cos(Pose.Tilt), FMath::Sin(Pose.Tilt)) * LooksAhead;
	View.Fov = Pose.Lens;
	return View;
}

AStageFlight::AStageFlight() { PrimaryActorTick.bCanEverTick = true; }

FString AStageFlight::Begin(const FStageData& Data, AStageCamera* InCamera, AStageShow* InShow, AStageSky* InSky, AStageLaser* InLaser, const TArray<AActor*>& InMoving)
{
	Camera = InCamera;
	Show = InShow;
	Sky = InSky;
	Laser = InLaser;
	for (AActor* One : InMoving) Moving.Add(One);
	if (Data.Views.IsEmpty()) return FString(); // the stage itself is missing, which the window says already
	First = Data.Views[0];
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/flight.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/flight.json is missing or cannot be read");

	const auto Numbers = [](const TArray<TSharedPtr<FJsonValue>>& From)
	{
		std::vector<double> Out;
		for (const TSharedPtr<FJsonValue>& V : From) Out.push_back(V->AsNumber());
		return Out;
	};
	const TSharedPtr<FJsonObject> Curves = All->GetObjectField(TEXT("curves"));
	const auto Read = [&](const TCHAR* Name)
	{
		const TSharedPtr<FJsonObject> One = Curves->GetObjectField(Name);
		return Stage::FlightCurve{Numbers(One->GetArrayField(TEXT("at"))), Numbers(One->GetArrayField(TEXT("slope")))};
	};
	Way.Seconds = Numbers(All->GetArrayField(TEXT("seconds")));
	Way.Pace = All->GetNumberField(TEXT("pace"));
	Way.Hour = Read(TEXT("hour"));
	Way.X = Read(TEXT("x"));
	Way.Y = Read(TEXT("y"));
	Way.Z = Read(TEXT("z"));
	Way.Pan = Read(TEXT("pan"));
	Way.Tilt = Read(TEXT("tilt"));
	Way.Lens = Read(TEXT("lens"));
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("parts")))
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		Way.Parts.push_back(One->GetNumberField(TEXT("from")));
		FCue& Cue = Cues.AddDefaulted_GetRef();
		Cue.Demo = One->GetIntegerField(TEXT("program"));
		const TSharedPtr<FJsonObject>* Beams = nullptr;
		Cue.Laser.bOn = One->TryGetObjectField(TEXT("laser"), Beams);
		if (!Cue.Laser.bOn) continue;
		const TArray<TSharedPtr<FJsonValue>>& Light = (*Beams)->GetArrayField(TEXT("light"));
		Cue.Laser.Pattern = Stage::LaserPattern((*Beams)->GetIntegerField(TEXT("pattern")));
		Cue.Laser.bRainbow = Light.Num() < 3;
		for (int32 I = 0; I < 3 && !Cue.Laser.bRainbow; I++) Cue.Laser.Colour[I] = float(Light[I]->AsNumber());
		Cue.Laser.Beams = (*Beams)->GetNumberField(TEXT("beams"));
		Cue.Laser.Spread = (*Beams)->GetNumberField(TEXT("spread"));
		Cue.Laser.Tilt = (*Beams)->GetNumberField(TEXT("tilt"));
	}
	if (InCamera) InCamera->AddTickPrerequisiteActor(this); // so that it is where the flight wants it in the same frame
	return FString();
}

FText AStageFlight::Shows(int32 Number) const
{
	if (!IsThere() || !Cues.IsValidIndex(Number)) return FText();
	const FCue& Cue = Cues[Number];
	const TArray<FText>& Demos = Show->Demos();
	const FText Name = Demos.IsValidIndex(Cue.Demo) ? Demos[Cue.Demo] : FText(); // the names come a moment after the start
	const int32 Pattern = int32(Cue.Laser.Pattern);
	return Cue.Laser.bOn && Laser->Patterns().IsValidIndex(Pattern) ? FText::Format(LOCTEXT("WithLaser", "{0}, laser: {1}"), Name, Laser->Patterns()[Pattern]) : Name;
}

// ---- Buttons ----
void AStageFlight::Play()
{
	if (!IsThere() || Its.IsOn()) return;
	Its.Start(Way);
	const Stage::FlightMoment Now = Way.At(Its.Now());
	Camera->Lead(true);
	Laser->Lead(true);
	Show->Look().Lead(true);
	TurnFrom = Its.Now();
	TurnLong = FMath::Clamp(FVector::Dist(Here().At, LookFrom(Now.Pose).At) / 100 / JoinSpeed, ShortestJoin, LongestJoin);
	Join(TurnLong);
	TurnBy = FMath::Fmod(Sky->Hour() - FMath::Fmod(Now.Hour, 24.) + 36, 24.) - 12;
	Sky->SetHour(Sky->Hour()); // if it was on its way to another time, that ends
	Hour = Sky->Hour();
	Asked = -1;
	Picks = Show->Picks();
	Told = -1;
}

void AStageFlight::Stop()
{
	if (!Its.IsOn()) return;
	Its.Stop();
	Joining.End();
	TurnLong = 0;
	if (!IsThere()) return;
	Hold(false);
	Camera->Lead(false);
	Laser->Lead(false);
	Show->Look().Lead(false);
}

void AStageFlight::Follow(bool bIt)
{
	if (!IsThere() || bIt == Its.IsFollowing()) return;
	Its.Follow(bIt);
	Camera->Lead(Its.IsFollowing());
	if (Its.IsFollowing()) Join(BackJoin);
}

void AStageFlight::Seek(double Second)
{
	if (!IsThere()) return;
	Its.Seek(Way, Second);
	Joining.End(); // whoever drags the slider wants to see that place at once
	TurnLong = 0;
}

void AStageFlight::GoToPart(int32 Number)
{
	if (!IsThere() || !Cues.IsValidIndex(Number)) return;
	Its.Seek(Way, Begins(Number));
	Jumped();
}

void AStageFlight::Next()
{
	if (!IsThere()) return;
	Its.Next(Way);
	Jumped();
}

void AStageFlight::Previous()
{
	if (!IsThere()) return;
	Its.Previous(Way);
	Jumped();
}

void AStageFlight::Jumped()
{
	TurnLong = 0;
	if (Its.IsFollowing()) Join(StepJoin);
}

void AStageFlight::Join(double Seconds)
{
	Joining.Begin(PoseOf(Here()), Seconds, Its.IsPaused());
}

/** Where the flight takes the camera over. From high above the city it would be a long way, so it begins at the first view then. */
FStageView AStageFlight::Here() const
{
	const FStageView Now = Camera->Now();
	return Now.bHigh ? First : Now;
}

/** The lights, the laser and the mirror balls stand still with the flight. */
void AStageFlight::Hold(bool bIt)
{
	Show->Hold(bIt);
	for (const TWeakObjectPtr<AActor>& One : Moving)
		if (One.IsValid()) One->CustomTimeDilation = bIt ? 0 : 1;
}

// ---- Every frame ----
void AStageFlight::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Its.IsOn() || !IsThere()) return;
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return; // a pause, or plan mode
	if (Show->Picks() != Picks || Sky->IsGliding() || Sky->Hour() != Hour) // somebody picked a light demo, a pattern or a time, and takes over
	{
		Stop();
		return;
	}
	if (!Camera->IsLed()) Its.Follow(false);
	const double Passed = FMath::Min(double(Seconds), LongestFrame);
	if (Its.Step(Way, Passed))
	{
		Stop();
		return;
	}
	Hold(Its.IsPaused());

	const Stage::FlightMoment Now = Way.At(Its.Now());
	const double Still = TurnLong > 0 ? 1 - Stage::Ease((Its.Now() - TurnFrom) / TurnLong) : 0;
	if (const double Wanted = Now.Hour + Still * TurnBy; Wanted != Asked)
	{
		Asked = Wanted;
		Sky->SetHour(Wanted);
		Hour = Sky->Hour();
	}
	if (Show->IsDataArriving()) Told = -1; // live light data goes first. The light demo comes back when it ends
	else if (Now.Part != Told)
	{
		Told = Now.Part;
		Show->Pick(Cues[Told].Demo);
		Picks = Show->Picks();
	}
	Laser->Cue(Cues[Now.Part].Laser, Now.Laser);
	if (Its.IsFollowing()) Camera->Put(LookFrom(Joining.Step(Now.Pose, Passed, Its.IsPaused())));
}

#undef LOCTEXT_NAMESPACE
