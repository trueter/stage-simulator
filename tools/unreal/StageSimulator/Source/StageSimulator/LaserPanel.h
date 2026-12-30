// The laser, in the tab Lights while the demo runs them: on or off, its pattern and colour, and behind a press on their names its beams and how it moves.
#pragma once

#include "CoreMinimal.h"
#include "StageLaser.h"
#include "StageUi.h"
#include "Widgets/SCompoundWidget.h"

class SLaserPanel : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SLaserPanel) {}
		SLATE_ARGUMENT(FStageUi, Ui)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageLaser* InLaser);

private:
	TSharedRef<SWidget> Slider(const FText& Name, ELaserPart Part, TFunction<FText(double)> Say);
	/** Why it is dark, or who runs it, or empty. */
	FText Says() const;
	bool IsFree() const { return Laser.IsValid() && !Laser->IsLed() && !Laser->IsPlayed(); }

	TWeakObjectPtr<AStageLaser> Laser;
	FStageUi Ui;
};
