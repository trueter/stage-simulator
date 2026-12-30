// The plain out to the horizon, with its streets, and the dry grass on it. With a theme that stands somewhere else: the sea with an island, palm trees, and the podiums of its dancers.
#pragma once

#include "Async/Future.h"
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StageTextiles.h"
#include "StagePlain.generated.h"

class AStageFire;
class AStageShow;
class AStageSky;
class AStageSparkle;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UStaticMesh;
class UStaticMeshComponent;
struct FMeshDescription;

UCLASS()
class AStagePlain : public AActor
{
	GENERATED_BODY()

public:
	AStagePlain();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageShow* InShow, AStageSky* InSky, AStageSparkle* InSparkle);
	/** What burns in the sky, for the sea. */
	void Mirror(AStageFire* InFire) { Fire = InFire; }
	virtual void Tick(float Seconds) override;
	/** Whether the stage stands on an island. */
	bool IsAtSea() const { return bSea; }

private:
	/** One mesh with every blade, or nothing if there is none. Whether it could be read. */
	bool Grow(UStaticMesh*& Out);
	/** What stands on the islands, by the name of the theme. */
	using FSeeds = TMap<FString, TSharedPtr<FMeshDescription>>;
	/** Reads all of it from Data/growth.json. That takes longer than a picture may, so it runs beside them. */
	static FSeeds Sow(const FString& File);
	/** What stands on the island of a theme, or nothing. */
	UStaticMesh* Plant(const FString& Theme);
	/** Another ground, another sky, and what stands on it. */
	void Move();
	/** What the sea mirrors now. */
	void Shine();

	/** A light that the sea mirrors: its zone, where it is in the page's metres, and how much of the zone it is. */
	struct FLamp
	{
		int32 Zone = 0;
		FVector At = FVector::ZeroVector;
		float Share = 0;
	};
	TArray<FLamp> Lamps;
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageSparkle> Sparkle;
	TWeakObjectPtr<AStageFire> Fire;
	FStageTextiles Textiles;
	int32 Wears = 0; // the theme
	bool bSea = false;
	double Passed = 0; // seconds that the waves have moved
	TFuture<FSeeds> Sown; // until the first theme needs it
	FSeeds Seeds;         // what no theme has needed yet

	UPROPERTY() TObjectPtr<UStaticMeshComponent> Ground;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Grass;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Palms;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Shade; // of the palms, in the sun or the moon
	UPROPERTY() TMap<int32, TObjectPtr<UStaticMesh>> Planted; // by the number of the theme
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Sea;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Leaves;
	UPROPERTY() TObjectPtr<UMaterialInterface> Sand;
	UPROPERTY() TObjectPtr<UMaterialInterface> Straw;
	/** Everything with the material of the plain: Ground, and the piece round the stage. */
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Grounds;
	bool bPainted = true;
};
