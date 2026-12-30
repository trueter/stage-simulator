#include "StageCrowd.h"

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
#include "MadeMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "MovedMesh.h"
#include "Packed.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StagePlace.h"
#include "StageShow.h"
#include "StageSky.h"

static constexpr double Roams = 6500, Tall = 250; // centimetres. They come from up to 56 metres away

static TAutoConsoleVariable<int32> CrowdShown(TEXT("stage.Crowd"), 1, TEXT("0 hides the people, to find out what they cost."));
static TAutoConsoleVariable<int32> CrowdShade(TEXT("stage.CrowdShadow"), 1, TEXT("Shadows of the people. 0: none. 1: of the sun and the moon. 2: also of the stage's own lights, which costs far more."));

AStageCrowd::AStageCrowd()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
}

FString AStageCrowd::Begin(AStageShow* InShow, AStageSky* InSky)
{
	Show = InShow;
	Sky = InSky;
	UMaterialInterface* Skin = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Crowd.M_Crowd"));
	UMaterialInterface* Dark = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Feet.M_Feet"));
	if (!Skin || !Dark) return TEXT("The level is older than this app and has no people yet. Make it again with app.sh");

	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *FStagePlace::File(TEXT("crowd.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/crowd.json is missing or cannot be read");
	const auto Read = [&All](const TCHAR* Name)
	{
		std::vector<double> Out;
		for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(Name)) Out.push_back(V->AsNumber());
		return Out;
	};
	const auto Colours = [](const std::vector<double>& V)
	{
		std::vector<Stage::CrowdColour> Out;
		for (size_t I = 0; I + 2 < V.size(); I += 3) Out.push_back({V[I], V[I + 1], V[I + 2]});
		return Out;
	};
	Stage::CrowdPlan Plan;
	TArray<uint8> Bits;
	if (!Unpack(All, TEXT("solid"), Bits)) return TEXT("Data/crowd.json does not belong to this app");
	for (int32 I = 0; I < Bits.Num() * 8; I++) Plan.Solid.push_back(Bits[I / 8] >> (I % 8) & 1);
	const std::vector<double> Focus = Read(TEXT("focus")), Busy = Read(TEXT("busy")), Spots = Read(TEXT("spots"));
	Plan.Most = All->GetIntegerField(TEXT("most"));
	Plan.Seed = int64_t(All->GetNumberField(TEXT("seed")));
	for (size_t I = 0; I + 1 < Busy.size(); I += 2) Plan.Busy.push_back({Busy[I], Busy[I + 1]});
	for (size_t I = 0; I + 4 < Spots.size(); I += 5) Plan.Spots.push_back({Spots[I], Spots[I + 1], Stage::CrowdKind(int(Spots[I + 2])), Spots[I + 3], Spots[I + 4]});
	Plan.Skins = Colours(Read(TEXT("skins")));
	Plan.Hairs = Colours(Read(TEXT("hairs")));
	Plan.Tops = Colours(Read(TEXT("tops")));
	Plan.Trousers = Colours(Read(TEXT("trousers")));
	Plan.Coats = Colours(Read(TEXT("coats")));
	Plan.Leds = Colours(Read(TEXT("leds")));
	const std::vector<double> Stars = Read(TEXT("stars"));
	for (size_t I = 0; I + 11 < Stars.size(); I += 12)
	{
		const auto Colour = [&Stars, I](size_t N) { return Stage::CrowdColour{Stars[I + N * 3], Stars[I + N * 3 + 1], Stars[I + N * 3 + 2]}; };
		Plan.Stars.push_back({Colour(0), Colour(1), Colour(2), Colour(3)});
	}
	for (const double What : Read(TEXT("starsWear"))) Plan.StarsWear |= 1u << int(What);
	for (const double Move : Read(TEXT("show"))) Plan.Show.push_back(int(Move));
	if (Focus.size() != 2 || Plan.Busy.size() < 2 || Plan.Solid.size() < size_t(Stage::CrowdMap::Side * Stage::CrowdMap::Side) || Plan.Skins.empty() || Plan.Hairs.empty() || Plan.Tops.empty() || Plan.Trousers.empty() || Plan.Coats.empty() || Plan.Leds.empty()) return TEXT("Data/crowd.json does not belong to this app");
	Plan.FocusX = Focus[0];
	Plan.FocusZ = Focus[1];

	Table = MakeTable(Stage::CrowdCells, Stage::CrowdRows, TEXT("Crowd"));
	Body = UMaterialInstanceDynamic::Create(Skin, this);
	Body->SetTextureParameterValue(TEXT("Table"), Table);
	Feet = UMaterialInstanceDynamic::Create(Dark, this);
	Feet->SetTextureParameterValue(TEXT("Table"), Table);

	const FVector Below(-Roams, -Roams, 0), Above(Roams, Roams, Tall);
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("shapes")))
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		TArray<float> At, Facing, About;
		if (!Unpack(One, TEXT("at"), At) || !Unpack(One, TEXT("facing"), Facing) || !Unpack(One, TEXT("part"), About) || Facing.Num() != At.Num() || About.Num() / 4 != At.Num() / 3) return TEXT("Data/crowd.json does not belong to this app");
		TArray<FMadeCorner> Corners;
		for (int32 I = 0; I < At.Num() / 3; I++) // metres with y up to centimetres with z up
		{
			const float *P = &At[I * 3], *N = &Facing[I * 3], *A = &About[I * 4];
			Corners.Add(FMadeCorner{FVector3f(P[0], P[2], P[1]) * 100, FVector3f(N[0], N[2], N[1]).GetSafeNormal(), {FVector2f(A[0], A[1]), FVector2f(A[2], A[3])}});
		}
		TArray<int32> Order;
		for (const TSharedPtr<FJsonValue>& C : One->GetArrayField(TEXT("corners"))) Order.Add(int32(C->AsNumber()));
		UStaticMesh* Shape = MakeMesh(this, Skin, Corners, Order);
		if (!Shape) return TEXT("The people could not be made");
		Shapes.Add(MakeMoved(this, Shape, Body, Below, Above));
		Shades.Add(MakeShade(this, Shape, Body));
	}
	TArray<FMadeCorner> Square;
	for (const FVector2f& Corner : {FVector2f(-1, -1), FVector2f(-1, 1), FVector2f(1, 1), FVector2f(1, -1)}) Square.Add(FMadeCorner{FVector3f(Corner.X, Corner.Y, 0) * 100, FVector3f(0, 0, 1), {Corner, FVector2f(0, 0)}});
	UStaticMesh* Ground = MakeMesh(this, Dark, Square, {0, 1, 2, 0, 2, 3});
	if (!Ground) return TEXT("The people could not be made");
	Shadows = MakeMoved(this, Ground, Feet, Below, Above);

	Folk = MakeUnique<Stage::Crowd>(MoveTemp(Plan));
	return FString();
}

std::vector<Stage::CrowdPoint> AStageCrowd::Places() const
{
	std::vector<Stage::CrowdPoint> Out;
	for (int32 P = 0; P < Stage::CrowdPeople && IsThere() && RootComponent->IsVisible(); P++)
		if (Folk->IsOn(P)) Out.push_back(Folk->Place(P));
	return Out;
}

void AStageCrowd::Dress()
{
	TArray<int32> Who;
	for (int32 I = 0; I < Shapes.Num(); I++)
	{
		Who.Reset();
		for (int32 P = 0; P < Stage::CrowdRows; P++)
			if (Folk->IsOn(P) && (I == 0 || Folk->Wears(P, I - 1))) Who.Add(P);
		DrawFor(Shapes[I], Who);
		DrawFor(Shades[I], Who);
		if (I == 0)
		{
			Who.RemoveAll([](int32 P) { return P >= Stage::CrowdPeople; }); // a podium has no soft shadow
			DrawFor(Shadows, Who);
		}
	}
}

int32 AStageCrowd::Dancers() const // asks the theme, so that the answer to set_theme is right before the next picture
{
	const FStageTheme* Its = IsThere() && Wanted > 0 && Show.IsValid() ? Show->Look().Worn() : nullptr;
	return Its ? FMath::Min(Its->Dancers.Num(), int32(Stage::CrowdDancers)) : 0;
}

void AStageCrowd::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Folk || !Sky.IsValid()) return;
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return; // a pause
	const bool bShown = Wanted > 0 && Sky->High() < 1 && CrowdShown.GetValueOnGameThread() != 0 && !(Show.IsValid() && Show->Parts().IsHidden(TEXT("Crowd"))); // from high above the city nobody can be seen
	const int32 Shade = CrowdShade.GetValueOnGameThread();
	if (RootComponent->IsVisible() != bShown || Shade != Shaded)
	{
		Shaded = Shade;
		RootComponent->SetVisibility(bShown, true);
		for (UInstancedStaticMeshComponent* Shape : Shapes) Shape->SetCastShadow(Shade == 2);
		for (UInstancedStaticMeshComponent* One : Shades) One->SetVisibility(bShown && Shade == 1);
	}
	if (!bShown) return;

	if (Show.IsValid() && Show->Look().Theme() != Wears)
	{
		Wears = Show->Look().Theme();
		if (const FStageTheme* Its = Show->Look().Worn())
		{
			std::vector<std::array<double, 3>> Podiums;
			for (const FVector& At : Its->Dancers) Podiums.push_back({At.X, At.Y, At.Z});
			std::vector<std::array<double, 3>> Obstacles;
			for (const FVector& At : Its->Stands) Obstacles.push_back({At.X, At.Y, At.Z});
			const Stage::CrowdBeach Beach = Its->Isles.IsEmpty() ? Stage::CrowdBeach{} : Stage::CrowdBeach{Its->Isles[0].X, Its->Isles[0].Y, Its->Isles[0].Z};
			Folk->SettleOn(Its->Isles.IsEmpty() ? nullptr : &Beach, Podiums, Obstacles);
		}
	}

	const APlayerController* Player = GetWorld()->GetFirstPlayerController();
	const FVector Eye = Player && Player->PlayerCameraManager ? Player->PlayerCameraManager->GetCameraLocation() / 100 : FVector(0, 0, 100);
	const double Step = FMath::Min(double(Seconds), Stage::CrowdLongestStep);
	Passed += Step * (Show.IsValid() ? Show->Look().Pace() : 1); // they dance to it, but walk at their own speed
	Folk->Update(Stage::WantsLessMotion() ? 0 : Step, Passed * Stage::CrowdBeats, Sky->Hour(), Wanted, Eye.X, Eye.Z, Eye.Y);
	if (Folk->TakeChanged()) Dress();
	const std::vector<float>& Now = Folk->Cells();
	if (Before.size() != Now.size()) Before = Now;
	SendTable(Table, Now, Before);
	Before = Now;
	// Unreal 5.9 can overlook at the start that a material moves its corners, and then smears them. Asked once more, it notices
	if (++Frames == 30)
		for (UInstancedStaticMeshComponent* Shape : Shapes) Shape->MarkRenderStateDirty(); // the shades never show themselves

	const float Glow = 1 + 1.7f * Sky->Night();
	Body->SetScalarParameterValue(TEXT("Seconds"), float(FMath::Fmod(Passed, 3600.)));
	Body->SetScalarParameterValue(TEXT("Light"), Glow * .95f * Sky->Candela());
	Feet->SetScalarParameterValue(TEXT("Light"), (Glow - 1) * Sky->Candela());
}
