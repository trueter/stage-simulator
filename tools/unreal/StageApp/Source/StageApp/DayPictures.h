// For app.sh day: goes through a whole day, measures the speed and takes a picture at every stop, and ends the app.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StageData.h"
#include "DayPictures.generated.h"

class AStageCamera;
class AStageFlight;
class AStageLaser;
class AStageShow;
class AStageSky;
class AStageWorms;

UCLASS()
class ADayPictures : public AActor
{
	GENERATED_BODY()

public:
	ADayPictures();
	void Begin(const FStageData& Data, AStageCamera* InCamera, AStageSky* InSky, AStageLaser* InLaser, AStageShow* InShow, AStageFlight* InFlight, AStageWorms* InWorms);
	virtual void Tick(float Seconds) override;

private:
	/** Seconds: before the first stop, and at every stop until the measuring begins, how long it takes, and until the next one. */
	static constexpr double Before = 10, Settle = 3, Measure = 2, Stay = 6;
	struct FStop
	{
		FStageView View;
		double Hour;
		FString Name;
		int32 Pattern = 0; // of the laser, or -1 for none
		int32 Demo = -1; // -1 leaves the light as it is
		double Second = -1; // of the demo flight, which then has the camera and the clock. Less than 0: without it
		double Dune = -1; // the second of the sandworms. Less than 0: without them
	};
	TArray<FStop> Stops;
	TArray<float> Times;
	FString Result;
	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageLaser> Laser;
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageFlight> Flight;
	TWeakObjectPtr<AStageWorms> Worms;
	double Began = 0;
	int32 At = -1;
	bool bTaken = false;
};
