// The people around the stage. If this app was made with real figures, StagePeople.h shows those. Otherwise Crowd.h moves the joints of simple ones, and Shaders/Crowd.ush bends one body into all of them. Everything that can be worn is a mesh of its own, drawn once for each of those who wear it.
#pragma once

#include "CoreMinimal.h"
#include "Crowd.h"
#include "GameFramework/Actor.h"
#include "StageCrowd.generated.h"

class AStagePeople;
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
	/** Whether they are real figures with recorded moves, and not the simple ones. */
	bool AreReal() const;

private:
	void Dress();

	TUniquePtr<Stage::Crowd> Folk;
	std::vector<float> Before; // the table of the last frame
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	float Wanted = 1;
	double Passed = 0; // seconds of the music, which goes as fast as the lights
	int32 Frames = 0;
	int32 Shaded = -1; // what stage.CrowdShadow was in the last frame

	UPROPERTY() TObjectPtr<AStagePeople> People;
	UPROPERTY() TObjectPtr<UTexture2D> Table; // a row for each of them now, and below it a row for each as they were
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Body;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Feet;
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Shapes; // the body, then everything in the order of CrowdWear
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Shades; // the same once more, only for the shadow of the sun or the moon
	UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Shadows;        // soft and dark, under everybody
};
