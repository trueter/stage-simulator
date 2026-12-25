// The panel for the time of day: clock, slider, a button for each moment worth seeing, clouds, haze, people, animals, and the joke of the page about moop: only Clean is accepted.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SCompoundWidget.h"

class AStageAnimals;
class AStageCrowd;
class AStageSky;

class STimePanel : public SCompoundWidget
{
public:
	/** Makes a button that looks like all the others. */
	using FMakeButton = TFunction<TSharedRef<SWidget>(const FText& Words, TFunction<void()> Press)>;

	SLATE_BEGIN_ARGS(STimePanel) {}
		SLATE_ARGUMENT(FMakeButton, Button)
		/** Somebody moves a slider or presses a button. */
		SLATE_EVENT(FSimpleDelegate, OnUse)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageSky* InSky, AStageCrowd* InCrowd, AStageAnimals* InAnimals);

private:
	TSharedRef<SWidget> Share(const FText& Name, TFunction<float()> Get, TFunction<void(float)> Set);
	TSharedRef<SWidget> MoopLevel();
	/** Somebody has just tried another value than Clean. */
	bool IsRefusing() const;

	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageCrowd> Crowd;
	TWeakObjectPtr<AStageAnimals> Animals;
	FSimpleDelegate OnUse;
	FSlateBrush Panel;
	float Moop = 0;        // what the slider shows while it refuses
	double RefusedAt = -100;
};
