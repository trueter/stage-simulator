#include "StageSky.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/DirectionalLight.h"
#include "Engine/Engine.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/GameViewportClient.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInterface.h"
#include "Misc/Base64.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "SkyPass.h"

static constexpr double GlideSeconds = 1.6;
// The haze that catches the light of the LEDs reaches this far, as Scripts/build.py of StageTest has set it. Beyond it the air takes on the colour of the sky, until nothing else is left
static constexpr float HazeEnds = 4000, FarAir = .07f;
static constexpr float SkyBegins = 2000000; // centimetres. The sky has its own air

static constexpr float PlainWide = 20000; // metres from edge to edge

static FLinearColor ColourOf(const Stage::Three& C, float Times = 1) { return FLinearColor(C.X * Times, C.Y * Times, C.Z * Times); }

AStageSky::AStageSky() { PrimaryActorTick.bCanEverTick = true; }

/** Numbers that sky.ts has packed into a line of text. */
template <class T>
static bool Unpack(const TSharedPtr<FJsonObject>& All, const TCHAR* Name, TArray<T>& Out)
{
	TArray<uint8> Bytes;
	if (!FBase64::Decode(All->GetStringField(Name), Bytes) || Bytes.IsEmpty() || Bytes.Num() % sizeof(T)) return false;
	Out.SetNumUninitialized(Bytes.Num() / sizeof(T));
	FMemory::Memcpy(Out.GetData(), Bytes.GetData(), Bytes.Num());
	return true;
}

FString AStageSky::Load()
{
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/sky.json")))) return TEXT("Data/sky.json is missing");
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/sky.json cannot be read");

	TArray<Stage::Hour> Hours;
	FSkyStock Stock;
	if (All->GetIntegerField(TEXT("wide")) != int32(Stage::HourSize) || !Unpack(All, TEXT("hours"), Hours) || !Unpack(All, TEXT("stars"), Stock.Stars) || !Unpack(All, TEXT("starCells"), Stock.StarCells)
		|| !Unpack(All, TEXT("ranges"), Stock.Ranges) || !Unpack(All, TEXT("outline"), Stock.Outline)) return TEXT("Data/sky.json does not belong to this app");
	Day.assign(Hours.GetData(), Hours.GetData() + Hours.Num());
	Stock.StarCellCount = All->GetIntegerField(TEXT("cells"));
	Stock.Highest = float(All->GetNumberField(TEXT("highest")));
	const auto& Axes = All->GetArrayField(TEXT("galaxy"));
	for (int32 I = 0; I < 3; I++) Stock.Galaxy[I] = FVector3f(float(Axes[I * 3]->AsNumber()), float(Axes[I * 3 + 1]->AsNumber()), float(Axes[I * 3 + 2]->AsNumber()));
	const auto& Compass = All->GetArrayField(TEXT("compass"));
	Stock.North = FVector2f(float(Compass[0]->AsNumber()), float(Compass[1]->AsNumber()));
	Stock.East = FVector2f(float(Compass[2]->AsNumber()), float(Compass[3]->AsNumber()));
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
	UStaticMesh* Plain = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Sky/Plain.Plain"));
	UMaterialInterface* Ground = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Ground.M_Ground"));
	if (!Noise || !Galaxy || !Plain || !Ground || !Sun || !Above || !Air || !Exposure) return TEXT("The level is older than this app and has no sky yet. Make it again with app.sh");

	// The ground out to the horizon, two centimetres lower. The ground of the model stays for the bounced light, which would find such a large plane too coarse
	AStaticMeshActor* Far = GetWorld()->SpawnActorDeferred<AStaticMeshActor>(AStaticMeshActor::StaticClass(), FTransform(FRotator::ZeroRotator, FVector(0, 0, -2), FVector(PlainWide, PlainWide, 1)));
	UStaticMeshComponent* Part = Far->GetStaticMeshComponent();
	Part->SetMobility(EComponentMobility::Movable);
	Part->SetStaticMesh(Plain);
	Part->SetMaterial(0, Ground);
	Part->CastShadow = false;
	Part->bAffectDynamicIndirectLighting = false;
	Part->bAffectDistanceFieldLighting = false;
	Far->FinishSpawning(FTransform(FRotator::ZeroRotator, FVector(0, 0, -2), FVector(PlainWide, PlainWide, 1)));

	Air->FogDensity = FarAir;
	Air->StartDistance = HazeEnds;
	Air->FogCutoffDistance = SkyBegins;
	float Wanted = 0; // -StageHour=15.8
	if (FParse::Value(FCommandLine::Get(), TEXT("StageHour="), Wanted)) SetHour(Wanted);
	Light();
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
	if (bChanged) Light();
	if (!GEngine->GameViewport || !GEngine->GameViewport->bDisableWorldRendering) Passed += Seconds; // not during a pause
	Pass->Show({Now, Balance.Candela, CloudShare, float(Passed * .0016)}, Noise, Galaxy);
}

/** Sun or moon, the sky's light, the air and the exposure for this time. */
void AStageSky::Light()
{
	bChanged = false;
	Now = Stage::HourAt(Day, Clock);
	Balance = Stage::BalanceAt(Now, CandelaPerUnit);
	const float Dark = Now.Night * Now.Night;

	Sun->SetWorldRotation((-FVector(Now.KeyDir.X, Now.KeyDir.Z, Now.KeyDir.Y)).Rotation()); // it shines away from where it stands
	Sun->SetLightColor(ColourOf(Now.KeyColour));
	Sun->SetIntensity(Now.KeyStrength * Balance.Candela);

	const float Top = FMath::Max3(Now.Above.X, Now.Above.Y, Now.Above.Z);
	Above->SetLightColor(ColourOf(Now.Above, 1 / Top));
	Above->SetIntensity(Top * Now.Ambient * Balance.Candela * 2 / UE_PI); // the page says how much light arrives, Unreal how bright the sky is: PI times less. And the engine's cube map is mid grey

	Air->FogInscatteringLuminance = ColourOf(Now.Fog, Balance.Candela);
	Air->VolumetricFogExtinctionScale = .02f / FarAir * (HazeShare / .4f) * (.1f + .9f * Dark); // as on the page, dust shows in the light of the LEDs, and hardly by day
	Air->MarkRenderStateDirty();

	Exposure->Settings.bOverride_AutoExposureBias = true;
	Exposure->Settings.AutoExposureBias = Balance.Steps;
}

void AStageSky::SetHour(double Hour)
{
	Glide = 1;
	Clock = Hour - FMath::FloorToDouble(Hour / 24) * 24;
	bChanged = true;
}

void AStageSky::GlideTo(double Hour)
{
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
