#include "StageTrees.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StagePlace.h"
#include "StageSky.h"

static constexpr double ThrowsShadow = 100; // centimetres. What is lower, such as grass, throws none that anybody would see
static constexpr int32 NumbersEach = 7;     // x, y and z, how far it is turned, and how much larger it is along its own x, y and z

AStageTrees::AStageTrees()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
}

FString AStageTrees::Begin(AStageSky* InSky)
{
	Sky = InSky;
	FString Text;
	TSharedPtr<FJsonObject> All;
	const TArray<TSharedPtr<FJsonValue>>* Many = nullptr;
	if (!FFileHelper::LoadFileToString(Text, *FStagePlace::File(TEXT("trees.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All || !All->TryGetArrayField(TEXT("many"), Many)) return TEXT("The trees round this stage are missing. Build the app again");
	TMap<FString, UStaticMeshComponent*> Shapes; // names are compared whatever their case
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
	{
		UStaticMeshComponent* Part = It->GetStaticMeshComponent();
		if (Part->GetStaticMesh() && Part->GetStaticMesh()->GetName().StartsWith(TEXT("many_"))) Shapes.Add(Part->GetStaticMesh()->GetName(), Part);
	}
	bool bMissing = false;
	for (const TSharedPtr<FJsonValue>& V : *Many)
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		UStaticMeshComponent* const* Shape = Shapes.Find(One->GetStringField(TEXT("mesh")));
		bMissing |= !Shape;
		if (!Shape) continue;
		(*Shape)->GetOwner()->SetActorHiddenInGame(true); // it stands in the middle of the stage
		(*Shape)->SetVisibility(false);
		UInstancedStaticMeshComponent* Kind = NewObject<UInstancedStaticMeshComponent>(this);
		Kind->SetMobility(EComponentMobility::Movable);
		Kind->SetupAttachment(RootComponent);
		Kind->SetStaticMesh((*Shape)->GetStaticMesh());
		UMaterialInstanceDynamic* Paint = UMaterialInstanceDynamic::Create((*Shape)->GetMaterial(0), this);
		const TArray<TSharedPtr<FJsonValue>>& Colour = One->GetArrayField(TEXT("paint"));
		if (Colour.Num() == 3) Paint->SetVectorParameterValue(TEXT("Paint"), FLinearColor(float(Colour[0]->AsNumber()), float(Colour[1]->AsNumber()), float(Colour[2]->AsNumber())));
		Kind->SetMaterial(0, Paint);
		Kind->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Kind->SetCastShadow((*Shape)->GetStaticMesh()->GetBoundingBox().GetSize().Z > ThrowsShadow);
		const TArray<TSharedPtr<FJsonValue>>& At = One->GetArrayField(TEXT("at"));
		TArray<FTransform> Places;
		for (int32 I = 0; I + NumbersEach <= At.Num(); I += NumbersEach) // metres with y up to centimetres with z up, which also turns the other way round
		{
			const auto N = [&At, I](int32 K) { return At[I + K]->AsNumber(); };
			Places.Emplace(FRotator(0, -FMath::RadiansToDegrees(N(3)), 0), FVector(N(0), N(2), N(1)) * 100, FVector(N(4), N(6), N(5)));
		}
		Kind->AddInstances(Places, false);
		Kind->RegisterComponent();
		Kinds.Add(Kind);
	}
	return bMissing ? FString(TEXT("The level is older than this app and has not all trees. Build the app again")) : FString();
}

void AStageTrees::Tick(float Seconds)
{
	Super::Tick(Seconds);
	const bool bShown = !Sky.IsValid() || Sky->High() < 1; // from high above, there is only the ground
	if (RootComponent->IsVisible() != bShown) RootComponent->SetVisibility(bShown, true);
}
