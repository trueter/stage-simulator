#include "StageTent.h"

#include "Components/RectLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageShow.h"
#include "StageSky.h"

#define LOCTEXT_NAMESPACE "StageTent"

static TAutoConsoleVariable<float> TentLight(TEXT("stage.TentLight"), 1, TEXT("How much even light the video on the tent and the LEDs throw down on the stage. 1: as on the page. 0: none, to find out what it costs."));

namespace
{
	// The lit cloth as one flat, glowing area under the roof, in centimetres. It shines only down.
	/** From the back of the tent towards the audience (Y), and from left to right (X). */
	constexpr float Long = 1200, Wide = 1000;
	/** Where its middle is on Y. */
	constexpr float Middle = 200;
	/** How far it hangs below the lowest point of the roof. Without shadows it would light the top of any cloth that hangs lower. */
	constexpr float Below = 8;
	/** Share of the light of an endless area that reaches the floor under the middle of this one. */
	constexpr float Reaches = .7f;
}

AStageTent::AStageTent()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

FString AStageTent::Begin(AStageShow* InShow, AStageSky* InSky)
{
	Show = InShow;
	Sky = InSky;
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/tent.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/tent.json is missing or cannot be read");
	Dusk = All->GetNumberField(TEXT("dusk"));
	Full = All->GetNumberField(TEXT("most"));
	Pace = All->GetNumberField(TEXT("pace"));
	Share = All->GetNumberField(TEXT("under"));
	const TSharedPtr<FJsonObject> Range = All->GetObjectField(TEXT("range"));
	Least = Range->GetNumberField(TEXT("min"));
	Loudest = Range->GetNumberField(TEXT("max"));
	Step = Range->GetNumberField(TEXT("step"));

	UMaterialInterface* Paint = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Tent.M_Tent"));
	if (!Paint) return TEXT("The level is older than this app and has no video on the tent yet. Make it again with app.sh");
	float High = 0;
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
	{
		UStaticMeshComponent* Part = It->GetStaticMeshComponent();
		if (!Part->GetStaticMesh() || !Part->GetStaticMesh()->GetName().StartsWith(TEXT("tent_"))) continue;
		if (!Cloth) Cloth = UMaterialInstanceDynamic::Create(Paint, this);
		Part->SetMaterial(0, Cloth);
		if (Part->GetStaticMesh()->GetName().StartsWith(TEXT("tent_roof"))) High = float(Part->Bounds.Origin.Z - Part->Bounds.BoxExtent.Z) - Below; // not tent_back, which reaches the ground
	}
	if (High > 0)
	{
		Down = NewObject<URectLightComponent>(this);
		Down->SetMobility(EComponentMobility::Movable);
		Down->SetupAttachment(RootComponent);
		Down->IntensityUnits = ELightUnits::Candelas;
		Down->Intensity = 0;
		Down->SourceWidth = Long;
		Down->SourceHeight = Wide;
		Down->BarnDoorLength = 0;
		Down->AttenuationRadius = 1000;
		Down->SpecularScale = 0;
		Down->IndirectLightingIntensity = 0; // the cloth itself already gives bounced light
		Down->VolumetricScatteringIntensity = 0;
		Down->CastShadows = false;
		Down->SetVisibility(false);
		Down->RegisterComponent();
		Down->SetWorldLocationAndRotation(FVector(0, Middle, High), FRotator(-90, 0, 0));
	}
	return FString();
}

void AStageTent::SetBright(double Value) { Wanted = FMath::Clamp(Least + FMath::RoundToDouble((Value - Least) / Step) * Step, Least, Loudest); }

FText AStageTent::Dark() const
{
	if (Show.IsValid() && Show->Check().HidesTent()) return LOCTEXT("Checking", "Dark while some lights show alone");
	if (!Show.IsValid() || !Show->OnTent()) return LOCTEXT("NoDemo", "None now, as only the light demos bring one");
	if (Sky.IsValid() && Sky->Light().Night <= Dusk) return LOCTEXT("Day", "It shows when it gets dark");
	return FText();
}

/** In the numbers of the page: light() in packages/renderer/src/scene.ts. */
void AStageTent::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Cloth || !Show.IsValid() || !Sky.IsValid()) return;
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return; // a pause
	static const FName Names[3] = {TEXT("First"), TEXT("Second"), TEXT("Third")};
	const Stage::Hour& Now = Sky->Light();
	const Stage::Tent* Video = Show->OnTent();
	const float Strength = Video ? float(FMath::Max(0., (Now.Night - Dusk) / (1 - Dusk)) * Full * Video->Strength * Wanted) : 0;
	Spill = FLinearColor(0, 0, 0);
	if (Video)
	{
		Flowed += Seconds * Pace * Video->Speed * Show->Look().Pace();
		for (int32 I = 0; I < 3; I++)
		{
			const FLinearColor Colour(Video->Colours[I][0], Video->Colours[I][1], Video->Colours[I][2]);
			Cloth->SetVectorParameterValue(Names[I], Colour);
			Spill += Colour * (Strength * float(Share));
		}
		Cloth->SetScalarParameterValue(TEXT("Flowed"), float(Flowed));
	}
	const FLinearColor Given = Spill + Leds;
	const float Peak = FMath::Max3(Given.R, Given.G, Given.B), Top = Show->Parts().IsHidden(TEXT("Tent")) ? 0 : Peak * TentLight.GetValueOnGameThread(); // no cloth, no light from it
	if (Down)
	{
		Down->SetVisibility(Top > 1e-4f);
		if (Top > 1e-4f)
		{
			Down->SetLightColor(Given / Peak, false);
			Down->SetIntensity(Top * Sky->Candela() * (Long / 100) * (Wide / 100) / (UE_PI * Reaches)); // from the light that arrives to the candela of an area that gives it
		}
	}
	Cloth->SetScalarParameterValue(TEXT("Strength"), Strength);
	Cloth->SetVectorParameterValue(TEXT("KeyWay"), FLinearColor(Now.KeyDir.X, Now.KeyDir.Y, Now.KeyDir.Z));
	Cloth->SetVectorParameterValue(TEXT("Key"), FLinearColor(Now.KeyColour.X, Now.KeyColour.Y, Now.KeyColour.Z) * Now.KeyStrength);
	Cloth->SetScalarParameterValue(TEXT("Candela"), Sky->Candela());
}

#undef LOCTEXT_NAMESPACE
