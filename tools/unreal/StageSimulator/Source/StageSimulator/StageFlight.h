// The demo flight: one whole day without a cut, as on the stage page. It leads the camera and the clock, and picks the light demos and the laser patterns. FlightPanel.h has its buttons.
#pragma once

#include "CoreMinimal.h"
#include "Flight.h"
#include "GameFramework/Actor.h"
#include "LaserBeams.h"
#include "StageData.h"
#include "StageFlight.generated.h"

class AStageCamera;
class AStageLaser;
class AStageShow;
class AStageSky;

UCLASS()
class AStageFlight : public AActor
{
	GENERATED_BODY()

public:
	AStageFlight();
	/** InMoving: what else has to stand still while the flight does. Empty if it worked, otherwise what went wrong. */
	FString Begin(const FStageData& Data, AStageCamera* InCamera, AStageShow* InShow, AStageSky* InSky, AStageLaser* InLaser, const TArray<AActor*>& InMoving);
	virtual void Tick(float Seconds) override;

	/** Whether there is one. */
	bool IsThere() const { return Way.IsThere() && Camera.IsValid() && Show.IsValid() && Sky.IsValid() && Laser.IsValid(); }
	/** Whether it is on, stands still or has the camera, and at which second it is. */
	const Stage::FlightClock& Clock() const { return Its; }
	double Long() const { return IsThere() ? Way.Long() : 0; }
	/** Parts count from 0. */
	int32 Part() const { return IsThere() ? Way.PartAt(Its.Now()) : 0; }
	int32 Parts() const { return Cues.Num(); }
	double Begins(int32 Number) const { return Cues.IsValidIndex(Number) ? Way.Parts[size_t(Number)] : 0; }
	/** The light demo and the laser pattern of a part. */
	FText Shows(int32 Number) const;
	/** The same for the part that it is in, but with the laser as it is: somebody may have picked another pattern or turned it off. */
	FText ShowsNow() const;

	/** Goes on from where it was stopped, or from the beginning after the end. */
	void Play();
	/** Leaves everything as it is just now. */
	void Stop();
	/** The camera can still look around meanwhile. */
	void Pause(bool bIt) { Its.Pause(bIt); }
	/** Whether the camera flies along. A hand that moves the camera ends that, and so does a view. */
	void Follow(bool bIt);
	void Seek(double Second);
	void GoToPart(int32 Number);
	void Next();
	void Previous();

private:
	struct FCue
	{
		int32 Demo = 0;
		TArray<Stage::LaserSettings> Lasers; // one for each theme, off if the part has none
	};
	/** What the laser does in a part, in the colours that the stage wears. */
	const Stage::LaserSettings& LaserOf(const FCue& Cue) const;
	/** The light demo of a part, and a pattern of the laser if there is one. */
	FText Words(int32 Number, int32 Pattern) const;
	FStageView Here() const;
	/** The camera is on its way into the flight for so many seconds. */
	void Join(double Seconds);
	/** After a step to another place. */
	void Jumped();
	void Hold(bool bIt);

	Stage::FlightWay Way;
	Stage::FlightClock Its;
	Stage::FlightJoin Joining;
	TArray<FCue> Cues;
	FStageView First;
	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageLaser> Laser;
	TArray<TWeakObjectPtr<AActor>> Moving;
	double TurnFrom = 0, TurnLong = 0, TurnBy = 0; // the clock glides in too: from which second, for how many, and how many hours it was off
	double Asked = 0, Hour = 0; // the time that this has set, and what the sky made of it
	uint32 Picks = 0;
	int32 Told = -1; // the part whose light demo plays
};
