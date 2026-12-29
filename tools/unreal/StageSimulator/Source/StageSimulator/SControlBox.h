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
		/** How far something at the bottom left of the stage pushes it up. */
		SLATE_ATTRIBUTE(float, Lift)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args);
	void Say(const FWords& In) { Words = In; }
	/** In plan mode the card of a size is at the bottom left. */
	void SetInPlan(bool bIt) { bInPlan = bIt; }

	/** Not over the stage, because somebody wants to see only the picture. */
	void SetQuiet(bool bIt) { bQuiet = bIt; }

	/** How much room it takes over the stage, or 0 while it is not there. */
	float High() const { return GetVisibility().IsVisible() && !bInPlan && !bQuiet && OnStage ? float(OnStage->GetDesiredSize().Y) : 0; }

private:
	TSharedRef<SWidget> Box(bool bForPlan);

	FSimpleDelegate Stop;
	TSharedPtr<SWidget> OnStage;
	FWords Words;
	FSlateBrush Panel;
	FButtonStyle Look;
	bool bInPlan = false, bQuiet = false;
};
