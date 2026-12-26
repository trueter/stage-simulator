// A star that marks a favourite, drawn with lines: gold and thick when it is one.
#pragma once

#include "CoreMinimal.h"
#include "Widgets/SLeafWidget.h"

class SStageStar : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SStageStar) : _Lit(false) {}
		SLATE_ATTRIBUTE(bool, Lit)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args) { Lit = Args._Lit; }
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(14, 14); }

private:
	TAttribute<bool> Lit;
};
