// What people have chosen for all light demos: brightness, speed, and the patterns along the wire and of the sign, with the words and limits of the stage page. LooksPanel.h lets them change it.
#pragma once

#include "CoreMinimal.h"
#include "DemoPlayer.h"

/** What a slider changes. 1 is the full brightness and the usual speed. Turn: how far one flower or pole is behind the one before. */
enum class ELightPart : uint8 { Bright, Speed, WireSpeed, Turn, SignSpeed };
/** What can have a pattern of its own: the spirals and poles, where it runs along the wire, and the two parts of the sign. */
enum class ELightPlace : uint8 { Spirals, Poles, Logo, Edge };

class FLightLook
{
public:
	static constexpr int32 Parts = 5, Places = 4; // as many as there are in the lists above
	struct FRange
	{
		double Least = 0, Most = 1, Step = 1;
	};

	/** Empty if it worked, otherwise what went wrong. */
	FString Begin();
	bool IsThere() const { return !WirePatterns.IsEmpty(); }

	/** The demo flight runs the lights, as the page does: every program with its own patterns and at the usual speed. Only the brightness counts. */
	void Lead(bool bIt) { bLed = bIt; }
	bool IsLed() const { return bLed; }
	/** How often a pattern or a direction was picked, which ends the demo flight. */
	uint32 Picks() const { return Picking; }

	const FText& Name(ELightPlace Place) const { return PlaceNames[int32(Place)]; }
	/** Of spirals and poles together, and of the whole sign. */
	const FText& Wires() const { return WireName; }
	const FText& Sign() const { return SignName; }
	static bool IsSign(ELightPlace Place) { return Place >= ELightPlace::Logo; }
	/** The first one leaves it to the program. */
	const TArray<FText>& Patterns(ELightPlace Place) const { return IsSign(Place) ? SignPatterns : WirePatterns; }
	int32 Pattern(ELightPlace Place) const { return Picked[int32(Place)]; }
	void SetPattern(ELightPlace Place, int32 Number);
	/** Only the sign has a direction. */
	bool IsClockwise(ELightPlace Place) const { return bClockwise[int32(Place)]; }
	void SetClockwise(ELightPlace Place, bool bIt);

	const FRange& Range(ELightPart Part) const { return Ranges[int32(Part)]; }
	double Get(ELightPart Part) const { return Values[int32(Part)]; }
	/** Stays within the range, and on its steps. */
	void Set(ELightPart Part, double Value);

	/** How fast everything moves that goes with the lights: also the laser, the mirror balls, the video on the tent and the dancers. */
	double Pace() const { return bLed ? 1 : Get(ELightPart::Speed); }
	/** Tells the light demos what counts now. */
	void Send(Stage::DemoPlayer& To) const;

private:
	FText PlaceNames[Places], WireName, SignName;
	TArray<FText> WirePatterns, SignPatterns;
	FRange Ranges[Parts];
	double Values[Parts] = {1, 1, 1, .5, 1};
	int32 Picked[Places] = {};
	bool bClockwise[Places] = {true, true, true, false};
	uint32 Picking = 0;
	bool bLed = false;
};
