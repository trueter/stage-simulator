// The panel for all light demos: brightness and speed, the patterns of spirals and poles, and the sign.
#pragma once

#include "CoreMinimal.h"
#include "LightLook.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SCompoundWidget.h"

class AStageShow;

class SLooksPanel : public SCompoundWidget
{
public:
	/** Makes a button that looks like all the others. Lit: whether it is the one that is on. */
	using FMakeButton = TFunction<TSharedRef<SWidget>(const FText& Words, TFunction<void()> Press, TFunction<bool()> Lit)>;

	SLATE_BEGIN_ARGS(SLooksPanel) {}
		SLATE_ARGUMENT(FMakeButton, Button)
		/** Somebody moves a slider or presses a button. */
		SLATE_EVENT(FSimpleDelegate, OnUse)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageShow* InShow);

private:
	/** What the next press changes: spirals, poles or both of them, and one part of the sign. */
	enum class EWires : uint8 { Both, Spirals, Poles };
	TSharedRef<SWidget> Chips(const TArray<TSharedRef<SWidget>>& All) const;
	TSharedRef<SWidget> Slider(const FText& Name, ELightPart Part);
	void PickWires(int32 Pattern);
	/** Whether this is the pattern of what the buttons are about. */
	bool ShowsWires(int32 Pattern) const;
	bool IsLed() const;

	TWeakObjectPtr<AStageShow> Show;
	FSimpleDelegate OnUse;
	FSlateBrush Panel;
	EWires Wires = EWires::Both;
	ELightPlace SignPart = ELightPlace::Logo;
};
