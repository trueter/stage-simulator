#include "StageTent.h"

#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageShow.h"
#include "StageSky.h"

#define LOCTEXT_NAMESPACE "StageTent"

AStageTent::AStageTent() { PrimaryActorTick.bCanEverTick = true; }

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
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
	{
		UStaticMeshComponent* Part = It->GetStaticMeshComponent();
		if (!Part->GetStaticMesh() || !Part->GetStaticMesh()->GetName().StartsWith(TEXT("tent_"))) continue;
		if (!Cloth) Cloth = UMaterialInstanceDynamic::Create(Paint, this);
		Part->SetMaterial(0, Cloth);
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
	Cloth->SetScalarParameterValue(TEXT("Strength"), Strength);
	Cloth->SetVectorParameterValue(TEXT("KeyWay"), FLinearColor(Now.KeyDir.X, Now.KeyDir.Y, Now.KeyDir.Z));
	Cloth->SetVectorParameterValue(TEXT("Key"), FLinearColor(Now.KeyColour.X, Now.KeyColour.Y, Now.KeyColour.Z) * Now.KeyStrength);
	Cloth->SetScalarParameterValue(TEXT("Candela"), Sky->Candela());
}

#undef LOCTEXT_NAMESPACE
