// The box of something that is on or off: yellow with a tick when it is on, an empty frame when it is not, yellow with a line when only some of a group are on.
#pragma once

#include "CoreMinimal.h"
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
	FSlateBrush Full, Empty;
};
