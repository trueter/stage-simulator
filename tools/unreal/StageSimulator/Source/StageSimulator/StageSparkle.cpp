#include "StageSparkle.h"

#include "Camera/PlayerCameraManager.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "SparklePass.h"
#include "StagePlace.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageTent.h"

static constexpr double TurnsPerSecond = .012;
static constexpr float GlowWide = .3f; // metres

static TAutoConsoleVariable<int32> BallsShown(TEXT("stage.Balls"), 1, TEXT("0 hides the mirror balls, to find out what they cost."));

AStageSparkle::AStageSparkle()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
	for (FLinearColor& One : Lit) One = FLinearColor(0, 0, 0); // it leaves them as they were otherwise
}

UStaticMeshComponent* AStageSparkle::Hang(UStaticMesh* Shape, UMaterialInterface* Skin, const FTransform& Where)
{
	UStaticMeshComponent* Part = NewObject<UStaticMeshComponent>(this);
	Part->SetMobility(EComponentMobility::Movable);
	Part->SetupAttachment(RootComponent);
	Part->SetStaticMesh(Shape);
	Part->SetMaterial(0, Skin);
	Part->SetRelativeTransform(Where);
	Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Part->bAffectDynamicIndirectLighting = false; // what a mirror shows must not light the tent once more
	Part->bAffectDistanceFieldLighting = false;
	Part->RegisterComponent();
	return Part;
}

FString AStageSparkle::Begin(AStageShow* InShow, AStageSky* InSky, AStageTent* InTent)
{
	Show = InShow;
	Sky = InSky;
	Tent = InTent;
	UStaticMesh* Ball = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Sky/Ball.Ball"));
	UStaticMesh* String = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Sky/String.String"));
	UMaterialInterface* Mirror = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Mirror.M_Mirror"));
	UMaterialInterface* Rope = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_String.M_String"));
	UMaterialInterface* Flame = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Flame.M_Flame"));
	UMaterialInterface* Halo = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Glow.M_Glow"));
	UStaticMesh* Plane = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Sky/Plain.Plain"));
	if (!Ball || !String || !Mirror || !Rope || !Flame || !Halo || !Plane) return TEXT("The level is older than this app and has no mirror balls and candles yet. Make it again with app.sh");

	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *FStagePlace::File(TEXT("sparkle.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/sparkle.json is missing or cannot be read");
	const auto Read = [](const TArray<TSharedPtr<FJsonValue>>& P) { return FVector(P[0]->AsNumber(), P[2]->AsNumber(), P[1]->AsNumber()) * 100; }; // metres with y up to centimetres with z up
	const auto& Zoned = All->GetArrayField(TEXT("zones"));
	for (int32 I = 0; I + 3 < Zoned.Num(); I += 4) Runs.push_back({int32(Zoned[I]->AsNumber()), int32(Zoned[I + 1]->AsNumber()), int32(Zoned[I + 2]->AsNumber()), float(Zoned[I + 3]->AsNumber())});
	for (int32 I = 0; I < Stage::Zones; I++)
	{
		Throws[I] = float(All->GetArrayField(TEXT("throws"))[I]->AsNumber());
		Fills[I] = float(All->GetArrayField(TEXT("fills"))[I]->AsNumber());
	}

	Mirrors = UMaterialInstanceDynamic::Create(Mirror, this);
	TArray<FVector> Middles;
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("balls")))
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		const FVector At = Read(One->GetArrayField(TEXT("at")));
		UStaticMeshComponent* Part = Hang(Ball, Mirrors, FTransform(FRotator::ZeroRotator, At, FVector(One->GetNumberField(TEXT("radius")) * 2))); // it is a metre wide
		Part->SetCustomPrimitiveDataVector4(0, FVector4(At.X / 100, At.Z / 100, At.Y / 100, Middles.Num())); // M_Mirror wants the page's metres
		Middles.Add(At);
		Turning.Add(Part);
	}
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("strings")))
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		const FVector Low = Read(One->GetArrayField(TEXT("from"))), Top = Read(One->GetArrayField(TEXT("to")));
		const double Thick = One->GetNumberField(TEXT("thick"));
		Strings.Add(Hang(String, Rope, FTransform(FRotator::ZeroRotator, (Low + Top) / 2, FVector(Thick, Thick, (Top.Z - Low.Z) / 100))));
	}

	const auto& Two = All->GetArrayField(TEXT("spotsFrom"));
	for (int32 I = 0; I < 2 && !Two.IsEmpty(); I++) From[I] = Middles[int32(Two[FMath::Min(I, Two.Num() - 1)]->AsNumber())];

	Flames = UMaterialInstanceDynamic::Create(Flame, this);
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
	{
		UStaticMeshComponent* Part = It->GetStaticMeshComponent();
		if (Part->GetStaticMesh() && Part->GetStaticMesh()->GetName().StartsWith(TEXT("lantern_flame"))) Part->SetMaterial(0, Flames);
	}
	TArray<FVector> Candles;
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("candles"))) Candles.Add(Read(V->AsArray()));
	Glow = UMaterialInstanceDynamic::Create(Halo, this);
	Glow->SetScalarParameterValue(TEXT("Wide"), GlowWide);
	for (const FVector& At : Candles)
	{
		Glowing.Add(Hang(Plane, Glow, FTransform(FRotator::ZeroRotator, At, FVector(GlowWide)))); // it is a metre wide
		Glowing.Last()->SetCastShadow(false);
	}
	Pass = FSceneViewExtensions::NewExtension<FSparklePass>(GetWorld(), Candles);
	return FString();
}

void AStageSparkle::EndPlay(const EEndPlayReason::Type Reason)
{
	Pass.Reset();
	Super::EndPlay(Reason);
}

FLinearColor AStageSparkle::LightOf(int32 First) const
{
	FLinearColor All(0, 0, 0);
	for (int32 I = 0; I < FMath::Min(First, int32(Stage::Zones)); I++) All += Lit[I];
	return All;
}

/** The light of this moment, in the numbers of the page: light() in packages/renderer/src/scene.ts. */
void AStageSparkle::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Pass || !Show.IsValid() || !Sky.IsValid()) return;
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return; // a pause
	Passed += Seconds * Show->Look().Pace();

	static const FName Names[Stage::Zones] = {TEXT("Zone0"), TEXT("Zone1"), TEXT("Zone2"), TEXT("Zone3"), TEXT("Zone4"), TEXT("Zone5"), TEXT("Zone6"), TEXT("Zone7")};
	const Stage::Hour& Now = Sky->Light();
	const auto Colour = [](const Stage::Three& C, float Times) { return FLinearColor(C.X, C.Y, C.Z) * Times; };
	const std::array<Stage::Light3, Stage::Zones> Given = Stage::LightOfZones(Runs, Show->Shown());
	FLinearColor Thrown(0, 0, 0), Leds(0, 0, 0), Under = Colour(Now.KeyColour, Now.KeyStrength * FMath::Max(0.f, Now.KeyDir.Y) * .055f);
	for (int32 I = 0; I < Stage::Zones; I++)
	{
		const FLinearColor Its(Given[I].Rgb[0], Given[I].Rgb[1], Given[I].Rgb[2]);
		const float Grey = (Its.R + Its.G + Its.B) / 3;
		Lit[I] = FMath::Lerp(Its, FLinearColor(Grey, Grey, Grey), .2f) * (1.25f * (.22f + .78f * Now.Night));
		Mirrors->SetVectorParameterValue(Names[I], Lit[I]);
		Thrown += Lit[I] * Throws[I];
		Leds += Its * (Fills[I] * .03f * Now.Night);
	}
	Under += Leds;
	if (Tent.IsValid())
	{
		Under += Tent->Under();
		Tent->SetLeds(Leds);
	}
	const float Spin = float(FMath::Fmod(Passed * TurnsPerSecond, 100.));
	const bool bAway = Show->Parts().IsHidden(TEXT("Disco balls")), bBalls = BallsShown.GetValueOnGameThread() != 0 && !bAway, bCandles = !Show->Parts().IsHidden(TEXT("Candles")) && !Show->Parts().IsGone(TEXT("Candles"));
	for (UStaticMeshComponent* Part : Turning)
		if (Part->IsVisible() != bBalls) Part->SetVisibility(bBalls);
	for (UStaticMeshComponent* Part : Strings)
		if (Part->IsVisible() == bAway) Part->SetVisibility(!bAway);
	for (UStaticMeshComponent* Part : Glowing)
		if (Part->IsVisible() != bCandles) Part->SetVisibility(bCandles);
	for (int32 I = 0; I < Turning.Num(); I++) // as fast as MirrorAt turns the mirrors. It changes nothing in the picture, but tells Unreal that they move. Otherwise it blurs the gaps between them
		Turning[I]->SetRelativeRotation(FRotator(0, FMath::Fmod(Spin * (I % 2 ? 4 : -5) * 360, 360.), 0));
	Mirrors->SetVectorParameterValue(TEXT("Sky"), Colour(Now.Above, Now.Ambient * .4f));
	Mirrors->SetVectorParameterValue(TEXT("Ground"), Colour(Now.Below, Now.Ambient * .4f));
	Mirrors->SetVectorParameterValue(TEXT("Under"), Under);
	Mirrors->SetVectorParameterValue(TEXT("KeyWay"), Colour(Now.KeyDir, 1));
	Mirrors->SetVectorParameterValue(TEXT("Key"), Colour(Now.KeyColour, Now.KeyStrength));
	Mirrors->SetScalarParameterValue(TEXT("Spin"), Spin);
	Mirrors->SetScalarParameterValue(TEXT("Candela"), Sky->Candela());

	if (bAway) Thrown = FLinearColor(0, 0, 0);
	Thrown *= 1.5f * Now.Night * Now.Night * .55f * Sky->Candela();
	const Stage::Light3 Candle = Stage::CandleNow(Now.Night, Passed);
	Flames->SetScalarParameterValue(TEXT("Candela"), Sky->Candela());
	Glow->SetVectorParameterValue(TEXT("Light"), FLinearColor(Candle.Rgb[0], Candle.Rgb[1], Candle.Rgb[2]) * Sky->Candela());
	const APlayerController* Player = GetWorld()->GetFirstPlayerController();
	const FVector Eye = Player && Player->PlayerCameraManager ? Player->PlayerCameraManager->GetCameraLocation() : FVector::ZeroVector;
	for (UStaticMeshComponent* Part : Glowing) Part->SetRelativeRotation(FRotationMatrix::MakeFromZ(Eye - Part->GetRelativeLocation()).Rotator());
	Pass->Show({{From[0], From[1]}, FVector3f(Thrown.R, Thrown.G, Thrown.B), Spin, FVector3f(Candle.Rgb[0], Candle.Rgb[1], Candle.Rgb[2]) * (Now.Night > 0 && bCandles ? Sky->Candela() : 0)}); // nobody sees candle light in the sun
}
