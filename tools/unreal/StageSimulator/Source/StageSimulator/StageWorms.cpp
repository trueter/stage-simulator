#include "StageWorms.h"

#include "CameraPose.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "LessMotion.h"
#include "MadeMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "MovedMesh.h"
#include "Packed.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageCamera.h"
#include "StageFlight.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageSparkle.h"

static constexpr double LongestLeap = .1;             // seconds. After a hiccup they go on from where they were
static constexpr double SlowestArrival = 5, FastestArrival = 2.5, ArrivalSpeed = 4; // seconds that the camera takes to them, and metres a second
static constexpr double HerdWithin = 26000, HerdLowest = -6000, HerdHighest = 4000; // centimetres. The furthest leap 212 metres away, and a worm that is not there is 50 metres below the ground
static constexpr int32 LampZones = 7;                 // all but the last, which are the uplights, light the worms, as in dune.ts of the page

static TArray<FVector2f> Uneven(const TArray<float>& V, int32 I) { return {FVector2f(V[I], V[I + 1]), FVector2f(V[I + 2], V[I + 3])}; }

AStageWorms::AStageWorms()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
}

FString AStageWorms::Begin(AStageCamera* InCamera, AStageSky* InSky, AStageSparkle* InSparkle, AStageFlight* InFlight, AStageShow* InShow)
{
	Show = InShow;
	Camera = InCamera;
	Sky = InSky;
	Sparkle = InSparkle;
	Flight = InFlight;
	UMaterialInterface* Skin = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Worm.M_Worm"));
	UMaterialInterface* Dust = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Sand.M_Sand"));
	UMaterialInterface* Ground = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Ground.M_Ground"));
	if (!Skin || !Dust || !Ground) return TEXT("The level is older than this app and has no sandworms yet. Make it again with app.sh");

	const TCHAR* const Wrong = TEXT("Data/worms.json does not belong to this app");
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/worms.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/worms.json is missing or cannot be read");
	const auto Read = [&All](const TCHAR* Name)
	{
		std::vector<double> Out;
		for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(Name)) Out.push_back(V->AsNumber());
		return Out;
	};
	const auto Order = [](const TSharedPtr<FJsonObject>& One)
	{
		TArray<int32> Out;
		for (const TSharedPtr<FJsonValue>& V : One->GetArrayField(TEXT("order"))) Out.Add(int32(V->AsNumber()));
		return Out;
	};
	const std::vector<double> Crowd = Read(TEXT("crowd")), From = Read(TEXT("view")), Leaps = Read(TEXT("far")), Shine = Read(TEXT("moon"));
	const TArray<TSharedPtr<FJsonValue>> Kinds = All->GetArrayField(TEXT("kinds")), Shapes = All->GetArrayField(TEXT("heaps"));
	if (Crowd.size() != 2 || From.size() != 7 || Leaps.empty() || Leaps.size() % 10 || Shine.size() != 3 || Kinds.Num() != 2 || Shapes.Num() != 3) return Wrong;
	First.At = FVector(From[0], From[2], From[1]) * 100;
	First.Look = FVector(From[3], From[5], From[4]) * 100;
	First.Fov = From[6];
	Moon = FLinearColor(float(Shine[0]), float(Shine[1]), float(Shine[2]));
	std::vector<Stage::WormLeaps> Far;
	for (size_t I = 0; I < Leaps.size(); I += 10) Far.push_back({Leaps[I], Leaps[I + 1], Leaps[I + 2], Leaps[I + 3], Leaps[I + 4], Leaps[I + 5], Leaps[I + 6], Leaps[I + 7], Leaps[I + 8], Leaps[I + 9]});
	const int32 Number = int32(Far.size()) + 1;

	Table = MakeTable(Stage::WormCells, Number, TEXT("Worms"));
	Hide = UMaterialInstanceDynamic::Create(Skin, this);
	Hide->SetTextureParameterValue(TEXT("Table"), Table);
	Sand = UMaterialInstanceDynamic::Create(Dust, this);
	Sand->SetTextureParameterValue(TEXT("Table"), Table);
	const FVector Below(-HerdWithin, -HerdWithin, HerdLowest), Above(HerdWithin, HerdWithin, HerdHighest);
	for (int32 Kind = 0; Kind < 2; Kind++)
	{
		const TSharedPtr<FJsonObject> One = Kinds[Kind]->AsObject();
		TArray<float> Corners, Puffs, Clods;
		if (!Unpack(One, TEXT("corners"), Corners) || !Unpack(One, TEXT("puffs"), Puffs) || !Unpack(One, TEXT("clods"), Clods) || Corners.Num() % 4 || Puffs.Num() % 4 || Clods.Num() % 4) return Wrong;
		TArray<FMadeCorner> Skins, Clouds;
		for (int32 I = 0; I < Corners.Num(); I += 4) // the material takes every corner to its place. Here it only has to be another one than the next
		{
			const float Out = Corners[I + 2] > .5f ? 60 : 100;
			const FVector3f Side(0, FMath::Cos(Corners[I + 1]), FMath::Sin(Corners[I + 1]));
			const TArray<FVector2f> Q = Uneven(Corners, I);
			Skins.Add(FMadeCorner{Side * Out + FVector3f(-1000 * Corners[I] - 10 * Corners[I + 3], 0, 0), Side, {Q[0], Q[1]}});
		}
		TArray<int32> Squares;
		for (const TArray<float>* Some : {&Puffs, &Clods})
			for (int32 I = 0; I < Some->Num(); I += 4)
			{
				const int32 At = Clouds.Num();
				const TArray<FVector2f> Seed = Uneven(*Some, I);
				for (const FVector2f& Corner : {FVector2f(-1, -1), FVector2f(-1, 1), FVector2f(1, 1), FVector2f(1, -1)}) Clouds.Add(FMadeCorner{FVector3f(Corner.X * 50, Corner.Y * 50, Some == &Clods ? 100 : 0), FVector3f(0, 0, 1), {Seed[0], Seed[1]}}); // the material turns it to the camera
				for (const int32 Corner : {0, 1, 2, 0, 2, 3}) Squares.Add(At + Corner);
			}
		UStaticMesh* Worm = MakeMesh(this, Skin, Skins, Order(One));
		UStaticMesh* Cloud = MakeMesh(this, Dust, Clouds, Squares);
		if (!Worm || !Cloud) return TEXT("The sandworms could not be made");
		TArray<int32> Who;
		for (int32 I = Kind; I < (Kind ? Number : 1); I++) Who.Add(I);
		for (UStaticMesh* Shape : {Worm, Cloud})
		{
			Moved.Add(MakeMoved(this, Shape, Shape == Worm ? Hide : Sand, Below, Above));
			DrawFor(Moved.Last(), Who);
		}
		if (Kind) continue; // the others are further away than shadows reach
		Moved.Add(MakeShade(this, Worm, Hide));
		DrawFor(Moved.Last(), Who);
	}

	TArray<UStaticMesh*> Mounds; // a ring and a ridge beside the stage, and a coarser ring
	for (const TSharedPtr<FJsonValue>& V : Shapes)
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		TArray<float> At, Facing;
		if (!Unpack(One, TEXT("at"), At) || !Unpack(One, TEXT("facing"), Facing) || At.Num() != Facing.Num() || At.Num() % 3) return Wrong;
		TArray<FMadeCorner> Corners;
		for (int32 I = 0; I < At.Num(); I += 3) Corners.Add(FMadeCorner{FVector3f(At[I], At[I + 2], At[I + 1]) * 100, FVector3f(Facing[I], Facing[I + 2], Facing[I + 1]).GetSafeNormal()}); // metres with y up to centimetres with z up
		UStaticMesh* Mound = MakeMesh(this, Ground, Corners, Order(One));
		if (!Mound) return TEXT("The heaps of the sandworms could not be made");
		Mounds.Add(Mound);
	}
	TUniquePtr<Stage::Worms> Made = MakeUnique<Stage::Worms>(All->GetNumberField(TEXT("edge")), Crowd[0], Crowd[1], Far);
	for (const Stage::Worms::Worm& Worm : Made->All())
		for (size_t I = 0; I < Worm.Heaps.size(); I++)
		{
			UStaticMeshComponent* Part = NewObject<UStaticMeshComponent>(this);
			Part->SetMobility(EComponentMobility::Movable);
			Part->SetupAttachment(RootComponent);
			Part->SetStaticMesh(Mounds[Worm.Heaps.size() < 4 ? 2 : I == size_t(Stage::WormHeaps::Ridge) ? 1 : 0]);
			Part->SetMaterial(0, Ground);
			Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			Part->SetCastShadow(false);
			Part->bAffectDynamicIndirectLighting = false;
			Part->bAffectDistanceFieldLighting = false;
			Part->RegisterComponent();
			Heaps.Add(Part);
		}
	Herd = MoveTemp(Made);
	RootComponent->SetVisibility(false, true);
	if (InCamera) InCamera->AddTickPrerequisiteActor(this); // so that it is where this wants it in the same frame
	return FString();
}

// ---- Buttons ----
void AStageWorms::Play()
{
	if (!IsThere() || bOn) return;
	if (Flight.IsValid()) Flight->Stop();
	if (Show.IsValid() && Show->Look().Theme() != 0) Show->Look().Wear(0);
	bOn = true;
	for (UInstancedStaticMeshComponent* Part : Moved) Part->SetVisibility(true);
	Seek(0);
	if (!Camera.IsValid()) return;
	if (Stage::WantsLessMotion())
	{
		Camera->GoTo(First, true);
		return;
	}
	const FStageView Now = Camera->Now(), Here = Now.bHigh ? First : Now; // from high above the city it would be a long way
	bLeads = true;
	Camera->Lead(true);
	Drifted = 0;
	Joining.Begin(PoseOf(Here), FMath::Clamp(FVector::Dist(Here.At, First.At) / 100 / ArrivalSpeed, FastestArrival, SlowestArrival), false);
}

void AStageWorms::Stop()
{
	if (!bOn) return;
	bOn = false;
	RootComponent->SetVisibility(false, true);
	if (!Camera.IsValid()) return;
	Camera->Tremble = FRotator::ZeroRotator;
	if (bLeads) Camera->Lead(false);
	bLeads = false;
}

void AStageWorms::Seek(double Second)
{
	if (!bOn) return;
	Herd->Go(FMath::Max(0., Second));
	Draw(true);
}

// ---- Every frame ----
void AStageWorms::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!bOn) return;
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return; // a pause, or plan mode
	if (Flight.IsValid() && Flight->Clock().IsOn()) // it has the camera now
	{
		bLeads = false;
		Stop();
		return;
	}
	if (Show.IsValid() && Show->Look().Theme() != 0)
	{
		Stop();
		return;
	}
	const double Step = FMath::Min(double(Seconds), LongestLeap);
	Herd->Go(Herd->Seconds() + Step);
	Draw(false);
	Light();
	if (Camera.IsValid()) MoveCamera(Step);
}

/** A slow drift past the worms, as camera() in dune.ts of the page, and the trembling of a landing. */
void AStageWorms::MoveCamera(double Step)
{
	if (!Camera->IsLed()) bLeads = false;
	if (bLeads)
	{
		Drifted += Step;
		const double Aside = FMath::Sin(Drifted * .09);
		FStageView Next = First;
		Next.At += FVector(Aside * 7, -FMath::Abs(Aside) * 2, .8 * (1 - FMath::Cos(Drifted * .13))) * 100;
		Next.Look.X += Aside * 400;
		Camera->Put(LookFrom(Joining.Step(PoseOf(Next), Step, false)));
	}
	if (Stage::WantsLessMotion()) return; // it does not tremble either
	const FVector Eye = Camera->Now().At / 100;
	const double Hard = FMath::RadiansToDegrees(Herd->Trembles(Eye.X, Eye.Z, Eye.Y) * .011), Now = Herd->Seconds();
	Camera->Tremble = Hard > 6e-4 ? FRotator(Hard * FMath::Sin(Now * 71), 0, Hard * .8 * FMath::Sin(Now * 53 + 1)) : FRotator::ZeroRotator;
}

/** bJumped: this is another moment than the next one, so nothing has moved there. */
void AStageWorms::Draw(bool bJumped)
{
	constexpr size_t Row = size_t(Stage::WormCells) * 4, There = size_t(Stage::WormPoints + 1) * 4 + 3;
	const std::vector<Stage::Worms::Worm>& All = Herd->All();
	Rows.resize(All.size() * Row);
	if (Before.size() != Rows.size()) bJumped = true;
	Before.resize(Rows.size());
	int32 Next = 0;
	for (size_t I = 0; I < All.size(); I++)
	{
		const Stage::Worms::Worm& Worm = All[I];
		float *Now = &Rows[I * Row], *Old = &Before[I * Row];
		FMemory::Memcpy(Now, Worm.Cells, Row * sizeof(float));
		if (bJumped || Old[There] <= 0) FMemory::Memcpy(Old, Now, Row * sizeof(float)); // it comes out of the sand now
		for (const Stage::WormHeap& Heap : Worm.Heaps)
		{
			UStaticMeshComponent* Part = Heaps[Next++];
			if (Part->IsVisible() != Heap.bShown) Part->SetVisibility(Heap.bShown);
			if (Heap.bShown) Part->SetRelativeTransform(FTransform(FRotator(0, -FMath::RadiansToDegrees(Heap.Turn), 0), FVector(Heap.X, Heap.Z, 0) * 100, FVector(Heap.Wide, Heap.Deep, Heap.High)));
		}
	}
	SendTable(Table, Rows, Before);
	Before = Rows;
}

/** The light of this moment, in the numbers of the page. */
void AStageWorms::Light()
{
	if (!Sky.IsValid() || !Sparkle.IsValid()) return;
	const Stage::Hour& Now = Sky->Light();
	const auto Colour = [](const Stage::Three& C, float Times) { return FLinearColor(C.X, C.Y, C.Z) * Times; };
	for (UMaterialInstanceDynamic* Its : {Hide.Get(), Sand.Get()})
	{
		Its->SetVectorParameterValue(TEXT("Moon"), Moon * Now.Night);
		Its->SetVectorParameterValue(TEXT("Lamps"), Sparkle->LightOf(LampZones) * .9f);
		Its->SetScalarParameterValue(TEXT("Candela"), Sky->Candela());
	}
	Sand->SetVectorParameterValue(TEXT("Key"), Colour(Now.KeyColour, Now.KeyStrength * FMath::Max(0.f, Now.KeyDir.Y)));
	Sand->SetVectorParameterValue(TEXT("Above"), Colour(Now.Above, Now.Ambient));
}
