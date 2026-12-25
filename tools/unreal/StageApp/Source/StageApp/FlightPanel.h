// The buttons of the demo flight: play and stop, hold it, from part to part, a slider for its seconds, and whether the camera flies along. Below them the one for the sandworms, as on the page.
#pragma once

#include "CoreMinimal.h"
#include "StageFlight.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SCompoundWidget.h"

class AStageWorms;

class SFlightPanel : public SCompoundWidget
{
public:
	/** Makes a button that looks like all the others. Lit: whether it is on. */
	using FMakeButton = TFunction<TSharedRef<SWidget>(const FText& Words, TFunction<void()> Press, TFunction<bool()> Lit)>;

	SLATE_BEGIN_ARGS(SFlightPanel) {}
		SLATE_ARGUMENT(FMakeButton, Button)
		/** Somebody moves the slider or presses a button. */
		SLATE_EVENT(FSimpleDelegate, OnUse)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageFlight* InFlight, AStageWorms* InWorms);

private:
	TWeakObjectPtr<AStageFlight> Flight;
	TWeakObjectPtr<AStageWorms> Worms;
	FSimpleDelegate OnUse;
	FSlateBrush Panel;
};
