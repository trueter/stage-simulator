// The tab Scene: the time of day with its clock, slider, a button for each moment worth seeing, clouds, haze, people, animals, the joke of the page about moop, where only Clean is accepted, and Fun: the sandworms, the themes and other stages.
#pragma once

#include "CoreMinimal.h"
#include "StageUi.h"
#include "Widgets/SCompoundWidget.h"

class AStageAnimals;
class AStageCrowd;
class AStageShow;
class AStageSky;
class AStageWorms;
struct FStageTheme;

class STimePanel : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(STimePanel) {}
		SLATE_ARGUMENT(FStageUi, Ui)
	SLATE_END_ARGS()

	/** The row with the other stages, to scroll there. */
	const TSharedPtr<SWidget>& PlacesPart() const { return PlacesRow; }

	void Construct(const FArguments& Args, AStageSky* InSky, AStageCrowd* InCrowd, AStageAnimals* InAnimals, AStageShow* InShow, AStageWorms* InWorms);

private:
	/** Somebody has just tried another value than Clean. */
	bool IsRefusing() const;

	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageCrowd> Crowd;
	TWeakObjectPtr<AStageAnimals> Animals;
	/** What is on under Fun, or nothing. */
	const FStageTheme* Playing() const;

	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageWorms> Worms;
	TSharedPtr<SWidget> PlacesRow;
	FStageUi Ui;
	float Moop = 0;        // what the slider shows while it refuses
	double RefusedAt = -100;
};
