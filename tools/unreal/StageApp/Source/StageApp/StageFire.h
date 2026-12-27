// The fire: four huge symbols that burn in the sky, and a wooden heart that burns in the middle of the playa.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StageFire.generated.h"

class AStageSky;
class FFirePass;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class UStaticMeshComponent;
class UTexture2D;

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
	/** The middle of the heart on the ground, in centimetres. */
	const FVector& Place() const { return Middle; }

private:
	void Keep() const;

	TWeakObjectPtr<AStageSky> Sky;
	TSharedPtr<FFirePass, ESPMode::ThreadSafe> Pass;
	FVector Middle = FVector::ZeroVector;
	double Passed = 0; // seconds that it has burnt
	bool bSymbols = true, bHeart = true;

	UPROPERTY() TObjectPtr<UTexture2D> Noise;
	UPROPERTY() TObjectPtr<UTexture2D> Shapes;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Wood;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Embers;
	UPROPERTY() TObjectPtr<UPointLightComponent> Shine; // the light of the heart on everything round it
};
