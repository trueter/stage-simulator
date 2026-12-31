#include "StageLaser.h"

#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "LaserPass.h"
#include "LightLook.h"
#include "Misc/Base64.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageShow.h"
#include "StageSky.h"

#define LOCTEXT_NAMESPACE "StageLaser"

/** In the order of ELaserPart. */
static constexpr double Stage::LaserSettings::* LaserNumbers[AStageLaser::Parts] = {&Stage::LaserSettings::Beams, &Stage::LaserSettings::Spread, &Stage::LaserSettings::Tilt, &Stage::LaserSettings::Rotation, &Stage::LaserSettings::Speed, &Stage::LaserSettings::Bright};

AStageLaser::AStageLaser() { PrimaryActorTick.bCanEverTick = true; }

FString AStageLaser::Begin(AStageShow* InShow, AStageSky* InSky)
{
	Show = InShow;
	Sky = InSky;
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/laser.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/laser.json is missing or cannot be read");

	const auto& From = All->GetArrayField(TEXT("from"));
	const auto& Roof = All->GetArrayField(TEXT("roof"));
	for (int32 I = 0; I < 3; I++) Room.From[I] = From[I]->AsNumber();
	Room.Left = Roof[0]->AsNumber();
	Room.Back = Roof[1]->AsNumber();
	Room.Right = Roof[2]->AsNumber();
	Room.Front = Roof[3]->AsNumber();
	Room.Grid = All->GetIntegerField(TEXT("grid"));
	TArray<uint8> Bytes;
	if (!FBase64::Decode(All->GetStringField(TEXT("heights")), Bytes) || Bytes.Num() != Room.Grid * Room.Grid * int32(sizeof(float))) return TEXT("Data/laser.json does not belong to this app");
	Room.Heights.resize(size_t(Room.Grid) * size_t(Room.Grid));
	FMemory::Memcpy(Room.Heights.data(), Bytes.GetData(), Bytes.Num());
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("blocks")))
	{
		const auto& Numbers = V->AsArray();
		Stage::LaserBlock Block;
		for (int32 I = 0; I < 12; I++) Block.Back[I] = Numbers[I]->AsNumber();
		for (int32 I = 0; I < 6; I++) Block.Edges[I] = Numbers[12 + I]->AsNumber();
		AllBlocks.push_back(Block);
	}
	Room.Blocks = AllBlocks;
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("parts"))) PartOf.Add(V->AsString());
	if (size_t(PartOf.Num()) != AllBlocks.size()) return TEXT("Data/laser.json does not belong to this app");

	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("patterns")))
	{
		PatternNames.Add(FText::FromString(V->AsObject()->GetStringField(TEXT("name"))));
		Usual.Add(V->AsObject()->GetNumberField(TEXT("turn")));
	}
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("colors")))
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		const auto& Light = One->GetArrayField(TEXT("light"));
		FColour Next;
		Next.Name = FText::FromString(One->GetStringField(TEXT("name")));
		Next.bRainbow = Light.Num() < 3;
		if (!Next.bRainbow) Next.Light = FLinearColor(float(Light[0]->AsNumber()), float(Light[1]->AsNumber()), float(Light[2]->AsNumber()));
		Known.Add(Next);
	}

	static const TCHAR* const Names[Parts] = {TEXT("beams"), TEXT("spread"), TEXT("tilt"), TEXT("turn"), TEXT("speed"), TEXT("bright")};
	const TSharedPtr<FJsonObject> Limits = All->GetObjectField(TEXT("ranges")), Opens = All->GetObjectField(TEXT("opens"));
	for (int32 I = 0; I < Parts; I++)
	{
		const TSharedPtr<FJsonObject> One = Limits->GetObjectField(Names[I]);
		Ranges[I].Least = One->GetNumberField(TEXT("min"));
		Ranges[I].Most = One->GetNumberField(TEXT("max"));
		Ranges[I].Step = One->GetNumberField(TEXT("step"));
		Set(ELaserPart(I), Opens->GetNumberField(Names[I]));
	}
	bOwnRotation = false;
	Its.bOn = Opens->GetBoolField(TEXT("on"));
	Usually = Opens->GetIntegerField(TEXT("color"));
	SetColour(Usually);
	Pass = FSceneViewExtensions::NewExtension<FLaserPass>(GetWorld());
	return FString();
}

void AStageLaser::EndPlay(const EEndPlayReason::Type Reason)
{
	Pass.Reset();
	Super::EndPlay(Reason);
}

void AStageLaser::Lead(bool bIt)
{
	bLed = bLeads = bIt;
	Cued.bOn = false;
}

void AStageLaser::Cue(const Stage::LaserSettings& Wanted, double Bright)
{
	Cued = Wanted;
	const int32 Number = int32(Wanted.Pattern);
	Cued.Rotation = Usual.IsValidIndex(Number) ? Usual[Number] : 0;
	CuedBright = Bright;
}

void AStageLaser::Take()
{
	bLed = false;
	bTaken = true;
}

bool AStageLaser::IsPlayed() const { return !bLed && !bTaken && Show.IsValid() && Show->IsPlayedLive(); }

bool AStageLaser::CanFollow() const { return bLeads || (Show.IsValid() && Show->IsPlayedLive()); }

void AStageLaser::Follow(bool bIt)
{
	if (!bIt) return Take();
	bLed = bLeads;
	bTaken = false;
}

int32 AStageLaser::PatternNow() const
{
	if (!Its.bOn || IsHeldBack() || IsAway()) return -1;
	if (IsPlayed()) return int32(Show->PlayNow().LaserPattern);
	return bLed && !Cued.bOn ? -1 : int32((bLed ? Cued : Its).Pattern);
}

void AStageLaser::SetPattern(int32 Number)
{
	Take();
	if (!PatternNames.IsValidIndex(Number)) return;
	Its.Pattern = Stage::LaserPattern(Number);
	if (!bOwnRotation) Its.Rotation = Usual[Number];
}

void AStageLaser::SetColour(int32 Number)
{
	Take();
	Dye(Number);
}

void AStageLaser::Dye(int32 Number)
{
	if (!Known.IsValidIndex(Number)) return;
	Picked = Number;
	const FColour& Wanted = Known[Number];
	Its.bRainbow = Wanted.bRainbow;
	Its.Colour[0] = Wanted.Light.R;
	Its.Colour[1] = Wanted.Light.G;
	Its.Colour[2] = Wanted.Light.B;
}

double AStageLaser::Get(ELaserPart Part) const { return Its.*LaserNumbers[int32(Part)]; }

void AStageLaser::Set(ELaserPart Part, double Value)
{
	const FRange& Limits = Range(Part);
	if (Part != ELaserPart::Bright && (Part != ELaserPart::Speed || IsPlayed())) Take(); // the flight goes on with another speed, but the live show has its own
	if (Part == ELaserPart::Rotation) bOwnRotation = true;
	Its.*LaserNumbers[int32(Part)] = FMath::Clamp(Limits.Least + FMath::RoundToDouble((Value - Limits.Least) / Limits.Step) * Limits.Step, Limits.Least, Limits.Most);
}

bool AStageLaser::IsAway() const { return Show.IsValid() && Show->Parts().IsHidden(TEXT("Laser")); }

bool AStageLaser::IsHeldBack() const { return Its.bOn && Show.IsValid() && (Show->IsFromOutside() || Show->IsSafeLight() || Show->IsBlackout() || Show->Check().HidesLaser()); }

FText AStageLaser::Dark() const
{
	if (IsAway()) return LOCTEXT("Away", "Hidden, under Show and hide");
	if (!IsHeldBack() || Show->IsBlackout()) return FText(); // words that come and go with every blackout would only push the buttons about
	if (Show->Check().HidesLaser()) return LOCTEXT("Alone", "Dark while other lights show alone");
	return Show->IsSafeLight() ? LOCTEXT("Safe", "Dark while the safe light shows") : LOCTEXT("Data", "Dark while light data arrives, which has nothing for the laser");
}

void AStageLaser::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Pass || !Sky.IsValid()) return;
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return; // a pause
	if (Show.IsValid() && !Show->Look().Themes().IsEmpty())
	{
		const int32 Next = Show->Look().Themes()[Show->Look().Theme()].Laser;
		if (Next != Usually && Picked == Usually) Dye(Next); // somebody who has picked a colour keeps it
		Usually = Next;
		if (Wears != Show->Look().Theme()) // what the theme does without stops no beams
		{
			Wears = Show->Look().Theme();
			Room.Blocks.clear();
			for (int32 I = 0; I < PartOf.Num(); I++)
				if (!Show->Look().Worn()->Without.Contains(PartOf[I])) Room.Blocks.push_back(AllBlocks[size_t(I)]);
		}
	}
	const double Step = Seconds * (Show.IsValid() ? Show->Look().Pace() : 1);
	Passed += Step;
	FLaserNow Now;
	Stage::LaserSettings L = bLed ? Cued : Its;
	if (bLed)
	{
		L.bOn = Its.bOn && Cued.bOn;
		L.Speed = Its.Speed;
		L.Bright = Its.Bright * CuedBright;
	}
	if (!Show.IsValid() || !Show->IsPlayedLive()) bTaken = false; // the next live show has it again
	if (IsPlayed())
	{
		const Stage::LiveNow& Played = Show->PlayNow();
		L.bOn = Its.bOn && Played.LaserPattern >= 0;
		if (L.bOn) L.Pattern = Stage::LaserPattern(int32(Played.LaserPattern));
		L.bRainbow = false;
		for (int32 I = 0; I < 3; I++) L.Colour[I] = Played.LaserColour[I];
		L.Beams = Played.LaserBeams;
		L.Spread = Played.LaserSpread;
		L.Tilt = Played.LaserTilt;
		L.Rotation = Played.LaserTurn;
		L.Bright = Its.Bright * Played.LaserBright;
		// the show says 40 times a second where the pattern is. In between it goes on here, so that it moves in every frame
		Moved += Seconds * Played.LaserRate;
		const double Off = Played.LaserMoved - Moved;
		Moved += FMath::Abs(Off) > .3 ? Off : Off * (1 - FMath::Exp(-4. * Seconds));
	}
	else Moved += Step * L.Speed;
	L.bOn &= Opened > 0;
	L.Bright *= Opened;
	Turned = Stage::TurnFurther(L.Pattern == Last ? Turned : 0, L.Rotation, Step); // a new pattern begins level
	Last = L.Pattern;
	L.Speed = 1; // it is in Moved
	if (L.bOn && !IsHeldBack() && !IsAway())
	{
		const float Night = Sky->Light().Night;
		Now.Beams = Stage::BeamsNow(L, Moved, Turned, Room);
		Now.From = FVector3f(float(Room.From[0]), float(Room.From[1]), float(Room.From[2]));
		Now.bSheet = Stage::IsSheet(L.Pattern);
		Now.Time = float(FMath::Fmod(Passed, 10000.));
		Now.InDust = Stage::DustLight(L, Night) * Sky->Candela();
		Now.OnThings = Stage::SpotLight(L, Night) * Sky->Candela();
		float Glow[3];
		Stage::GlowLight(L, Passed, Night, Sky->High() < 1 ? Sky->Haze() : 0, Glow);
		Now.Glow = FVector3f(Glow[0], Glow[1], Glow[2]) * Sky->Candela();
	}
	Pass->Show(MoveTemp(Now), Sky->NoisePicture());
}

#undef LOCTEXT_NAMESPACE
