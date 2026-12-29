// "Play Dune", the joke of the stage page: one sandworm beside the stage and a herd far out on the plain. Worms.h moves them, and Shaders/Worm.ush bends their skin.
// They have the app for themselves: the demo flight ends when they come, and they leave when it starts.
#pragma once

#include "CoreMinimal.h"
#include "Flight.h"
#include "GameFramework/Actor.h"
#include "StageData.h"
#include "Worms.h"
#include "StageWorms.generated.h"

class AStageCamera;
class AStageFlight;
class AStageShow;
class AStageSky;
class AStageSparkle;
class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UStaticMeshComponent;
class UTexture2D;

UCLASS()
class AStageWorms : public AActor
{
	GENERATED_BODY()

public:
	AStageWorms();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageCamera* InCamera, AStageSky* InSky, AStageSparkle* InSparkle, AStageFlight* InFlight, AStageShow* InShow);
	virtual void Tick(float Seconds) override;

	bool IsThere() const { return Herd.IsValid(); }
	bool IsOn() const { return bOn; }
	/** Whether the camera drifts past them. A hand that moves it ends that, and so does a view. */
	bool Leads() const { return bLeads; }
	/** Since they came. */
	double Seconds() const { return bOn ? Herd->Seconds() : 0; }
	/** Where the camera begins. */
	const FStageView& View() const { return First; }

	/** They begin with a clean plain, in the desert: a theme ends, and they end when somebody chooses another one. */
	void Play();
	void Stop();
	/** To a moment: the one beside the stage stands up between 5 and 11 seconds and leaps from 17 to 22, and after 26 it begins again. */
	void Seek(double Second);

private:
	void MoveCamera(double Step);
	void Draw(bool bJumped);
	void Light();

	TUniquePtr<Stage::Worms> Herd;
	FStageView First;
	Stage::FlightJoin Joining;
	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageSparkle> Sparkle;
	TWeakObjectPtr<AStageFlight> Flight;
	TWeakObjectPtr<AStageShow> Show;
	bool bOn = false, bLeads = false;
	double Drifted = 0; // seconds that the camera has been on its way
	FLinearColor Moon = FLinearColor::Black;
	std::vector<float> Rows, Before; // the table now and in the last frame

	UPROPERTY() TObjectPtr<UTexture2D> Table;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Hide;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Sand;
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Moved; // the worms and their clouds of sand: beside the stage, with its shadow, then far out
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Heaps;          // of all worms, in their order
};
