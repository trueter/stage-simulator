// What says that something is on: the box of a checkbox, and the frame round a button.
// Both give their outline the opacity of what they are in. Slate does that for the inside of a box, but not for its outline, which would stay when the buttons fade away.

// The box of something that is on or off: orange with a tick when it is on, an empty frame when it is not, orange with a line when only some of a group are on.
#pragma once

#include "CoreMinimal.h"
#include "StageStyle.h"
#include "Styling/SlateBrush.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SLeafWidget.h"

class SStageCheck : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SStageCheck) : _State(ECheckBoxState::Unchecked) {}
		SLATE_ATTRIBUTE(ECheckBoxState, State)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args);
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(16, 16); }

private:
	TAttribute<ECheckBoxState> State;
	FSlateBrush Full;
	mutable FSlateBrush Empty; // its outline changes while it is drawn
};

/** On or off: a knob that lies on the right while it is on. */
class SStageSwitch : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SStageSwitch) : _Is(false) {}
		SLATE_ATTRIBUTE(bool, Is)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args);
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(34, 18); }

private:
	TAttribute<bool> Its;
	FSlateBrush On, Off, Knob, DarkKnob;
};

/** Lies over or under a button that is on, and takes no room. */
class SStageLitFrame : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SStageLitFrame) : _Fill(StageStyle::On.CopyWithNewOpacity(.15f)), _Edge(StageStyle::On) {}
		SLATE_ARGUMENT(FLinearColor, Fill)
		SLATE_ARGUMENT(FLinearColor, Edge)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args);
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D::ZeroVector; }

private:
	FLinearColor Edge;
	mutable FSlateBrush Frame;
};
