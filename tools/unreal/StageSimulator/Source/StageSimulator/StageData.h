// What the app knows about the stage. app.ts writes it to Content/Data/stage.json when the app is built.
#pragma once

#include "CoreMinimal.h"
#include "Fixtures.h"
#include "LightReceiver.h"
#include "StageParts.h"

struct FStageView
{
	FString Name;
	FVector At = FVector::ZeroVector;   // centimetres, z up
	FVector Look = FVector::ZeroVector;
	double Fov = 50;                    // from top to bottom, in degrees
	double Hour = -1;                   // by day, the clock goes there. Less than 0: no matter when
	bool bHigh = false;                 // far above the whole city
	FVector Home = FVector::ZeroVector; // the camera stays near this place, which is the stage or the burning heart
	TArray<FString> Hide;               // parts of the stage that would be in the way
};

/** One light that stands for a piece of LED strip. */
struct FStageLight
{
	struct FPart
	{
		int32 From, To;                 // channels in a frame, red first
		float Share;
	};
	FString Name;
	FVector At = FVector::ZeroVector;
	float Candela = 0, Size = 0, Reach = 0;
	bool bShadow = false;
	TArray<FPart> Parts;
};

/** Where the LEDs of one fixture are in the small picture that the shining surfaces look at. */
struct FStageDots
{
	int32 From, Column, Row, Count;
};

/** A drum that somebody can play. */
struct FStagePad
{
	FVector At = FVector::ZeroVector;
	double Radius = 0;                  // centimetres
	FLinearColor Colour = FLinearColor::White; // as in a web colour, 0 to 1
	double Note = 0;                    // hertz
	TArray<FVector> Rings;              // the tones of its sound: how many times the note, how loud, how many seconds
};

struct FStageData
{
	int32 Size = 0, Wide = 0, Tall = 0;
	std::vector<Stage::Run> Runs;
	TArray<FStageDots> Dots;
	std::vector<Stage::Fixture> Fixtures; // in the order of the light list, which the channels of a frame have too
	TArray<TArray<FVector>> Along;      // for each of them the corners of its line, or the one place where it is
	TArray<FStageLight> Lights;
	TArray<FStagePart> Parts;           // of the stage, which can be hidden
	TArray<FStageView> Views, MoreViews; // the first nine have keys
	TArray<FStagePad> Pads;             // none at most stages
	bool bDigits = true;                // whether the keys 1 to 9 pick the first views. The same as on the page
	FString Marker;                     // what stands over the stage in a high view
	std::vector<uint8_t> Plan;          // a frame with every LED in the colour of the light list

	/** Empty if it worked, otherwise what went wrong. */
	FString Load();
	/** Of the app, such as 0.1.0. version.ts says what else it can be. */
	static const FString& Version();
};
