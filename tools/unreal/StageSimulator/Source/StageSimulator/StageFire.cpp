#include "StageFire.h"

#include "Components/PointLightComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "FirePass.h"
#include "LastPicked.h"
#include "LessMotion.h"
#include "MadeMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Packed.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageSky.h"

static constexpr double Again = 600;                      // seconds, after which Shaders/Fire.ush begins again without a jump
static constexpr float ShineUnits = 200, ShineUp = 450, ShineReach = 9000; // of the page's light, and centimetres
static constexpr float GoOut = 1.2f, ComeBack = 2.5f;     // seconds, for the symbols when words need their place
static constexpr int32 BeamNumbers = 13;                  // see fire.ts

AStageFire::AStageFire()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
}

/** Six sides for each beam. Reads metres with y up, writes centimetres with z up. */
static void Build(const TArray<float>& Beams, TArray<FMadeCorner>& Corners, TArray<int32>& Order)
{
	const auto Turned = [](const FVector3f& V) { return FVector3f(V.X, V.Z, V.Y); };
	for (int32 B = 0; B + BeamNumbers <= Beams.Num(); B += BeamNumbers)
	{
		const float* N = &Beams[B];
		const FVector3f At(N[0], N[1], N[2]), Along(N[3], N[4], N[5]), Across(N[6], N[7], N[8]);
		const FVector3f Axes[3] = {Along, FVector3f::CrossProduct(Across, Along), Across};
		for (int32 Side = 0; Side < 6; Side++)
		{
			const int32 A = Side / 2, U = (A + 1) % 3, V = (A + 2) % 3;
			const FVector3f Face = Axes[A] * (Side % 2 ? 1.f : -1.f), Right = Axes[U], Up = FVector3f::CrossProduct(Face, Right);
			const int32 First = Corners.Num();
			for (const FVector2f& C : {FVector2f(-1, -1), FVector2f(1, -1), FVector2f(1, 1), FVector2f(-1, 1)})
				Corners.Add(FMadeCorner{Turned(At + Face * N[9 + A] + Right * (C.X * N[9 + U]) + Up * (C.Y * N[9 + V])) * 100, Turned(Face), {FVector2f(N[12], 0), FVector2f(0, 0)}});
			for (const int32 I : {0, 1, 2, 0, 2, 3}) Order.Add(First + I);
		}
	}
}

static const TCHAR* const SymbolsOut = TEXT("Symbols");
static const TCHAR* const HeartOut = TEXT("Heart");

void AStageFire::ShowSky(bool bIt)
{
	bSymbols = bIt;
	Keep();
}

void AStageFire::ShowHeart(bool bIt)
{
	bHeart = bIt;
	Keep();
}

void AStageFire::Keep() const
{
	TArray<FString> Out;
	if (!bSymbols) Out.Add(SymbolsOut);
	if (!bHeart) Out.Add(HeartOut);
	FLastPicked::Keep(FLastPicked::FireOut, FString::Join(Out, TEXT("|")));
}

FString AStageFire::Begin(AStageSky* InSky)
{
	Sky = InSky;
	TArray<FString> Gone;
	FLastPicked::Read(FLastPicked::FireOut).ParseIntoArray(Gone, TEXT("|"));
	bSymbols = !Gone.Contains(SymbolsOut);
	bHeart = !Gone.Contains(HeartOut);
	Noise = LoadObject<UTexture2D>(nullptr, TEXT("/Game/Sky/Noise.Noise"));
	Shapes = LoadObject<UTexture2D>(nullptr, TEXT("/Game/Sky/Symbols.Symbols"));
	UMaterialInterface* Planks = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky/M_Wood.M_Wood"));
	if (!Noise || !Shapes || !Planks) return TEXT("The level is older than this app and has no fire yet. Make it again with app.sh");

	const TCHAR* const Wrong = TEXT("Data/fire.json does not belong to this app");
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/fire.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/fire.json is missing or cannot be read");
	const auto Read = [&All](const TCHAR* Name)
	{
		TArray<float> Out;
		for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(Name)) Out.Add(float(V->AsNumber()));
		return Out;
	};
	const TArray<float> Symbols = Read(TEXT("symbols")), About = Read(TEXT("shapes")), At = Read(TEXT("at"));
	TArray<float> Beams;
	if (Symbols.Num() != FFireStock::Symbols * 5 || About.Num() != 4 || At.Num() != 2 || !Unpack(All, TEXT("beams"), Beams) || Beams.Num() % BeamNumbers) return Wrong;
	FFireStock Stock;
	for (int32 I = 0; I < FFireStock::Symbols; I++)
	{
		const float* N = &Symbols[I * 5];
		Stock.Symbol[I] = FVector4f(N[0], N[1], N[2], N[3]);
		Stock.Tall[I] = N[4];
		Marks[I] = Stock.Symbol[I];
	}
	Stock.Shapes = FVector4f(About[0], About[1], About[2], About[3]);
	Stock.Place = FVector3f(At[0], 0, At[1]);
	Stock.High = float(All->GetNumberField(TEXT("high")));
	Stock.Size = float(All->GetNumberField(TEXT("size")));
	Middle = FVector(At[0], At[1], 0) * 100;

	TArray<FMadeCorner> Corners;
	TArray<int32> Order;
	Build(Beams, Corners, Order);
	UStaticMesh* Heart = MakeMesh(this, Planks, Corners, Order);
	if (!Heart) return TEXT("The wooden heart could not be made");
	Embers = UMaterialInstanceDynamic::Create(Planks, this);
	Wood = NewObject<UStaticMeshComponent>(this);
	Wood->SetMobility(EComponentMobility::Movable);
	Wood->SetupAttachment(RootComponent);
	Wood->SetStaticMesh(Heart);
	Wood->SetMaterial(0, Embers);
	Wood->SetRelativeLocation(Middle);
	Wood->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Wood->bAffectDynamicIndirectLighting = false; // the light below stands for all of its glow
	Wood->bAffectDistanceFieldLighting = false;
	Wood->RegisterComponent();

	Shine = NewObject<UPointLightComponent>(this);
	Shine->SetMobility(EComponentMobility::Movable);
	Shine->SetupAttachment(RootComponent);
	Shine->SetRelativeLocation(Middle + FVector(0, 0, ShineUp));
	Shine->IntensityUnits = ELightUnits::Candelas;
	Shine->Intensity = 0;
	Shine->SourceRadius = 200;
	Shine->AttenuationRadius = ShineReach;
	Shine->CastShadows = false; // it would shine out of one point, and a fire this large does not
	Shine->SetLightColor(FLinearColor(1, .46f, .16f));
	Shine->RegisterComponent();

	Pass = FSceneViewExtensions::NewExtension<FFirePass>(GetWorld(), Stock);
	return FString();
}

void AStageFire::EndPlay(const EEndPlayReason::Type Reason)
{
	Pass.Reset();
	Super::EndPlay(Reason);
}

TStaticArray<FFireInSea, 4> AStageFire::InSea() const
{
	static_assert(FFireStock::Symbols == 4 && FFireNow::Lines <= 4);
	TStaticArray<FFireInSea, 4> Out;
	if (!IsThere() || !Sky.IsValid()) return Out;
	const float Night = .1f + .9f * Sky->Night(); // by day the water is brighter than what it mirrors of the fire
	const bool bWords = Said.bRoom && (Said.Lines[0].Wide > 0 || Said.Lines[1].Wide > 0);
	for (int32 I = 0; I < 4; I++)
	{
		if (!bWords) Out[I] = {Marks[I], 1, bSymbols ? .7f * Night * FMath::Clamp(Lit < 1 ? Lit : 2 - Lit, 0.f, 1.f) : 0.f}; // thin lines, with much sky between them
		else if (I < FFireNow::Lines && Said.Lines[I].Wide > 0) Out[I] = {Said.Lines[I].At, Said.Lines[I].Wide, Night * FMath::Clamp(Said.Lines[I].Sung / 1.5f, 0.f, 1.f) * FMath::Clamp(1 - Said.Lines[I].Gone, 0.f, 1.f)};
	}
	return Out;
}

void AStageFire::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Pass || !Sky.IsValid()) return;
	if (GEngine->GameViewport && GEngine->GameViewport->bDisableWorldRendering) return; // a pause
	if (!Stage::WantsLessMotion()) Passed = FMath::Fmod(Passed + Seconds, Again);
	if (Wood->IsVisible() != bHeart) Wood->SetVisibility(bHeart);
	if (Shine->IsVisible() != bHeart) Shine->SetVisibility(bHeart);

	const float Unit = Sky->Candela(), Night = Sky->Night();
	const float Flicker = 1 + .09f * float(FMath::Sin(Passed * UE_DOUBLE_TWO_PI * 1.3) + FMath::Sin(Passed * UE_DOUBLE_TWO_PI * 2.17) * .7 + FMath::Sin(Passed * UE_DOUBLE_TWO_PI * .41)); // whole turns in Again seconds
	Embers->SetScalarParameterValue(TEXT("Candela"), Unit);
	Embers->SetScalarParameterValue(TEXT("Flicker"), Flicker);
	Shine->SetIntensity(ShineUnits * Flicker * Unit * (1 + 1.7f * Night) / 2.7f); // the same light at every hour, as from the LEDs, see BalanceAt in SkyHours.h

	if (Said.bRoom) Lit = Lit < 1 ? FMath::Max(0.f, Lit - Seconds / GoOut) : FMath::Min(2.f, Lit + Seconds / GoOut);
	else if (Lit >= 2) Lit = 0;
	else if (Lit != 1) Lit = Lit > 1 ? FMath::Max(1.f, Lit - Seconds / GoOut) : FMath::Min(1.f, Lit + Seconds / ComeBack);

	FFireNow Now;
	Now.bSky = bSymbols && Lit > 0 && Lit < 2;
	Now.SymbolsLit = Lit;
	for (int32 I = 0; I < FFireNow::Lines; I++) Now.Words[I] = Said.Lines[I];
	Now.WordsPicture = Said.About;
	Now.WordsLatest = Said.Latest;
	Now.bHeart = bHeart;
	Now.Time = float(Passed);
	Now.Unit = Unit;
	Pass->Show(Now, Noise, Shapes, Said.Pictures);
}
