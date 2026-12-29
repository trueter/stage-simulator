// The mirror balls over the booth, which show the stage lights in their small mirrors and throw moving spots of light round the stage, and the candles in the lounges. As on the page.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Sparkle.h"
#include "StageSparkle.generated.h"

class AStageShow;
class AStageSky;
class AStageTent;
class FSparklePass;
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
	FString Begin(AStageShow* InShow, AStageSky* InSky, AStageTent* InTent);
	virtual void Tick(float Seconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	/** The light of one zone, in the page's light. */
	const FLinearColor& Zone(int32 Number) const { return Lit[Number]; }
	/** The light of the first zones together, as it reaches the stage, in the page's light. */
	FLinearColor LightOf(int32 First) const;

private:
	UStaticMeshComponent* Hang(UStaticMesh* Shape, UMaterialInterface* Skin, const FTransform& Where);

	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageTent> Tent;
	std::vector<Stage::ZoneRun> Runs;
	float Throws[Stage::Zones] = {}, Fills[Stage::Zones] = {}; // how much of a zone the balls throw back, and how much of it is everywhere under the tent
	FVector From[2] = {FVector::ZeroVector, FVector::ZeroVector};
	FLinearColor Lit[Stage::Zones];
	double Passed = 0; // seconds that balls have turned and candles have burnt
	TSharedPtr<FSparklePass, ESPMode::ThreadSafe> Pass;

	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Turning; // the balls, in the order of their numbers
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Strings; // they hang from
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Mirrors;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Flames;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Glowing; // a glow round every flame, which always faces the camera
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Glow;
};
