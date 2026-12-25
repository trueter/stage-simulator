// The laser behind the sign, with the patterns, colours and limits of the stage page. LaserPanel.h lets people change it.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "LaserBeams.h"
#include "StageLaser.generated.h"

class AStageShow;
class AStageSky;
class FLaserPass;

/** What a slider changes. Spread and tilt are in degrees, 1 is the usual speed and the full brightness. */
enum class ELaserPart : uint8 { Beams, Spread, Tilt, Speed, Bright };

UCLASS()
class AStageLaser : public AActor
{
	GENERATED_BODY()

public:
	static constexpr int32 Parts = 5; // as many as there are in ELaserPart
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
	/** What the flight wants, off for none. Bright: from 0 to 1, of the brightness that is set here. */
	void Cue(const Stage::LaserSettings& Wanted, double Bright);

	/** Whether there is one. */
	bool IsThere() const { return Pass.IsValid(); }
	bool IsOn() const { return Its.bOn; }
	void TurnOn(bool bOn) { Its.bOn = bOn; }
	/** It is on, but dark, because live light data runs the lights and has nothing to say about the laser. */
	bool IsHeldBack() const;

	const TArray<FText>& Patterns() const { return PatternNames; }
	int32 Pattern() const { return int32(Its.Pattern); }
	void SetPattern(int32 Number);
	/** What the picture shows now: that of the demo flight while it runs the laser. -1 for none. */
	int32 PatternNow() const { return !Its.bOn || (bLed && !Cued.bOn) || IsHeldBack() ? -1 : int32((bLed ? Cued : Its).Pattern); }
	/** Some patterns are one sheet of light. Those have no number of beams. */
	bool HasBeams() const { return !Stage::IsSheet(Its.Pattern); }

	const TArray<FColour>& Colours() const { return Known; }
	int32 Colour() const { return Picked; }
	void SetColour(int32 Number);

	const FRange& Range(ELaserPart Part) const { return Ranges[int32(Part)]; }
	double Get(ELaserPart Part) const;
	/** Stays within the range, and on its steps. */
	void Set(ELaserPart Part, double Value);

private:
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	Stage::LaserSettings Its, Cued;
	double CuedBright = 0;
	bool bLed = false;
	Stage::LaserRoom Room;
	TArray<FText> PatternNames;
	TArray<FColour> Known;
	FRange Ranges[Parts];
	int32 Picked = 0;
	double Passed = 0; // seconds that it has moved
	TSharedPtr<FLaserPass, ESPMode::ThreadSafe> Pass;
};
