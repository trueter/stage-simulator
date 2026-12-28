// How bright the video on the tent is. At the end of the demo's lights, which bring it.
#pragma once

#include "CoreMinimal.h"
#include "StageUi.h"
#include "Widgets/SCompoundWidget.h"

class AStageTent;

class STentPanel : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(STentPanel) {}
		SLATE_ARGUMENT(FStageUi, Ui)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageTent* InTent);

private:
	TWeakObjectPtr<AStageTent> Tent;
	FStageUi Ui;
};
