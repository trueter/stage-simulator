#include "StagePeople.h"

#include "Animation/AnimSequence.h"
#include "Animation/AnimSequenceTransformProviderBuilder.h"
#include "Animation/AnimSequenceTransformProviderData.h"
#include "Components/InstancedSkinnedMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/SkinnedAsset.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

AStagePeople::AStagePeople()
{
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
}

FString AStagePeople::Begin()
{
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/people.json")))) return FString();
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/people.json cannot be read");

	std::vector<Stage::ActMove> Moves;
	TArray<UAnimSequence*> Recorded;
	static const TCHAR* const Kinds[] = {TEXT("stand"), TEXT("talk"), TEXT("dance"), TEXT("walk")}; // as in ActKind
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("moves")))
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		const FString Name = One->GetStringField(TEXT("asset")), Does = One->GetStringField(TEXT("does"));
		UAnimSequence* Move = LoadObject<UAnimSequence>(nullptr, *Name);
		if (!Move) return FString::Printf(TEXT("%s is missing. Make the level again"), *Name);
		for (int32 I = 0; I < UE_ARRAY_COUNT(Kinds); I++)
			if (Does == Kinds[I])
			{
				Moves.push_back({Stage::ActKind(I), Move->GetPlayLength(), One->GetNumberField(TEXT("beats")), One->GetNumberField(TEXT("speed"))});
				Recorded.Add(Move);
			}
	}
	TUniquePtr<Stage::Acting> Made = MakeUnique<Stage::Acting>(std::move(Moves));
	if (!Made->IsThere()) return TEXT("Data/people.json has nobody who walks and dances");

	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("figures")))
	{
		USkinnedAsset* Body = LoadObject<USkinnedAsset>(nullptr, *V->AsString());
		if (!Body) return FString::Printf(TEXT("%s is missing. Make the level again"), *V->AsString());
		UInstancedSkinnedMeshComponent* Shape = NewObject<UInstancedSkinnedMeshComponent>(this);
		Shape->SetMobility(EComponentMobility::Movable);
		Shape->SetupAttachment(RootComponent);
		Shape->SetSkinnedAssetAndUpdate(Body);
		Shape->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Shape->SetHasPerInstancePrevTransforms(true);
		Shape->bAffectDynamicIndirectLighting = false; // they would cost more there than anybody sees
		Shape->bAffectDistanceFieldLighting = false;

		UAnimSequenceTransformProviderBuilder* Builder = UAnimSequenceTransformProviderBuilder::MakeBuilder(Body);
		for (UAnimSequence* Move : Recorded)
		{
			FAnimSequenceTransformProviderSequence One;
			One.Sequence = Move;
			Builder->AddSequence(One);
		}
		TArray<FText> Wrong;
		UAnimSequenceTransformProviderDataInstance* Its = Builder->Build(Shape, Wrong);
		if (!Its) return FString::Printf(TEXT("%s cannot do the moves: %s"), *Body->GetName(), Wrong.IsEmpty() ? TEXT("unknown") : *Wrong[0].ToString());
		Shape->SetTransformProvider(Its);
		Shape->RegisterComponent();
		FStageFigure& Figure = Figures.AddDefaulted_GetRef();
		Figure.Shape = Shape;
		Figure.Moves = Its;
	}
	if (Figures.IsEmpty()) return TEXT("Data/people.json has nobody in it");
	Guests.SetNum(Stage::CrowdPeople);
	Acts = MoveTemp(Made);
	return FString();
}

void AStagePeople::Leave(FGuest& One)
{
	if (One.Figure == INDEX_NONE) return;
	Figures[One.Figure].Shape->RemoveInstance(One.Id);
	Figures[One.Figure].Moves->DeallocateTrack(One.Track);
	One = FGuest();
}

void AStagePeople::Show(const Stage::Crowd& Folk, double Dt, double Beat)
{
	if (!Acts) return;
	for (int32 I = 0; I < Stage::CrowdPeople; I++)
	{
		FGuest& One = Guests[I];
		const bool bOn = Folk.IsOn(I);
		const Stage::CrowdPose Now = bOn ? Folk.Pose(I) : Stage::CrowdPose();
		if (!bOn || Now.Guest != One.Guest) Leave(One);
		if (!bOn) continue;

		// The page's x to the right, z to the audience. A figure is made facing Y, which is towards the audience, and a yaw of 0 looks away from it
		const FTransform Where(FRotator(0, 180 - FMath::RadiansToDegrees(Now.Yaw), 0), FVector(Now.X, Now.Z, 0) * 100, FVector(FMath::Max(Now.Size, .001)));
		const Stage::Act& Does = Acts->Update(I, Now, Dt, Beat);
		bool bNew = Does.bNew;
		if (One.Figure == INDEX_NONE)
		{
			const int32 Looks = Now.Guest % Figures.Num(), Track = Figures[Looks].Moves->AllocateTrack(); // as few twins as possible
			if (Track == INDEX_NONE) continue; // with a wrong number Unreal lets somebody move like the first of them, and says nothing
			One.Guest = Now.Guest;
			One.Figure = Looks;
			One.Track = Track;
			One.Id = Figures[Looks].Shape->AddInstance(Where, Track, true);
			One.Before = Where;
			bNew = true;
		}
		const FStageFigure& Figure = Figures[One.Figure];
		if (bNew)
		{
			FAnimSequenceTrackManualData Next;
			Next.SequenceIndex = Does.Move;
			Next.Position = float(Does.At);
			Next.BlendTime = float(Does.Blend);
			Figure.Moves->SetManualData(One.Track, 0, Next);
		}
		else Figure.Moves->SetManualPosition(One.Track, 0, float(Does.At));
		Figure.Shape->SetInstanceTransforms(One.Id, Where, One.Before, true);
		One.Before = Where;
	}
	for (const FStageFigure& Figure : Figures) Figure.Shape->MarkTransformProviderDirty();
}

void AStagePeople::SetShadow(bool bIt)
{
	for (const FStageFigure& Figure : Figures) Figure.Shape->SetCastShadow(bIt);
}
