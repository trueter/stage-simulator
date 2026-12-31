// The laser behind the sign, with the patterns, colours and limits of the stage page. LaserPanel.h lets people change it.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "LaserBeams.h"
#include "StageLaser.generated.h"

class AStageShow;
class AStageSky;
class FLaserPass;

/** What a slider changes. Spread and tilt are in degrees, rotation in degrees a second, clockwise as the audience sees it. 1 is the usual speed and the full brightness. */
enum class ELaserPart : uint8 { Beams, Spread, Tilt, Rotation, Speed, Bright };

UCLASS()
class AStageLaser : public AActor
{
	GENERATED_BODY()

public:
	static constexpr int32 Parts = 6; // as many as there are in ELaserPart
	struct FRange
	{
		double Least = 0, Most = 1, Step = 1;
	};
	struct FColour
	{
		FText Name;
		FLinearColor Light = FLinearColor::White;
		bool bRainbow = false;
	};

	AStageLaser();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageShow* InShow, AStageSky* InSky);
	virtual void Tick(float Seconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

	/** The demo flight runs it, until somebody picks a pattern, a colour or a direction. On and off, speed and brightness stay as they are set here. */
	void Lead(bool bIt);
	bool IsLed() const { return bLed; }
	/** Somebody plays the lights live, and the laser goes with the picture and its colours, until somebody changes it here. On and off and the brightness stay as they are set here. */
	bool IsPlayed() const;
	/** The demo flight or the live show could run it now. */
	bool CanFollow() const;
	/** One of them does. */
	bool Follows() const { return IsLed() || IsPlayed(); }
	/** Gives it back to them, or takes it as it is set here. */
	void Follow(bool bIt);
	/** What the flight wants, off for none. Bright: from 0 to 1, of the brightness that is set here. */
	void Cue(const Stage::LaserSettings& Wanted, double Bright);

	/** How much of it is there while the stage opens, from 0 to 1. */
	void Open(double Share) { Opened = Share; }

	/** Whether there is one. */
	bool IsThere() const { return Pass.IsValid(); }
	bool IsOn() const { return Its.bOn; }
	void TurnOn(bool bOn) { Its.bOn = bOn; }
	/** It is on, but dark: live light data runs the lights and has nothing to say about the laser, or somebody plays live and shows the safe light or holds the blackout. */
	bool IsHeldBack() const;
	/** Why it is dark although it is on, for people, or empty. */
	FText Dark() const;
	/** Somebody has hidden it, with its box. */
	bool IsAway() const;

	const TArray<FText>& Patterns() const { return PatternNames; }
	int32 Pattern() const { return int32(Its.Pattern); }
	void SetPattern(int32 Number);
	/** What the picture shows now: that of the demo flight while it runs the laser. -1 for none. */
	int32 PatternNow() const;
	/** Some patterns are one sheet of light. Those have no number of beams. */
	bool HasBeams() const { return !Stage::IsSheet(Its.Pattern); }

	const TArray<FColour>& Colours() const { return Known; }
	int32 Colour() const { return Picked; }
	void SetColour(int32 Number);

	const FRange& Range(ELaserPart Part) const { return Ranges[int32(Part)]; }
	double Get(ELaserPart Part) const;
	/** Stays within the range, and on its steps. Until somebody sets the rotation, each pattern has its own. */
	void Set(ELaserPart Part, double Value);

private:
	/** Somebody has changed it here, so the demo flight and the live show leave it alone. */
	void Take();
	/** Gives it one of the colours, without taking it from anybody. */
	void Dye(int32 Number);

	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	Stage::LaserSettings Its, Cued;
	double CuedBright = 0, Opened = 1;
	bool bLed = false, bLeads = false, bOwnRotation = false; // bLeads: the demo flight is on, whether or not it has the laser
	bool bTaken = false; // from the live show, until it ends
	Stage::LaserRoom Room;
	std::vector<Stage::LaserBlock> AllBlocks; // Room has those that are there with the theme
	TArray<FString> PartOf;                   // which part of the stage each belongs to, or empty
	int32 Wears = 0;                          // the theme that Room is for
	TArray<FText> PatternNames;
	TArray<double> Usual; // how each pattern turns, unless somebody has set the rotation
	TArray<FColour> Known;
	FRange Ranges[Parts];
	int32 Picked = 0, Usually = 0; // colours: the one that it has, and the one that goes with the theme
	double Passed = 0, Moved = 0, Turned = 0; // seconds, seconds times the speed, and radians. They add up, so that nothing jumps when a slider moves
	Stage::LaserPattern Last = Stage::LaserPattern::Fan; // the one that has turned
	TSharedPtr<FLaserPass, ESPMode::ThreadSafe> Pass;
};
