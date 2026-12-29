#include "StageAnimals.h"

#include "Camera/PlayerCameraManager.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "LessMotion.h"
#include "LightLook.h"
#include "MadeMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "MovedMesh.h"
#include "Packed.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageCrowd.h"
#include "StageShow.h"
#include "StageSky.h"

static TAutoConsoleVariable<int32> AnimalsShown(TEXT("stage.Animals"), 1, TEXT("0 hides the animals, to find out what they cost."));

AStageAnimals::AStageAnimals()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
}

FString AStageAnimals::Begin(AStageShow* InShow, AStageSky* InSky, AStageCrowd* InCrowd)
{
	Show = InShow;
	Sky = InSky;
	Crowd = InCrowd;
	if (!InCrowd || !InCrowd->Folks()) return TEXT("The app has no animals, because it has no people");
	UMaterialInterface* Skin = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Animals.M_Animals"));
	UMaterialInterface* Dark = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Feet.M_Feet")); // that of the people. It wants to know no more than cells 4, 7 and 13
	if (!Skin || !Dark) return TEXT("The level is older than this app and has no animals yet. Make it again with app.sh");

	const TCHAR* Wrong = TEXT("Data/animals.json does not belong to this app");
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/animals.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/animals.json is missing or cannot be read");
	const auto Read = [](const TArray<TSharedPtr<FJsonValue>>& From)
	{
		std::vector<double> Out;
		for (const TSharedPtr<FJsonValue>& V : From) Out.push_back(V->AsNumber());
		return Out;
	};
	const std::vector<double> Focus = Read(All->GetArrayField(TEXT("focus"))), Places = Read(All->GetArrayField(TEXT("spots")));
	std::vector<Stage::CrowdSpot> Spots;
	for (size_t I = 0; I + 1 < Places.size(); I += 2) Spots.push_back({Places[I], Places[I + 1], Stage::CrowdKind::Floor});
	TArray<uint8> Bits;
	if (Focus.size() != 2 || Spots.empty() || !Unpack(All, TEXT("covered"), Bits)) return Wrong;
	std::vector<uint8_t> Covered;
	for (const uint8 Eight : Bits)
		for (int32 I = 0; I < 8; I++) Covered.push_back((Eight >> I) & 1);

	Table = MakeTable(Stage::AnimalCells, Stage::AnimalsMost, TEXT("Animals"));
	Body = UMaterialInstanceDynamic::Create(Skin, this);
	Body->SetTextureParameterValue(TEXT("Table"), Table);
	Feet = UMaterialInstanceDynamic::Create(Dark, this);
	Feet->SetTextureParameterValue(TEXT("Table"), Table);

	const FVector Below(-6500, -6500, 0), Above(6500, 6500, 500); // centimetres. They come from up to 54 metres away, and some fly
	std::vector<Stage::AnimalKind> Types;
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("kinds")))
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		Stage::AnimalKind& It = Types.emplace_back();
		It.Step = Stage::AnimalStep(One->GetIntegerField(TEXT("step")));
		It.Size = One->GetNumberField(TEXT("size"));
		for (const double Dance : Read(One->GetArrayField(TEXT("dances")))) It.Dances.push_back(Stage::AnimalDance(int(Dance)));
		for (const TSharedPtr<FJsonValue>& C : One->GetArrayField(TEXT("coats")))
		{
			const std::vector<double> Paint = Read(C->AsArray());
			std::array<Stage::CrowdColour, 6>& Coat = It.Coats.emplace_back();
			for (size_t I = 0; I < Paint.size() && I < 18; I++) Coat[I / 3][I % 3] = Paint[I];
		}
		const std::vector<double> Speed = Read(One->GetArrayField(TEXT("speed")));
		TArray<float> At, Facing, About;
		if (Speed.size() != 2 || It.Dances.empty() || It.Coats.empty() || !Unpack(One, TEXT("at"), At) || !Unpack(One, TEXT("facing"), Facing) || !Unpack(One, TEXT("part"), About) || Facing.Num() != At.Num() || About.Num() / 4 != At.Num() / 3) return Wrong;
		It.Slowest = Speed[0];
		It.Fastest = Speed[1];
		TArray<FMadeCorner> Corners;
		for (int32 I = 0; I < At.Num() / 3; I++) // metres with y up to centimetres with z up
		{
			const float *P = &At[I * 3], *N = &Facing[I * 3], *A = &About[I * 4];
			Corners.Add(FMadeCorner{FVector3f(P[0], P[2], P[1]) * 100, FVector3f(N[0], N[2], N[1]).GetSafeNormal(), {FVector2f(A[0], A[1]), FVector2f(A[2], A[3])}});
		}
		TArray<int32> Order;
		for (const TSharedPtr<FJsonValue>& C : One->GetArrayField(TEXT("corners"))) Order.Add(int32(C->AsNumber()));
		UStaticMesh* Shape = MakeMesh(this, Skin, Corners, Order);
		if (!Shape) return TEXT("The animals could not be made");
		Names.Add(One->GetStringField(TEXT("name")));
		Shapes.Add(MakeMoved(this, Shape, Body, Below, Above));
		Shades.Add(MakeShade(this, Shape, Body));
	}
	Each = All->GetIntegerField(TEXT("each"));
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("worn"))) Wears.Add(int32(V->AsNumber()));
	if (Types.empty() || Each < 1 || int32(Types.size()) % Each) return Wrong;
	TArray<FMadeCorner> Square;
	for (const FVector2f& Corner : {FVector2f(-1, -1), FVector2f(-1, 1), FVector2f(1, 1), FVector2f(1, -1)}) Square.Add(FMadeCorner{FVector3f(Corner.X, Corner.Y, 0) * 100, FVector3f(0, 0, 1), {Corner, FVector2f(0, 0)}});
	UStaticMesh* Ground = MakeMesh(this, Dark, Square, {0, 1, 2, 0, 2, 3});
	if (!Ground) return TEXT("The animals could not be made");
	Shadows = MakeMoved(this, Ground, Feet, Below, Above);

	Herd = MakeUnique<Stage::Animals>(MoveTemp(Types), Each, MoveTemp(Spots), Focus[0], Focus[1], InCrowd->Folks()->Ways(), Covered);
	return FString();
}

TArray<FStageAnimals> AStageAnimals::Kinds() const
{
	TArray<FStageAnimals> Out;
	if (!Herd) return Out;
	for (int32 I = 0; I < Each; I++) Out.Add(FStageAnimals{Names[Herd->First() + I], {}});
	for (int32 I = 0; I < Stage::AnimalsMost && Wanted > 0; I++)
		if (Herd->IsOn(I)) Out[Herd->Kind(I) - Herd->First()].Places.Add(FVector(Herd->Place(I).X, Herd->Place(I).Z, Herd->High(I)));
	return Out;
}

void AStageAnimals::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Herd || !Sky.IsValid() || !Crowd.IsValid()) return;
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return; // a pause
	const bool bShown = Wanted > 0 && Sky->High() < 1 && AnimalsShown.GetValueOnGameThread() != 0; // from high above the city none can be seen
	if (RootComponent->IsVisible() != bShown) RootComponent->SetVisibility(bShown, true);
	if (!bShown) return;

	if (Show.IsValid() && Wears.IsValidIndex(Show->Look().Theme())) Herd->Wear(Wears[Show->Look().Theme()]);
	if (Show.IsValid() && Show->Look().Theme() != Laid)
	{
		Laid = Show->Look().Theme();
		std::vector<std::array<double, 3>> Obstacles;
		if (const FStageTheme* Its = Show->Look().Worn())
			for (const FVector& At : Its->Stands) Obstacles.push_back({At.X, At.Y, At.Z});
		Herd->Lay(Obstacles);
	}
	if (const FStageTheme* Its = Show.IsValid() ? Show->Look().Worn() : nullptr; Its && !Its->Isles.IsEmpty())
	{
		const Stage::CrowdBeach Beach{Its->Isles[0].X, Its->Isles[0].Y, Its->Isles[0].Z};
		Herd->Settle(&Beach);
	}
	else Herd->Settle(nullptr);
	const APlayerController* Player = GetWorld()->GetFirstPlayerController();
	const FVector Eye = Player && Player->PlayerCameraManager ? Player->PlayerCameraManager->GetCameraLocation() / 100 : FVector(0, 0, 100);
	const double Step = Stage::WantsLessMotion() ? 0 : FMath::Min(double(Seconds), Stage::CrowdLongestStep);
	Passed += Step * (Show.IsValid() ? Show->Look().Pace() : 1); // they dance to it, but run at their own speed
	const double Out = .4 + .6 * Crowd->Folks()->HowBusy(Sky->Hour()); // by day fewer people come, and not quite as many fewer animals
	Herd->Update(Step, Passed * Stage::CrowdBeats, Wanted * Out, Crowd->Places(), Eye.X, Eye.Z, Eye.Y);
	if (Herd->TakeChanged())
	{
		TArray<int32> All;
		TArray<TArray<int32>> Who;
		Who.SetNum(Shapes.Num());
		for (int32 I = 0; I < Stage::AnimalsMost; I++)
			if (Herd->IsOn(I))
			{
				All.Add(I);
				Who[Herd->Kind(I)].Add(I);
			}
		for (int32 I = 0; I < Shapes.Num(); I++)
		{
			DrawFor(Shapes[I], Who[I]);
			DrawFor(Shades[I], Who[I]);
		}
		DrawFor(Shadows, All);
	}
	const std::vector<float>& Now = Herd->Cells();
	if (Before.size() != Now.size()) Before = Now;
	SendTable(Table, Now, Before);
	Before = Now;
	if (++Frames == 30) // as in StageCrowd: Unreal 5.9 can overlook at the start that a material moves its corners
		for (UInstancedStaticMeshComponent* Shape : Shapes) Shape->MarkRenderStateDirty();

	const float Glow = 1 + 1.7f * Sky->Night();
	Body->SetScalarParameterValue(TEXT("Light"), Glow * .95f * Sky->Candela());
	Feet->SetScalarParameterValue(TEXT("Light"), (Glow - 1) * Sky->Candela());
}
