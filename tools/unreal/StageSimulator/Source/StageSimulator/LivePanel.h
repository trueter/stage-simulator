// What Live and Autopilot have in the tab Lights, as on the page. Live: what a hand needs at once first, then how strong the light is, its look, the beat, moments and the laser. Autopilot: what to listen to, and what it does. Both: colours, build and drop, accents. What the light makes of it is in packages/lights/src/live-play.ts.
#pragma once

#include "CoreMinimal.h"
#include "DemoScript.h"
#include "StageUi.h"
#include "Styling/SlateBrush.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class AStageLaser;
class AStageShow;

class SLivePanel : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SLivePanel) : _Laser(nullptr) {}
		SLATE_ARGUMENT(FStageUi, Ui)
		SLATE_ARGUMENT(AStageLaser*, Laser)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageShow* InShow);
	/** The field for the tempo takes the keys now. */
	bool IsTyping() const;
	/** Somebody holds the blackout down. */
	bool IsHolding() const { return bHolds; }
	/** Ends that: nobody can hold it any more. */
	void LetGo() { Hold(false); }
	/** Where the laser is, to scroll there. */
	const TSharedPtr<SWidget>& LaserPart() const { return Laser; }

private:
	void Hold(bool bIt);
	TSharedRef<SWidget> Beat();
	TSharedRef<SWidget> Dots() const;
	TSharedRef<SWidget> Hearing();
	void Give(Stage::Press What, double Value = 1);
	Stage::LiveNow Now() const;
	bool IsAutopilot() const;
	/** Whether a level or a moment shows, and not the safe light. */
	bool Shines(int32 Level, int32 Moment) const;
	Stage::SoundFrom Source() const;
	/** How loud the sound is that arrives, from 0 to 1 over 60 dB, as the meter on the page. */
	float Arriving() const;

	TWeakObjectPtr<AStageShow> Show;
	TSharedPtr<class SEditableTextBox> Typed;
	TSharedPtr<SWidget> Laser;
	bool bHolds = false;
	double Entered = 0, EnteredAt = -1; // the last tempo from the field and when, because the field gives it again when Enter takes the keys away
	FStageUi Ui;
	FSlateBrush Dot;
	FEditableTextBoxStyle Field;
	FProgressBarStyle Meter;
};
