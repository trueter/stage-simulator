// The tab Scene: the theme, the time of day with its clock, slider, a button for each moment worth seeing, clouds, haze, people, animals, and the joke of the page about moop: only Clean is accepted.
#pragma once

#include "CoreMinimal.h"
#include "StageUi.h"
#include "Widgets/SCompoundWidget.h"

class AStageAnimals;
class AStageCrowd;
class AStageShow;
class AStageSky;

class STimePanel : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(STimePanel) {}
		SLATE_ARGUMENT(FStageUi, Ui)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageSky* InSky, AStageCrowd* InCrowd, AStageAnimals* InAnimals, AStageShow* InShow);

private:
	/** Somebody has just tried another value than Clean. */
	bool IsRefusing() const;

	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageCrowd> Crowd;
	TWeakObjectPtr<AStageAnimals> Animals;
	TWeakObjectPtr<AStageShow> Show;
	FStageUi Ui;
	float Moop = 0;        // what the slider shows while it refuses
	double RefusedAt = -100;
};
