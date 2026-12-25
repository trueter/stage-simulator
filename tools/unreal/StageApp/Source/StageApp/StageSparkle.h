// The mirror balls over the booth: they show the stage lights in their small mirrors, and two of them throw moving spots of light round the stage, as on the page.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Sparkle.h"
#include "StageSparkle.generated.h"

class AStageShow;
class AStageSky;
class FMirrorPass;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UStaticMesh;
class UStaticMeshComponent;

UCLASS()
class AStageSparkle : public AActor
{
	GENERATED_BODY()

public:
	AStageSparkle();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageShow* InShow, AStageSky* InSky);
	virtual void Tick(float Seconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

private:
	UStaticMeshComponent* Hang(UStaticMesh* Shape, UMaterialInterface* Skin, const FTransform& Where);

	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	std::vector<Stage::ZoneRun> Runs;
	float Throws[Stage::Zones] = {}, Fills[Stage::Zones] = {}; // how much of a zone the balls throw back, and how much of it is everywhere under the tent
	FVector From[2] = {FVector::ZeroVector, FVector::ZeroVector};
	double Passed = 0; // seconds that the balls have turned
	TSharedPtr<FMirrorPass, ESPMode::ThreadSafe> Spots;

	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Mirrors;
};
