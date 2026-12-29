// The people around the stage. Crowd.h moves their joints, and Shaders/Crowd.ush bends one body into all of them. Everything that can be worn is a mesh of its own, drawn once for each of those who wear it.
#pragma once

#include "CoreMinimal.h"
#include "Crowd.h"
#include "GameFramework/Actor.h"
#include "StageCrowd.generated.h"

class AStageShow;
class AStageSky;
class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UTexture2D;

UCLASS()
class AStageCrowd : public AActor
{
	GENERATED_BODY()

public:
	AStageCrowd();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageShow* InShow, AStageSky* InSky);
	virtual void Tick(float Seconds) override;

	bool IsThere() const { return Folk.IsValid(); }
	/** How many of those are out who would be at this hour, from 0 to 1. */
	float Share() const { return Wanted; }
	/** Nobody appears or vanishes in front of the camera: they come from the plain and leave the same way. Only with 0 all are gone at once. */
	void SetShare(float Value) { Wanted = FMath::Clamp(Value, 0.f, 1.f); }
	/** How many are around the stage now, also those on their way. */
	int32 Number() const { return IsThere() && Wanted > 0 ? Folk->Number() : 0; }
	/** How many dance on a podium, because the theme has them. */
	int32 Dancers() const;
	/** Where each of them is now: metres, as on the page. */
	std::vector<Stage::CrowdPoint> Places() const;
	/** Nothing without the people. */
	const Stage::Crowd* Folks() const { return Folk.Get(); }

private:
	void Dress();

	TUniquePtr<Stage::Crowd> Folk;
	std::vector<float> Before; // the table of the last frame
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	float Wanted = 1;
	double Passed = 0; // seconds of the music, which goes as fast as the lights
	int32 Frames = 0;
	int32 Wears = 0;   // the theme that they know
	int32 Shaded = -1; // what stage.CrowdShadow was in the last frame

	UPROPERTY() TObjectPtr<UTexture2D> Table; // a row for each of them now, and below it a row for each as they were
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Body;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Feet;
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Shapes; // the body, then everything in the order of CrowdWear
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Shades; // the same once more, only for the shadow of the sun or the moon
	UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Shadows;        // soft and dark, under everybody
};
