// The buttons of the demo flight: play and stop, hold it, from part to part, a slider for its seconds, and whether the camera flies along. In the tab Lights while the demo runs them.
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
