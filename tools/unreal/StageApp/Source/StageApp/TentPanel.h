// How bright the video on the tent is. Below the list of light demos, which bring it.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SCompoundWidget.h"

class AStageTent;

class STentPanel : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(STentPanel) {}
		/** Somebody moves the slider. */
		SLATE_EVENT(FSimpleDelegate, OnUse)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageTent* InTent);

private:
	TWeakObjectPtr<AStageTent> Tent;
	FSimpleDelegate OnUse;
	FSlateBrush Panel;
};
