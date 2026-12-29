// The animals between the people, such as cats and bunnies, or coconuts with the Thai theme, which animal-shapes.ts draws. Animals.h makes them run, fly and dance, and Shaders/Animals.ush bends one shape for each kind into all of them.
#pragma once

#include "Animals.h"
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StageAnimals.generated.h"

class AStageCrowd;
class AStageShow;
class AStageSky;
class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UTexture2D;

/** Where all animals of a kind are now, in metres: to the right, towards the audience, and up. */
struct FStageAnimals
{
	FString Name;
	TArray<FVector> Places;
};

UCLASS()
class AStageAnimals : public AActor
{
	GENERATED_BODY()

public:
	AStageAnimals();
	/** After the people, whose map they use. Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageShow* InShow, AStageSky* InSky, AStageCrowd* InCrowd);
	virtual void Tick(float Seconds) override;

	bool IsThere() const { return Herd.IsValid(); }
	/** How many of those are out who would be at this hour, from 0 to 1. As with the people, they come and leave over the plain, and only with 0 all are gone at once. */
	float Share() const { return Wanted; }
	void SetShare(float Value) { Wanted = FMath::Clamp(Value, 0.f, 1.f); }
	/** Those of the theme that the stage wears. */
	TArray<FStageAnimals> Kinds() const;

private:
	TUniquePtr<Stage::Animals> Herd;
	TArray<FString> Names; // of the kinds, those of all themes
	int32 Laid = -1;       // the theme whose things they run round
	TArray<int32> Wears;   // for every theme of the lights, whose animals it has
	int32 Each = 1;        // so many kinds belong to a theme
	std::vector<float> Before; // the table of the last frame
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageCrowd> Crowd;
	float Wanted = 1;
	double Passed = 0; // seconds of the music, which goes as fast as the lights
	int32 Frames = 0;

	UPROPERTY() TObjectPtr<UTexture2D> Table; // a row for each of them now, and below it a row for each as they were
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Body;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Feet;
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Shapes; // one for each kind
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Shades; // the same once more, only for the shadow of the sun or the moon
	UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Shadows;        // soft and dark, under every one
};
