// What steers the demo flight: a slider for its seconds, from part to part, stand still, and whether the camera flies along. At the bottom right above the button that plays and stops it, and only while it flies.
#pragma once

#include "CoreMinimal.h"
#include "StageFlight.h"
#include "StageUi.h"
#include "Widgets/SCompoundWidget.h"

class SFlightPanel : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SFlightPanel) {}
		SLATE_ARGUMENT(FStageUi, Ui)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageFlight* InFlight);

private:
	TWeakObjectPtr<AStageFlight> Flight;
	FStageUi Ui;
};
