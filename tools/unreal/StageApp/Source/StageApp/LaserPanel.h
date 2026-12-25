// The panel for the laser: on or off, its pattern and colour, and a slider for all the rest.
#pragma once

#include "CoreMinimal.h"
#include "StageLaser.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SCompoundWidget.h"

class SLaserPanel : public SCompoundWidget
{
public:
	/** Makes a button that looks like all the others. Lit: whether it is the one that is on. */
	using FMakeButton = TFunction<TSharedRef<SWidget>(const FText& Words, TFunction<void()> Press, TFunction<bool()> Lit)>;

	SLATE_BEGIN_ARGS(SLaserPanel) {}
		SLATE_ARGUMENT(FMakeButton, Button)
		/** Somebody moves a slider or presses a button. */
		SLATE_EVENT(FSimpleDelegate, OnUse)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageLaser* InLaser);

private:
	TSharedRef<SWidget> Slider(const FText& Name, ELaserPart Part, TFunction<FText(double)> Say);

	TWeakObjectPtr<AStageLaser> Laser;
	FSimpleDelegate OnUse;
	FSlateBrush Panel;
};
