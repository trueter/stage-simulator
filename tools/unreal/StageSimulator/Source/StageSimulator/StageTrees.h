// What stands many times round a stage under Fun: trees, bushes and tufts of grass. The level has each shape once, see many_material in Scripts/ground.py, and trees.json says where they all are.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StageTrees.generated.h"

class AStageSky;
class UInstancedStaticMeshComponent;

UCLASS()
class AStageTrees : public AActor
{
	GENERATED_BODY()

public:
	AStageTrees();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageSky* InSky);
	virtual void Tick(float Seconds) override;

private:
	TWeakObjectPtr<AStageSky> Sky;
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Kinds;
};
