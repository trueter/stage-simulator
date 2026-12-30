// The fire: four huge symbols that burn in the sky, and a wooden heart that burns in the middle of the playa.
#pragma once

#include "CoreMinimal.h"
#include "FirePass.h"
#include "Containers/StaticArray.h"
#include "GameFramework/Actor.h"
#include "StageFire.generated.h"

class AStageSky;
class FFirePass;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class UStaticMeshComponent;
class UTexture2D;

/** Words that burn in the sky, for one frame. */
struct FWordsInSky
{
	FFireWords Lines[FFireNow::Lines];
	const UTexture2D* Pictures[FFireNow::Lines] = {};
	FVector4f About = FVector4f(1, 1, 0, 1); // WordsPicture and WordsLatest in FirePass.h
	float Latest = 1;
	bool bRoom = false; // the symbols go out meanwhile
};

/** Something that burns in the sky, for the sea that mirrors it: the way to its middle with y up and half its height one metre away, how many half heights it reaches to the side, and from 0 to 1 how much it burns. */
struct FFireInSea
{
	FVector4f At = FVector4f(0, 1, 0, 1);
	float Wide = 1;
	float Burns = 0;
};

UCLASS()
class AStageFire : public AActor
{
	GENERATED_BODY()

public:
	AStageFire();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageSky* InSky);
	virtual void Tick(float Seconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

	bool IsThere() const { return Pass.IsValid(); }
	bool HasSky() const { return bSymbols; }
	bool HasHeart() const { return bHeart; }
	/** Stays when the app opens again. */
	void ShowSky(bool bIt);
	/** The wood too, not only its flames. Stays as well. */
	void ShowHeart(bool bIt);
	/** Holds until it is told something else. */
	void Say(const FWordsInSky& Words) { Said = Words; }
	/** The words, or without any the symbols. */
	TStaticArray<FFireInSea, 4> InSea() const;
	/** The middle of the heart on the ground, in centimetres. */
	const FVector& Place() const { return Middle; }

private:
	void Keep() const;

	TWeakObjectPtr<AStageSky> Sky;
	TSharedPtr<FFirePass, ESPMode::ThreadSafe> Pass;
	FVector Middle = FVector::ZeroVector;
	double Passed = 0; // seconds that it has burnt
	bool bSymbols = true, bHeart = true;
	FWordsInSky Said;
	FVector4f Marks[4]; // the symbols, as in FFireInSea
	float Lit = 1; // of the symbols, from 0 to 2, see FireLit in Shaders/Fire.usf

	UPROPERTY() TObjectPtr<UTexture2D> Noise;
	UPROPERTY() TObjectPtr<UTexture2D> Shapes;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Wood;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Embers;
	UPROPERTY() TObjectPtr<UPointLightComponent> Shine; // the light of the heart on everything round it
};
