// The plain out to the horizon, with its streets, and the dry grass on it.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StagePlain.generated.h"

class UMaterialInterface;
class UStaticMesh;
class UStaticMeshComponent;

UCLASS()
class AStagePlain : public AActor
{
	GENERATED_BODY()

public:
	AStagePlain();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin();
	virtual void Tick(float Seconds) override;

private:
	/** One mesh with every blade, or nothing. */
	UStaticMesh* Grow(UMaterialInterface* Straw);

	UPROPERTY() TObjectPtr<UStaticMeshComponent> Ground;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Grass;
};
