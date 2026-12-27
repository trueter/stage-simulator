#include "StageOpening.h"

#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "LastPicked.h"
#include "LessMotion.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageCamera.h"
#include "StageFlight.h"
#include "StageLaser.h"
#include "StageShow.h"
#include "StageWorms.h"

static constexpr double LongestFrame = .1; // seconds. After a hiccup it goes on from where it was
static constexpr double LongestWait = 10;  // seconds for the light demos to be read. Without them there is nothing to open with
static constexpr int32 FirstFrames = 5;    // the first ones after the start take longest, so they show the dark stage

/** Centimetres with z up to metres with y up, and back. */
static Stage::OpeningEye EyeOf(const FStageView& View)
{
	return {{View.At.X / 100, View.At.Z / 100, View.At.Y / 100}, {View.Look.X / 100, View.Look.Z / 100, View.Look.Y / 100}, View.Fov};
}

static FStageView ViewOf(const Stage::OpeningEye& Eye)
{
	FStageView View;
	View.At = FVector(Eye.At[0], Eye.At[2], Eye.At[1]) * 100;
	View.Look = FVector(Eye.Look[0], Eye.Look[2], Eye.Look[1]) * 100;
	View.Fov = Eye.Fov;
	return View;
}

AStageOpening::AStageOpening() { PrimaryActorTick.bCanEverTick = true; }

bool AStageOpening::ComesAtStart()
{
	FString Given;
	return !FLastPicked::IsATest() && !Stage::WantsLessMotion() && !FParse::Param(FCommandLine::Get(), TEXT("StageResume")) && !FParse::Value(FCommandLine::Get(), TEXT("StageDemo="), Given);
}

bool AStageOpening::IsFirst() { return FLastPicked::Read(FLastPicked::Arrived).IsEmpty(); }

FString AStageOpening::Begin(const FStageData& Data, AStageCamera* InCamera, AStageShow* InShow, AStageLaser* InLaser, AStageFlight* InFlight, AStageWorms* InWorms)
{
	Camera = InCamera;
	Show = InShow;
	Laser = InLaser;
	Flight = InFlight;
	Worms = InWorms;
	if (Data.Views.IsEmpty()) return FString(); // the stage itself is missing, which the window says already
	First = Data.Views[0];
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/opening.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/opening.json is missing or cannot be read. Build the app again");

	const auto Three = [](const TSharedPtr<FJsonObject>& From, const TCHAR* Name, double* Out)
	{
		const TArray<TSharedPtr<FJsonValue>>& Numbers = From->GetArrayField(Name);
		for (int32 I = 0; I < 3 && I < Numbers.Num(); I++) Out[I] = Numbers[I]->AsNumber();
	};
	const TSharedPtr<FJsonObject> Way = All->GetObjectField(TEXT("arrives")), From = Way->GetObjectField(TEXT("from")), By = Way->GetObjectField(TEXT("by"));
	Its.Long = All->GetNumberField(TEXT("long"));
	Its.Quick = All->GetNumberField(TEXT("quick"));
	const TArray<TSharedPtr<FJsonValue>>& Rise = All->GetArrayField(TEXT("laser"));
	for (int32 I = 0; I < 2 && I < Rise.Num(); I++) Its.Laser[I] = Rise[I]->AsNumber();
	Its.Seconds = Way->GetNumberField(TEXT("seconds"));
	Its.Dark = Way->GetNumberField(TEXT("dark"));
	Three(From, TEXT("at"), Its.From.At);
	Three(From, TEXT("look"), Its.From.Look);
	Its.From.Fov = From->GetNumberField(TEXT("fov"));
	Three(By, TEXT("at"), Its.By.At);
	Three(By, TEXT("look"), Its.By.Look);
	bThere = Camera.IsValid() && Show.IsValid() && Laser.IsValid();
	if (InCamera) InCamera->AddTickPrerequisiteActor(this); // so that it is where this wants it in the same frame
	return FString();
}

FString AStageOpening::Play(bool bFirst)
{
	if (!bThere) return TEXT("The app has no opening. Its window says why");
	if (Stage::WantsLessMotion()) return TEXT("The computer is set to less motion, so the app has no opening");
	if (Show->Runs().Now() == Stage::Runner::MadMapper) return TEXT("MadMapper runs the lights. Give them to the demo first");
	if (!bFirst && Camera->Now().bHigh) return TEXT("The camera is high above the city, where no light shows");
	if (Show->Picked() < 0) return TEXT("No light demo plays, so there is nothing to open with. Play one first");
	End();
	if (Flight.IsValid()) Flight->Stop();
	if (Worms.IsValid() && Worms->IsOn()) Worms->Stop();
	Show->Run(Stage::Runner::Demo);
	if (bFirst) Camera->GoTo(First, true);
	Goal = Camera->Now();
	bArrives = bFirst;
	bOn = true;
	bSettled = false;
	T = Waited = 0;
	Frames = 0;
	Show->Open(0);
	Laser->Open(0);
	Camera->Lead(true, true);
	Camera->Put(ViewOf(Its.EyeAt(bArrives, 0, EyeOf(Goal))));
	return FString();
}

void AStageOpening::End(bool bSettle)
{
	if (!bOn) return;
	bOn = false;
	bSettled = bSettle;
	if (bArrives) FLastPicked::Keep(FLastPicked::Arrived, TEXT("yes"));
	if (Show.IsValid()) Show->Open(-1);
	if (Laser.IsValid()) Laser->Open(1);
	if (bSettle && Camera.IsValid()) Camera->Join(Goal);
}

bool AStageOpening::IsInTheWay() const
{
	return Show->Runs().Now() != Stage::Runner::Demo || Show->Picked() < 0 || (Flight.IsValid() && Flight->Clock().IsOn()) || (Worms.IsValid() && Worms->IsOn());
}

void AStageOpening::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!bOn) return;
	if (!Camera.IsValid() || !Show.IsValid() || !Laser.IsValid()) return End(false);
	const bool bTaken = !Camera->IsLed(); // a view or a hand has it
	if (IsInTheWay() || bTaken) return End(!bTaken);
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return End(); // plan mode
	Frames++;
	if (!Show->IsDrawn() || Frames <= FirstFrames)
	{
		Waited += Seconds;
		if (Waited > LongestWait) End();
		return;
	}
	T += FMath::Min(double(Seconds), LongestFrame);
	if (T >= Its.For(bArrives)) return End();
	Show->Open(Its.LightsAt(bArrives, T));
	Laser->Open(Its.LaserAt(bArrives, T));
	Camera->Put(ViewOf(Its.EyeAt(bArrives, T, EyeOf(Goal))));
}
