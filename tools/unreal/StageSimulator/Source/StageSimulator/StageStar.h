// A star that marks a favourite, drawn with lines: gold and thick when it is one.
#pragma once

#include "CoreMinimal.h"
#include "Widgets/SLeafWidget.h"

class SStageStar : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SStageStar) : _Lit(false), _Shows(true) {}
		SLATE_ATTRIBUTE(bool, Lit)
		/** Its place stays free while it does not. */
		SLATE_ATTRIBUTE(bool, Shows)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args) 
	{
		Lit = Args._Lit;
		Shows = Args._Shows;
	}
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(14, 14); }

private:
	TAttribute<bool> Lit, Shows;
};
