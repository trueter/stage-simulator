// The debug view for playing live, as on the page: what sound arrives, what the app makes of it, and what the lights do and why. It only shows, it changes nothing.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SLeafWidget.h"

class AStageLaser;
class AStageShow;

class SHearsView : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SHearsView) : _Laser(nullptr) {}
		SLATE_ARGUMENT(AStageLaser*, Laser)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageShow* InShow);
	virtual void Tick(const FGeometry& Geometry, const double Now, const float Seconds) override;
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float Scale) const override;

private:
	struct FMoment
	{
		double At = 0;
		float Bass = 0, Middle = 0, Treble = 0, Light = 0, Lost = 0;
		bool bKick = false, bBetween = false, bBeat = false;
		FString Sign;
	};

	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageLaser> Laser;
	FSlateBrush White;
	TArray<FMoment> Past; // the oldest first
	double Time = 0;
	float Brightest = .5f, KicksThen = 0, BetweenThen = 0;
	int32 BeatThen = -1;
	uint32 EventsThen = 0;
};
