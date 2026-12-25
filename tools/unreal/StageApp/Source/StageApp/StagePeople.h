// The people around the stage as real figures with recorded moves, if this app was made with some. Crowd.h says where they are, Acting.h which move they do, and Unreal bends them on the graphics chip.
// Their files are not in the repo, because their licences may not allow it. Without them StageCrowd shows its own simple figures.
#pragma once

#include "Acting.h"
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "InstanceDataTypes.h"
#include "StagePeople.generated.h"

class UAnimSequenceTransformProviderDataInstance;
class UInstancedSkinnedMeshComponent;

/** One figure, drawn once for each of those who look like that. */
USTRUCT()
struct FStageFigure
{
	GENERATED_BODY()

	UPROPERTY() TObjectPtr<UInstancedSkinnedMeshComponent> Shape;
	UPROPERTY() TObjectPtr<UAnimSequenceTransformProviderDataInstance> Moves;
};

UCLASS()
class AStagePeople : public AActor
{
	GENERATED_BODY()

public:
	AStagePeople();
	/** Empty if it worked, also if this app has no such people. Otherwise what went wrong. */
	FString Begin();
	bool IsThere() const { return Acts.IsValid(); }
	/** Dt: seconds, 0 while time stands still. Beat: how many the music has played. */
	void Show(const Stage::Crowd& Folk, double Dt, double Beat);
	/** Whether they throw one. */
	void SetShadow(bool bIt);

private:
	struct FGuest
	{
		int32 Guest = 0, Figure = INDEX_NONE, Track = INDEX_NONE;
		FPrimitiveInstanceId Id;
		FTransform Before;
	};
	void Leave(FGuest& One);

	UPROPERTY() TArray<FStageFigure> Figures;
	TUniquePtr<Stage::Acting> Acts;
	TArray<FGuest> Guests;
};
