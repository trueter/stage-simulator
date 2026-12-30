// What people have chosen for all light demos: brightness, speed, and the patterns along the wire and of the sign, with the words and limits of the stage page. LooksPanel.h lets them change it.
#pragma once

#include "CoreMinimal.h"
#include "DemoPlayer.h"
#include "StageData.h"

/** What a slider changes. 1 is the full brightness and the usual speed. Turn: how far one flower or pole is behind the one before. */
enum class ELightPart : uint8 { Bright, Speed, WireSpeed, Turn, SignSpeed };
/** What can have a pattern of its own: the spirals and poles, where it runs along the wire, and the two parts of the sign. */
enum class ELightPlace : uint8 { Spirals, Poles, Logo, Edge };

/** The buttons for playing live, in the words of the page and in the order that the light programs count them. */
struct FLivePlan
{
	struct FEntry
	{
		FText Name, About;
		TArray<FText> Looks; // of a level: its programs
	};
	TArray<FEntry> Levels, Moments, Accents, Moods; // moods: sets of colours
	double Slowest = 50, Fastest = 200; // beats a minute
	TArray<float> Steps; // from which strength of the music on, 0 to 1, it gets the second level, the third and so on
	TArray<FString> Zones; // the parts of the stage that light up together
};

/** What the stage can wear. The first one is the stage as it is. */
struct FStageTheme
{
	FText Name, About;
	TArray<FText> Moods; // what each set of colours of playing live is in it
	int32 Laser = 0;     // the colour that its laser has until somebody picks another
	FString Picture;     // the word on its button, an icon that is 24 high, or nothing
	float Wide = 0;      // of that picture
	TArray<FVector> Isles;   // it stands on an island in the sea: x, z and radius of each, in metres as on the page. Empty: at the festival
	TArray<FVector> Dancers; // x, height and z of their podiums
	TArray<FVector> Stands;  // what people walk round there: x, z and how far it reaches
	TArray<FString> Without; // the parts of the stage that are not there with it. Their lights are dark in the picture
	bool bHasHigh = false;
	FStageView High; // in place of the views from far above the city
};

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
	bool IsThere() const { return bThere; }

	/** The demo flight runs the lights, as the page does: every program with its own patterns and at the usual speed. Only the brightness counts. */
	void Lead(bool bIt) { bLed = bIt; }
	/** Somebody plays live to this many beats a minute: every program with its own patterns again, and everything that moves goes with the music. 0 when it is over. */
	void Follow(double InBeats) { Beats = InBeats; }
	/** The stage opens, and its lights come on one after the other: the second of that. -1 when all are on. */
	void Open(double Second) { Opens = Second; }
	/** Whether one of the two runs the lights. */
	bool IsLed() const { return bLed || Beats > 0; }
	const FLivePlan& Live() const { return Plan; }
	/** How often a pattern or a direction was picked, which ends the demo flight. */
	uint32 Picks() const { return Picking; }

	/** Whether this stage has such lights. The Playground has none of them, the prayer grove only strips round its trees. */
	bool Has(ELightPlace Place) const { return bHasPlace[int32(Place)]; }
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

	/** The most flashes in a second that any part of the stage may have, whatever a light demo does. */
	int32 Flashes() const { return MostFlashes; }
	/** Stays within what is allowed, also the next time the app opens. */
	void PickFlashes(int32 Number);
	int32 FewestFlashes() const { return FewestAllowed; }
	int32 HighestFlashes() const { return MostAllowed; }

	/** Never empty once it has begun. */
	const TArray<FStageTheme>& Themes() const { return AllThemes; }
	/** What it wears now, or nothing. */
	const FStageTheme* Worn() const { return AllThemes.IsValidIndex(WornNumber) ? &AllThemes[WornNumber] : nullptr; }
	/** The joke beside them. Only its name, what it is about and its picture. */
	const FStageTheme& Dune() const { return Joke; }
	/** What the lights, the laser and the animals wear. */
	int32 Theme() const { return WornNumber; }
	/** Also the next time the app opens. */
	void Wear(int32 Number);

	/** How fast everything moves that goes with the lights: also the laser, the mirror balls, the video on the tent and the dancers. Programs are made for 120 beats a minute. */
	double Pace() const { return Beats > 0 ? Beats / 120 : bLed ? 1 : Get(ELightPart::Speed); }
	/** Tells the light demos what counts now. */
	void Send(Stage::DemoPlayer& To) const;

private:
	FText PlaceNames[Places], WireName, SignName;
	bool bHasPlace[Places] = {};
	TArray<FText> WirePatterns, SignPatterns;
	FRange Ranges[Parts];
	double Values[Parts] = {1, 1, 1, .5, 1};
	int32 Picked[Places] = {};
	bool bClockwise[Places] = {true, true, true, false};
	uint32 Picking = 0;
	bool bLed = false;
	FLivePlan Plan;
	TArray<FStageTheme> AllThemes;
	FStageTheme Joke;
	int32 WornNumber = 0;
	bool bThere = false;
	double Beats = 0, Opens = -1;
	int32 FewestAllowed = 1, MostAllowed = 3, MostFlashes = 3;
};
