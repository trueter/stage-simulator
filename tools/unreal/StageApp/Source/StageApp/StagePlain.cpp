#include "StagePlain.h"

#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "Grass.h"
#include "HAL/IConsoleManager.h"
#include "Materials/MaterialInterface.h"
#include "MeshDescription.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StaticMeshAttributes.h"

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
	if (Corners.empty()) return nullptr;

	const FName Slot(TEXT("Grass"));
	FMeshDescription Shape;
	FStaticMeshAttributes About(Shape);
	About.Register();
	Shape.ReserveNewVertices(int32(Corners.size()));
	Shape.ReserveNewVertexInstances(int32(Corners.size()));
	Shape.ReserveNewTriangles(int32(Corners.size() / 3));
	const FPolygonGroupID Group = Shape.CreatePolygonGroup();
	About.GetPolygonGroupMaterialSlotNames()[Group] = Slot;
	const auto Places = About.GetVertexPositions();
	const auto Facing = About.GetVertexInstanceNormals();
	const auto Along = About.GetVertexInstanceTangents();
	const auto Signs = About.GetVertexInstanceBinormalSigns();
	const auto Shades = About.GetVertexInstanceUVs();
	TArray<FVertexInstanceID> Blade;
	for (const Stage::GrassCorner& C : Corners)
	{
		const FVertexID Point = Shape.CreateVertex();
		Places[Point] = FVector3f(C.X, C.Y, C.Z);
		const FVertexInstanceID Corner = Shape.CreateVertexInstance(Point);
		const FVector3f Face(C.FaceX, C.FaceY, C.FaceZ);
		Facing[Corner] = Face;
		Along[Corner] = FVector3f::CrossProduct(FVector3f(0, 1, 0), Face).GetSafeNormal(); // any direction across it. Nothing here has bumps
		Signs[Corner] = 1;
		Shades.Set(Corner, 0, FVector2f(C.Shade, 0)); // M_Grass reads it there. As the colour of a corner it would be rounded, and be taken for one of a picture
		Blade.Add(Corner);
		if (Blade.Num() < 3) continue;
		Shape.CreateTriangle(Group, Blade);
		Blade.Reset();
	}

	UStaticMesh* Mesh = NewObject<UStaticMesh>(this);
	FStaticMaterial Skin;
	Skin.MaterialInterface = Straw;
	Skin.MaterialSlotName = Slot;
	Mesh->GetStaticMaterials().Add(Skin);
	UStaticMesh::FBuildMeshDescriptionsParams How;
	How.bFastBuild = true; // the only way outside the editor
	How.bMarkPackageDirty = false;
	How.bCommitMeshDescription = false;
	How.bBuildSimpleCollision = false;
	return Mesh->BuildFromMeshDescriptions({&Shape}, How) ? Mesh : nullptr;
}
