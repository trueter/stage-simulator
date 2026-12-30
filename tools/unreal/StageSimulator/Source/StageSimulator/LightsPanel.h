// The tab Lights, as on the page: who runs the lights, and below that only what goes with it.
#pragma once

#include "CoreMinimal.h"
#include "StageUi.h"
#include "Widgets/SCompoundWidget.h"

class AStageDrums;
class AStageLaser;
class AStageShow;
class AStageTent;

class SLightsPanel : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SLightsPanel) : _Laser(nullptr), _Tent(nullptr), _Drums(nullptr) {}
		SLATE_ARGUMENT(FStageUi, Ui)
		SLATE_ARGUMENT(AStageLaser*, Laser)
		SLATE_ARGUMENT(AStageTent*, Tent)
		SLATE_ARGUMENT(AStageDrums*, Drums)
		/** The list of the demo's programs. */
		SLATE_ARGUMENT(TSharedPtr<SWidget>, Programs)
		/** Somebody wants to look at the light data, which is in DMX. */
		SLATE_EVENT(FSimpleDelegate, OnData)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageShow* InShow);
	/** A field in it has the keys now. */
	bool IsTyping() const;
	/** Somebody holds the blackout down, and an end to that when nobody can hold it any more. */
	bool IsHolding() const;
	void LetGo();
	/** Shows the laser where it is now, to scroll there. Null: whoever runs the lights now has none, or the stage. */
	TSharedPtr<SWidget> OpenLaser();
	/** The row of the four who can run the lights, for the guide. */
	const TSharedPtr<SWidget>& WhoPart() const { return WhoRow; }

private:
	TSharedRef<SWidget> DrumRow(const FArguments& Args);
	TSharedRef<SWidget> Demo(const FArguments& Args);
	TSharedRef<SWidget> MadMapper(const FArguments& Args);
	bool Runs(int32 Who) const;

	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageDrums> Drums;
	FStageUi Ui;
	TSharedPtr<class SLivePanel> Live;
	TSharedPtr<SWidget> Laser, WhoRow;
	const TSharedRef<bool> bFine = MakeShared<bool>(false); // the fold with what a demo can also change is open
};
