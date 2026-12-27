// How the app begins, as the stage page does: the first time the camera arrives from the plain while the lights come on, later they only come on in the last view.
// Any key, click or turn of the wheel ends it, see StageOverlay.cpp. Opening.h has the sums, and the stage's show.ts says which light comes when.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Opening.h"
#include "StageData.h"
#include "StageOpening.generated.h"

class AStageCamera;
class AStageFlight;
class AStageLaser;
class AStageShow;
class AStageWorms;

UCLASS()
class AStageOpening : public AActor
{
	GENERATED_BODY()

public:
	AStageOpening();
	/** Whether the app begins with it: not in a test, not when an agent has restarted the app, and not for somebody who wants less motion. */
	static bool ComesAtStart();
	/** Whether nobody has seen the camera arrive yet. */
	static bool IsFirst();

	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(const FStageData& Data, AStageCamera* InCamera, AStageShow* InShow, AStageLaser* InLaser, AStageFlight* InFlight, AStageWorms* InWorms);
	virtual void Tick(float Seconds) override;

	/** Plays it. bFirst: arrives from the plain, at the first view. Gives back why it cannot, or nothing. */
	FString Play(bool bFirst);
	/** All lights are on. bSettle: the camera is at once where it was going. Otherwise something else has it. */
	void End(bool bSettle = true);
	bool IsOn() const { return bOn; }
	/** This one, or the last one, came from the plain to the first view. */
	bool Arrives() const { return bArrives; }
	/** The last one came to its end, or somebody skipped the rest. Otherwise something else took its place. */
	bool HasSettled() const { return bSettled; }

private:
	/** Whether something else has begun that it must not keep waiting. */
	bool IsInTheWay() const;

	Stage::Opening Its;
	FStageView First, Goal;
	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageLaser> Laser;
	TWeakObjectPtr<AStageFlight> Flight;
	TWeakObjectPtr<AStageWorms> Worms;
	double T = 0, Waited = 0; // seconds
	int32 Frames = 0;
	bool bThere = false, bOn = false, bArrives = false, bSettled = false;
};
