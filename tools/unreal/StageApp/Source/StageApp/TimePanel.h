// The panel for the time of day: clock, slider, a button for each moment worth seeing, clouds, haze and people.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SCompoundWidget.h"

class AStageCrowd;
class AStageSky;

class STimePanel : public SCompoundWidget
{
public:
	/** Makes a button that looks like all the others. */
	using FMakeButton = TFunction<TSharedRef<SWidget>(const FText& Words, TFunction<void()> Press)>;

	SLATE_BEGIN_ARGS(STimePanel) {}
		SLATE_ARGUMENT(FMakeButton, Button)
		/** Somebody moves a slider or presses a button. */
		SLATE_EVENT(FSimpleDelegate, OnUse)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageSky* InSky, AStageCrowd* InCrowd);

private:
	TSharedRef<SWidget> Share(const FText& Name, TFunction<float()> Get, TFunction<void(float)> Set);

	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageCrowd> Crowd;
	FSimpleDelegate OnUse;
	FSlateBrush Panel;
};
