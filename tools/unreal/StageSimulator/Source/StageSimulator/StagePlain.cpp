#include "StagePlain.h"

#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "Grass.h"
#include "HAL/IConsoleManager.h"
#include "MadeMesh.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

static constexpr double PlainWide = 20000; // metres from edge to edge
static constexpr double Lower = 2;         // centimetres below the ground of the model, which stays for the bounced light: that would find such a large plane too coarse
static constexpr float GrassShows = 50000; // centimetres. From further away a blade is much thinner than a pixel

static TAutoConsoleVariable<int32> GrassShown(TEXT("stage.Grass"), 1, TEXT("0 hides the dry grass on the plain, to find out what it costs."));

static TAutoConsoleVariable<int32> GroundPainted(TEXT("stage.Ground"), 1, TEXT("0 gives the ground a material without pictures, to find out what its sand, patches and streets cost. It does not look right then."));

static UStaticMeshComponent* PartOf(AStagePlain* Plain, const TCHAR* Name)
{
	UStaticMeshComponent* Part = Plain->CreateDefaultSubobject<UStaticMeshComponent>(Name);
	Part->SetupAttachment(Plain->GetRootComponent());
	Part->SetMobility(EComponentMobility::Movable);
	Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Part->CastShadow = false;
	Part->bAffectDynamicIndirectLighting = false;
	Part->bAffectDistanceFieldLighting = false;
	return Part;
}

AStagePlain::AStagePlain()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
	Ground = PartOf(this, TEXT("Ground"));
	Grass = PartOf(this, TEXT("Grass"));
}

FString AStagePlain::Begin()
{
	UStaticMesh* Plane = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Sky/Plain.Plain"));
	Sand = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Ground.M_Ground"));
	Straw = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Grass.M_Grass"));
	if (!Plane || !Sand || !Straw) return TEXT("The level is older than this app and has no plain yet. Make it again with app.sh");
	Ground->SetStaticMesh(Plane); // a metre wide
	Ground->SetMaterial(0, Sand);
	Ground->SetRelativeTransform(FTransform(FRotator::ZeroRotator, FVector(0, 0, -Lower), FVector(PlainWide, PlainWide, 1)));

	Grounds.Add(Ground);
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It) // the one round the stage has the same material, see Scripts/level.py
	{
		UStaticMeshComponent* Part = It->GetStaticMeshComponent();
		if (Part->GetStaticMesh() && Part->GetStaticMesh()->GetName().StartsWith(TEXT("ground"))) Grounds.Add(Part);
	}

	UStaticMesh* Blades = Grow();
	if (!Blades) return TEXT("Data/plain.json is missing or cannot be read");
	Grass->SetStaticMesh(Blades);
	Grass->SetMaterial(0, Straw);
	Grass->SetCullDistance(GrassShows);
	return FString();
}

void AStagePlain::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (const bool bShown = GrassShown.GetValueOnGameThread() != 0; Grass->IsVisible() != bShown) Grass->SetVisibility(bShown);
	if (const bool bPaint = GroundPainted.GetValueOnGameThread() != 0; bPainted != bPaint)
	{
		bPainted = bPaint;
		for (UStaticMeshComponent* Part : Grounds)
			for (int32 i = 0; i < Part->GetNumMaterials(); i++) Part->SetMaterial(i, bPaint ? Sand : Straw); // that of the grass only takes a colour times a number
	}
}

UStaticMesh* AStagePlain::Grow()
{
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/plain.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return nullptr;
	const auto Numbers = [&All](const TCHAR* Name)
	{
		std::vector<float> Out;
		for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(Name)) Out.push_back(float(V->AsNumber()));
		return Out;
	};
	const std::vector<Stage::GrassCorner> Corners = Stage::GrassOf(Numbers(TEXT("at")), Numbers(TEXT("facing")), Numbers(TEXT("shade")), Numbers(TEXT("tufts")));
	TArray<FMadeCorner> Blades;
	TArray<int32> Order;
	for (const Stage::GrassCorner& C : Corners)
	{
		Order.Add(Blades.Num());
		FMadeCorner& One = Blades.AddDefaulted_GetRef();
		One.At = FVector3f(C.X, C.Y, C.Z);
		One.Face = FVector3f(C.FaceX, C.FaceY, C.FaceZ);
		One.More[0] = FVector2f(C.Shade, 0); // M_Grass reads it there
	}
	return MakeMesh(this, Straw, Blades, Order);
}
