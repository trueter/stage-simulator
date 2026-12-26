// The panel for playing the lights live, as on the page: the beat of the music, how strong the light is, build and drop, accents and moments, and what to listen to. What the light makes of it is in packages/lights/src/live-play.ts.
#pragma once

#include "CoreMinimal.h"
#include "DemoScript.h"
#include "Styling/SlateBrush.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class AStageShow;

class SLivePanel : public SCompoundWidget
{
public:
	/** Makes a button that looks like all the others. Lit: whether it is on. */
	using FMakeButton = TFunction<TSharedRef<SWidget>(const FText& Words, TFunction<void()> Press, TFunction<bool()> Lit)>;

	SLATE_BEGIN_ARGS(SLivePanel) {}
		SLATE_ARGUMENT(FMakeButton, Button)
		/** Somebody presses a button. */
		SLATE_EVENT(FSimpleDelegate, OnUse)
		/** Somebody has typed a tempo, and the keys can go back to the stage. */
		SLATE_EVENT(FSimpleDelegate, OnTyped)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageShow* InShow);
	/** The field for the tempo takes the keys now. */
	bool IsTyping() const;

private:
	TSharedRef<SWidget> Row(const TArray<TSharedRef<SWidget>>& All) const;
	Stage::LiveNow Now() const;
	/** Whether a level or a moment shows, and not the safe light. */
	bool Shines(int32 Level, int32 Moment) const;
	Stage::SoundFrom Source() const;
	/** How loud the sound is that arrives, from 0 to 1 over 60 dB, as the meter on the page. */
	float Arriving() const;

	TWeakObjectPtr<AStageShow> Show;
	TSharedPtr<class SEditableTextBox> Typed;
	double Entered = 0, EnteredAt = -1; // the last tempo from the field and when, because the field gives it again when Enter takes the keys away
	FSlateBrush Panel, Dot;
	FEditableTextBoxStyle Field;
	FProgressBarStyle Meter;
};
