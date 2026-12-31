// The guide: the three things to know when somebody opens the app for the first time, learned by doing them, and how to find the rest. It takes the place of the help that used to cover the stage at every start.
// A light card beside the place it speaks of, with a ring round that place. It waits until somebody has tried the thing or presses Next, and comes by itself only once.
#pragma once

#include "CoreMinimal.h"
#include "Guide.h"
#include "Styling/SlateBrush.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class SStageGuide : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SStageGuide) {}
	SLATE_END_ARGS()

	/** Where each step points, in the order of Stage::GuideSteps. */
	TArray<TWeakPtr<SWidget>> Places;
	/** How things are now. */
	TFunction<Stage::GuideSeen()> Seen;
	/** Something else is in front: the opening, the help, the demo flight, a pause. */
	TFunction<bool()> Covered;
	/** Everything to be where a step points at. */
	TFunction<void(int32 Step)> Prepare;
	/** How much of the lower edge something else covers, in units of this widget. */
	TFunction<double()> Below;
	/** After every press: a hand is here. */
	TFunction<FReply()> OnPress;

	void Construct(const FArguments& Args);
	virtual void Tick(const FGeometry& Geometry, const double Time, const float Seconds) override;

	/** Whether it comes by itself: nobody has seen it to its end or skipped it, nor put it away since the app started. */
	static bool IsNew();
	/** Whether it stays away until the app starts again, also after a visit to another stage, which makes this widget again. */
	static void Rest(bool bIt);
	/** A step, counted from 0, or -1 while it is off. */
	int32 Now() const { return Step; }
	bool IsOn() const { return Step >= 0; }
	bool HasTried() const { return bTried; }
	void Go(int32 To);
	/** bForGood: it does not come back by itself. */
	void End(bool bForGood = true);
	void Next();
	bool IsOnCard(const FVector2D& Screen) const { return IsThere() && Card && Card->GetTickSpaceGeometry().IsUnderLocation(Screen); }
	/** Plan mode has been open, which covers this widget, so it cannot see that itself. */
	void SawPlan() { bTried |= Step == 1; }

private:
	bool IsThere() const { return Step >= 0 && !(Covered && Covered()); }
	/** The place this step points at, in units of this widget. False if it does not show. */
	bool Place(FVector2D& At, FVector2D& Size) const;
	FVector2D CardAt() const;

	int32 Step = -1;
	FText Words() const;

	bool bTried = false, bCovered = false;
	Stage::GuideSeen Was;
	TSharedPtr<SWidget> Card;
	FSlateBrush Paper, Ring, Dot;
	FButtonStyle Dark, Light;
};
