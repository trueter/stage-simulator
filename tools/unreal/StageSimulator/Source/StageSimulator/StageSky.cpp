#include "StageSky.h"

#include "Camera/PlayerCameraManager.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyLightComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/DirectionalLight.h"
#include "Engine/Engine.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/GameViewportClient.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/SkyLight.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "LessMotion.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Packed.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StagePlace.h"

static constexpr double GlideSeconds = 1.6;
// The haze that catches the light of the LEDs reaches this far, as Scripts/build.py of StageBuilder has set it. Beyond it the air takes on the colour of the sky, until nothing else is left
static constexpr float HazeEnds = 4000, FarAir = .07f;
static constexpr float SkyBegins = 2000000; // centimetres. The sky has its own air

// High above the city, the air begins further away and is much thinner, or it would hide everything
static constexpr float HighFrom = 10000, HighTo = 60000, HighHaze = 180000, HighAir = .0026f;

static FLinearColor ColourOf(const Stage::Three& C, float Times = 1) { return FLinearColor(C.X * Times, C.Y * Times, C.Z * Times); }

AStageSky::AStageSky() { PrimaryActorTick.bCanEverTick = true; }

FString AStageSky::Load()
{
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *FStagePlace::File(TEXT("sky.json")))) return TEXT("Data/sky.json is missing");
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/sky.json cannot be read");

	FSkyStock Stock;
	if (All->GetIntegerField(TEXT("wide")) != int32(Stage::HourSize) || !Unpack(All, TEXT("stars"), Stock.Stars) || !Unpack(All, TEXT("starCells"), Stock.StarCells)) return TEXT("Data/sky.json does not belong to this app");
	const auto Add = [this, &Stock](const FString& Theme, const TSharedPtr<FJsonObject>& Its)
	{
		TArray<Stage::Hour> Hours;
		TArray<FVector4f> Ranges;
		TArray<float> Outline;
		if (!Unpack(Its, TEXT("hours"), Hours) || !Unpack(Its, TEXT("ranges"), Ranges) || !Unpack(Its, TEXT("outline"), Outline)) return false;
		FPlace& One = Places.AddDefaulted_GetRef();
		One.Theme = Theme;
		One.Day.assign(Hours.GetData(), Hours.GetData() + Hours.Num());
		One.Rocks = {Stock.Ranges.Num() / 2, Ranges.Num() / 2, float(Its->GetNumberField(TEXT("highest"))), float(Its->GetNumberField(TEXT("green"))), float(Its->GetNumberField(TEXT("snow")))};
		for (int32 I = 0; I < Ranges.Num(); I += 2) Ranges[I].W += Stock.Outline.Num(); // its outline comes after those of the others
		Stock.Ranges.Append(Ranges);
		Stock.Outline.Append(Outline);
		return true;
	};
	if (!Add(FString(), All)) return TEXT("Data/sky.json does not belong to this app");
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("places")))
		if (const TSharedPtr<FJsonObject> One = V->AsObject(); !Add(One->GetStringField(TEXT("theme")), One)) return TEXT("Data/sky.json does not belong to this app");
	Stock.StarCellCount = All->GetIntegerField(TEXT("cells"));
	const auto& Axes = All->GetArrayField(TEXT("galaxy"));
	for (int32 I = 0; I < 3; I++) Stock.Galaxy[I] = FVector3f(float(Axes[I * 3]->AsNumber()), float(Axes[I * 3 + 1]->AsNumber()), float(Axes[I * 3 + 2]->AsNumber()));
	const auto& Axis = All->GetArrayField(TEXT("compass"));
	Stock.North = North = FVector2f(float(Axis[0]->AsNumber()), float(Axis[1]->AsNumber()));
	Stock.East = East = FVector2f(float(Axis[2]->AsNumber()), float(Axis[3]->AsNumber()));
	const auto Read = [&All](const TCHAR* Name, TArray<FMoment>& Out)
	{
		for (const auto& V : All->GetArrayField(Name)) Out.Add({V->AsArray()[0]->AsNumber(), FText::FromString(V->AsArray()[1]->AsString())});
	};
	Read(TEXT("parts"), Parts);
	Read(TEXT("moments"), Buttons);
	CandelaPerUnit = float(All->GetNumberField(TEXT("candelaPerUnit")));
	Clock = All->GetNumberField(TEXT("opens"));
	Pass = FSceneViewExtensions::NewExtension<FSkyPass>(GetWorld(), MoveTemp(Stock));
	return FString();
}

FString AStageSky::Begin()
{
	const FString Problem = Load();
	if (!Problem.IsEmpty()) return Problem;
	Noise = LoadObject<UTexture2D>(nullptr, TEXT("/Game/Sky/Noise.Noise"));
	Galaxy = LoadObject<UTexture2D>(nullptr, TEXT("/Game/Sky/Galaxy.Galaxy"));
	for (TActorIterator<ADirectionalLight> It(GetWorld()); It; ++It) Sun = Cast<UDirectionalLightComponent>(It->GetLightComponent());
	for (TActorIterator<ASkyLight> It(GetWorld()); It; ++It) Above = It->GetLightComponent();
	for (TActorIterator<AExponentialHeightFog> It(GetWorld()); It; ++It) Air = It->GetComponent();
	for (TActorIterator<APostProcessVolume> It(GetWorld()); It; ++It) Exposure = *It;
	if (!Noise || !Galaxy || !Sun || !Above || !Air || !Exposure) return TEXT("The level is older than this app and has no sky yet. Make it again with app.sh");

	Sun->SetLightingChannels(true, true, false); // it alone is on the second one, for the shadows from MakeShade
	Air->FogCutoffDistance = SkyBegins;
	float Wanted = 0; // -StageHour=15.8
	if (FParse::Value(FCommandLine::Get(), TEXT("StageHour="), Wanted)) SetHour(Wanted);
	Shine();
	return FString();
}

void AStageSky::EndPlay(const EEndPlayReason::Type Reason)
{
	Pass.Reset();
	Super::EndPlay(Reason);
}

void AStageSky::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Pass || !Sun) return;
	if (Glide < 1)
	{
		Glide = FMath::Min(1., Glide + Seconds / GlideSeconds);
		const double At = From + Way * Glide * Glide * (3 - 2 * Glide), Rest = Glide;
		SetHour(At);
		Glide = Rest;
	}
	const APlayerController* Player = GetWorld()->GetFirstPlayerController();
	const float Climbed = Player && Player->PlayerCameraManager ? FMath::SmoothStep(HighFrom, HighTo, float(Player->PlayerCameraManager->GetCameraLocation().Z)) : 0;
	if (Climbed != Up)
	{
		Up = Climbed;
		bChanged = true;
	}
	if (bChanged) Shine();
	if (!GEngine->GameViewport || !GEngine->GameViewport->bDisableWorldRendering) Passed += Seconds; // not during a pause
	Pass->Show({Now, Balance.Candela, CloudShare, float(Passed * .0016), Places[Here].Rocks}, Noise, Galaxy);
}

/** Sun or moon, the sky's light, the air and the exposure for this time. */
void AStageSky::Shine()
{
	bChanged = false;
	Now = Stage::HourAt(Places[Here].Day, Clock);
	Balance = Stage::BalanceAt(Now, CandelaPerUnit);
	const float Dark = Now.Night * Now.Night;

	Sun->SetWorldRotation((-FVector(Now.KeyDir.X, Now.KeyDir.Z, Now.KeyDir.Y)).Rotation()); // it shines away from where it stands
	Sun->SetLightColor(ColourOf(Now.KeyColour));
	Sun->SetIntensity(Now.KeyStrength * Balance.Candela);

	const float More = .1f * Now.Night * Up; // as on the page: from high above there is little else to see by
	const FLinearColor Arrives = ColourOf(Now.Above, Now.Ambient) + FLinearColor(More, More, More * 1.25f);
	const float Top = FMath::Max3(Arrives.R, Arrives.G, Arrives.B);
	Above->SetLightColor(FLinearColor(Arrives.R / Top, Arrives.G / Top, Arrives.B / Top));
	Above->SetIntensity(Top * Balance.Candela * 2 / UE_PI); // the page says how much light arrives, Unreal how bright the sky is: PI times less. And the engine's cube map is mid grey

	Air->FogDensity = FarAir * FMath::Pow(HighAir / FarAir, Up);
	Air->StartDistance = FMath::Lerp(HazeEnds, HighHaze, Up);
	Air->FogInscatteringLuminance = ColourOf(Now.Fog, Balance.Candela);
	Air->VolumetricFogExtinctionScale = .02f / FarAir * (HazeShare / .4f) * (.1f + .9f * Dark); // as on the page, dust shows in the light of the LEDs, and hardly by day
	Air->MarkRenderStateDirty();

	Exposure->Settings.bOverride_AutoExposureBias = true;
	Exposure->Settings.AutoExposureBias = Balance.Steps + FMath::Log2(1 + 5 * Now.Night * Up);
}

void AStageSky::StandIn(const FString& Theme)
{
	Here = FMath::Max(0, Places.IndexOfByPredicate([&Theme](const FPlace& One) { return One.Theme == Theme; }));
	bChanged = true;
}

void AStageSky::SetHour(double Hour)
{
	Glide = 1;
	Clock = Hour - FMath::FloorToDouble(Hour / 24) * 24;
	bChanged = true;
}

void AStageSky::GlideTo(double Hour)
{
	if (Stage::WantsLessMotion())
	{
		SetHour(Hour);
		return;
	}
	From = Clock;
	Way = Hour - From - FMath::FloorToDouble((Hour - From) / 24) * 24;
	if (Way > 12) Way -= 24;
	Glide = 0;
}

FText AStageSky::ClockText() const
{
	const int32 Minutes = FMath::RoundToInt(Clock * 60) % 1440;
	return FText::FromString(FString::Printf(TEXT("%02d:%02d"), Minutes / 60, Minutes % 60));
}

FText AStageSky::PartOfDay() const
{
	FText Name;
	for (const FMoment& Part : Parts)
		if (Part.Hour <= Clock) Name = Part.Name;
	return Name;
}

void AStageSky::SetClouds(float Share) { CloudShare = FMath::Clamp(Share, 0.f, 1.f); }

void AStageSky::SetHaze(float Share)
{
	HazeShare = FMath::Clamp(Share, 0.f, 1.f);
	bChanged = true;
}
