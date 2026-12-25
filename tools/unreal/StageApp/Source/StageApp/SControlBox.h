// The box that says which agent controls the app and what it does. It lies over the stage and over plan mode.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class SControlBox : public SCompoundWidget
{
public:
	/** What it says now. Without a head it is only one line. */
	struct FWords
	{
		FText Head, Goal, Aim, Doing;
		bool bCanStop = true;
	};

	SLATE_BEGIN_ARGS(SControlBox) {}
		/** Whoever presses the button wants the agents out. */
		SLATE_EVENT(FSimpleDelegate, OnStop)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args);
	void Say(const FWords& In) { Words = In; }
	/** In plan mode the card of a size is at the bottom left. */
	void SetInPlan(bool bIt) { bInPlan = bIt; }

private:
	TSharedRef<SWidget> Box(bool bForPlan);

	FSimpleDelegate Stop;
	FWords Words;
	FSlateBrush Panel;
	FButtonStyle Look;
	bool bInPlan = false;
};
