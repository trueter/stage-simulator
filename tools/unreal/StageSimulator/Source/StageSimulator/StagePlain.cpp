#include "StagePlain.h"

#include "Async/Async.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "Grass.h"
#include "HAL/IConsoleManager.h"
#include "MadeMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "MeshDescription.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Packed.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageFire.h"
#include "StagePlace.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageSparkle.h"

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
	Palms = PartOf(this, TEXT("Palms"));
	Shade = PartOf(this, TEXT("Shade")); // as MakeShade in MovedMesh.h: only the sun and the moon see it, because leaves that move would cost every light on the stage a new shadow in every frame
	Shade->CastShadow = true;
	Shade->SetRenderInMainPass(false);
	Shade->SetRenderInDepthPass(false);
	Shade->SetLightingChannels(false, true, false);
}

FString AStagePlain::Begin(AStageShow* InShow, AStageSky* InSky, AStageSparkle* InSparkle)
{
	Show = InShow;
	Sky = InSky;
	Sparkle = InSparkle;
	if (FStagePlace::IsHome()) Sown = Async(EAsyncExecution::ThreadPool, [File = FPaths::ProjectContentDir() / TEXT("Data/growth.json")] { return Sow(File); });
	UStaticMesh* Plane = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Sky/Plain.Plain"));
	const FString Own = FStagePlace::Here() ? TEXT("M_Ground_") + FStagePlace::Here()->Folder : FString(TEXT("M_Ground")); // see place_ground in Scripts/ground.py
	Sand = LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("/Game/Sky/%s.%s"), *Own, *Own));
	Straw = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Grass.M_Grass"));
	UMaterialInterface* Water = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Sea.M_Sea"));
	UMaterialInterface* Leaf = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Growth.M_Growth"));
	if (!Plane || !Sand || !Straw || !Water || !Leaf) return TEXT("The level is older than this app and has no plain yet. Make it again with app.sh");
	Sea = UMaterialInstanceDynamic::Create(Water, this);
	Leaves = UMaterialInstanceDynamic::Create(Leaf, this);
	Ground->SetStaticMesh(Plane); // a metre wide
	Ground->SetMaterial(0, Sand);
	Ground->SetRelativeTransform(FTransform(FRotator::ZeroRotator, FVector(0, 0, -Lower), FVector(PlainWide, PlainWide, 1)));

	Grounds.Add(Ground);
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It) // the one round the stage has the same material, see Scripts/level.py
	{
		UStaticMeshComponent* Part = It->GetStaticMeshComponent();
		if (Part->GetStaticMesh() && Part->GetStaticMesh()->GetName().StartsWith(TEXT("ground"))) Grounds.Add(Part);
	}

	UStaticMesh* Blades = nullptr;
	if (!Grow(Blades)) return TEXT("Data/plain.json is missing or cannot be read");
	if (Blades) // a stage under Fun has trees and bushes instead, see StageTrees.h
	{
		Grass->SetStaticMesh(Blades);
		Grass->SetMaterial(0, Straw);
		Grass->SetCullDistance(GrassShows);
	}
	if (const FString Problem = Textiles.Begin(GetWorld()); !Problem.IsEmpty()) return Problem;
	if (Show.IsValid() && Show->Look().Theme() != Wears) Move(); // before the first picture
	return FString();
}

void AStagePlain::Move()
{
	Wears = Show->Look().Theme();
	const FStageTheme* Its = Show->Look().Worn();
	bSea = Its && !Its->Isles.IsEmpty();
	const FString Name = Its ? Its->Name.ToString() : FString();
	if (Sky.IsValid()) Sky->StandIn(Name);
	Textiles.Lay(Name);
	UMaterialInterface* Skin = Sand;
	if (bSea) Skin = Sea;
	for (UStaticMeshComponent* Part : Grounds)
		for (int32 I = 0; I < Part->GetNumMaterials(); I++) Part->SetMaterial(I, Skin);
	bPainted = true;
	for (int32 I = 0; I < 2; I++) // the shader knows two islands
	{
		const FVector Isle = bSea && Its->Isles.IsValidIndex(I) ? Its->Isles[I] : FVector(0, 0, -1e6);
		Sea->SetVectorParameterValue(I ? TEXT("IsleB") : TEXT("IsleA"), FLinearColor(float(Isle.X), float(Isle.Y), float(Isle.Z)));
	}
	if (Its && !Planted.Contains(Wears)) Planted.Add(Wears, Plant(Name));
	UStaticMesh* Grown = Its ? Planted[Wears].Get() : nullptr;
	for (UStaticMeshComponent* Part : {Palms.Get(), Shade.Get()})
	{
		Part->SetStaticMesh(Grown);
		if (Grown) Part->SetMaterial(0, Leaves);
		Part->SetVisibility(Grown != nullptr);
	}
}

void AStagePlain::Shine()
{
	const Stage::Hour& Now = Sky->Light();
	const auto Colour = [](const Stage::Three& C, float Times = 1) { return FLinearColor(C.X, C.Y, C.Z) * Times; };
	const FVector3f Sun = FVector3f(Now.SunDir.X, Now.SunDir.Y, Now.SunDir.Z).GetSafeNormal(), Key = FVector3f(Now.KeyDir.X, Now.KeyDir.Y, Now.KeyDir.Z).GetSafeNormal();
	const float Seconds = float(FMath::Fmod(Passed, 5000.));
	Leaves->SetScalarParameterValue(TEXT("Seconds"), Seconds);
	Leaves->SetScalarParameterValue(TEXT("Candela"), Sky->Candela());
	if (!bSea) return;
	Sea->SetScalarParameterValue(TEXT("Seconds"), Seconds);
	Sea->SetScalarParameterValue(TEXT("Candela"), Sky->Candela());
	Sea->SetVectorParameterValue(TEXT("Zenith"), Colour(Now.Zenith));
	Sea->SetVectorParameterValue(TEXT("Near"), Colour(Now.Near));
	Sea->SetVectorParameterValue(TEXT("Far"), Colour(Now.Far));
	Sea->SetVectorParameterValue(TEXT("SunWay"), FLinearColor(Sun.X, Sun.Y, Sun.Z));
	Sea->SetVectorParameterValue(TEXT("KeyWay"), FLinearColor(Key.X, Key.Y, Key.Z));
	Sea->SetVectorParameterValue(TEXT("Key"), Colour(Now.KeyColour, Now.KeyStrength));
	static const FName Places[] = {TEXT("Lamp0"), TEXT("Lamp1"), TEXT("Lamp2"), TEXT("Lamp3"), TEXT("Lamp4"), TEXT("Lamp5"), TEXT("Lamp6")}, Lights[] = {TEXT("Light0"), TEXT("Light1"), TEXT("Light2"), TEXT("Light3"), TEXT("Light4"), TEXT("Light5"), TEXT("Light6")};
	for (int32 I = 0; I < UE_ARRAY_COUNT(Places); I++)
	{
		const bool bThere = Lamps.IsValidIndex(I) && Sparkle.IsValid();
		const FVector At = bThere ? Lamps[I].At : FVector::ZeroVector;
		Sea->SetVectorParameterValue(Places[I], FLinearColor(float(At.X), float(At.Y), float(At.Z)));
		Sea->SetVectorParameterValue(Lights[I], bThere ? Sparkle->Zone(Lamps[I].Zone) * Lamps[I].Share : FLinearColor(0, 0, 0));
	}
	static const FName Fires[] = {TEXT("Fire0"), TEXT("Fire1"), TEXT("Fire2"), TEXT("Fire3")}, Burning[] = {TEXT("Burns0"), TEXT("Burns1"), TEXT("Burns2"), TEXT("Burns3")};
	const TStaticArray<FFireInSea, 4> Above = Fire.IsValid() ? Fire->InSea() : TStaticArray<FFireInSea, 4>();
	for (int32 I = 0; I < 4; I++)
	{
		Sea->SetVectorParameterValue(Fires[I], FLinearColor(Above[I].At.X, Above[I].At.Y, Above[I].At.Z));
		Sea->SetVectorParameterValue(Burning[I], FLinearColor(Above[I].Wide, Above[I].Burns, Above[I].At.W));
	}
}

void AStagePlain::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (Show.IsValid() && Leaves && Show->Look().Theme() != Wears) Move();
	if (Leaves && Sky.IsValid() && Palms->IsVisible() && !(GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering)) // not during a pause
	{
		Passed += Seconds;
		Shine();
	}
	if (const bool bShown = GrassShown.GetValueOnGameThread() != 0 && !bSea; Grass->IsVisible() != bShown) Grass->SetVisibility(bShown);
	if (const bool bPaint = GroundPainted.GetValueOnGameThread() != 0; !bSea && bPainted != bPaint)
	{
		bPainted = bPaint;
		for (UStaticMeshComponent* Part : Grounds)
			for (int32 i = 0; i < Part->GetNumMaterials(); i++) Part->SetMaterial(i, bPaint ? Sand : Straw); // that of the grass only takes a colour times a number
	}
}

bool AStagePlain::Grow(UStaticMesh*& Out)
{
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *FStagePlace::File(TEXT("plain.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return false;
	const auto Numbers = [&All](const TCHAR* Name)
	{
		std::vector<float> Found;
		for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(Name)) Found.push_back(float(V->AsNumber()));
		return Found;
	};
	const std::vector<float> Lit = Numbers(TEXT("lamps"));
	for (size_t I = 0; I + 4 < Lit.size(); I += 5) Lamps.Add({int32(Lit[I]), FVector(Lit[I + 1], Lit[I + 2], Lit[I + 3]), Lit[I + 4]});
	const std::vector<Stage::GrassCorner> Corners = Stage::GrassOf(Numbers(TEXT("at")), Numbers(TEXT("facing")), Numbers(TEXT("shade")), Numbers(TEXT("tufts")));
	if (Corners.empty()) return true;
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
	Out = MakeMesh(this, Straw, Blades, Order);
	return Out != nullptr;
}

AStagePlain::FSeeds AStagePlain::Sow(const FString& File)
{
	FSeeds Out;
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *File) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return Out;
	for (const auto& [Theme, Value] : All->Values)
	{
		const TSharedPtr<FJsonObject> Its = Value->AsObject();
		TArray<FVector3f> At, Facing;
		TArray<FVector4f> Paint;
		if (!Its || !Unpack(Its, TEXT("at"), At) || !Unpack(Its, TEXT("facing"), Facing) || !Unpack(Its, TEXT("paint"), Paint) || Facing.Num() != At.Num() || Paint.Num() != At.Num()) continue;
		TArray<FMadeCorner> Corners;
		TArray<int32> Order;
		Corners.Reserve(At.Num());
		Order.Reserve(At.Num());
		for (int32 I = 0; I < At.Num(); I++) // metres with y up to centimetres with z up
		{
			Order.Add(I);
			Corners.Add(FMadeCorner{FVector3f(At[I].X, At[I].Z, At[I].Y) * 100, FVector3f(Facing[I].X, Facing[I].Z, Facing[I].Y), {FVector2f(Paint[I].X, Paint[I].Y), FVector2f(Paint[I].Z, Paint[I].W)}});
		}
		Out.Add(FString(*Theme), ShapeOf(Corners, Order));
	}
	return Out;
}

UStaticMesh* AStagePlain::Plant(const FString& Theme)
{
	if (Sown.IsValid()) // waits if it is not ready, as at a start with a theme
	{
		Seeds = Sown.Get();
		Sown.Reset();
	}
	TSharedPtr<FMeshDescription> Shape;
	return Seeds.RemoveAndCopyValue(Theme, Shape) ? MakeMesh(this, Leaves, Shape) : nullptr;
}
