// What shows the way over the picture: a compass, the light that somebody has chosen, and a sign over the stage when the camera is high above the city.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SLeafWidget.h"

class AStageCamera;
class AStageSky;

/** As large as the window. The hand goes through it. */
class SStageMarks : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SStageMarks) {}
		/** How clear the compass is, from 0 to 1. The sign always shows. */
		SLATE_ATTRIBUTE(float, Clear)
		/** The corners of the light that is chosen, or null. */
		SLATE_ATTRIBUTE(const TArray<FVector>*, Light)
		/** A pixel runs along that light, so the line has to stay out of its way. */
		SLATE_ATTRIBUTE(bool, Runs)
		/** How far something at the bottom left pushes the compass up. */
		SLATE_ATTRIBUTE(float, Lift)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, const FString& InSign, AStageCamera* InCamera, AStageSky* InSky);
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float Scale) const override { return FVector2D::ZeroVector; }

private:
	void Compass(const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer, float Opacity) const;
	void Sign(const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer) const;

	void Chosen(const TArray<FVector>& Corners, const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer) const;

	TAttribute<float> Clear, Lift;
	TAttribute<const TArray<FVector>*> Light;
	TAttribute<bool> Runs;
	FString Words;
	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageSky> Sky;
	FSlateBrush Dial, Plate;
};
