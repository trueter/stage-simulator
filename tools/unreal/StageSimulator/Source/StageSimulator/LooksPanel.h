// The settings of the lights, in the tab Lights. Pieces, because not all of them belong to the demos: the brightness of all lights together, the speed of the demos, the patterns of spirals, poles and sign, and the flash limit, which is in the help.
#pragma once

#include "CoreMinimal.h"
#include "LightLook.h"
#include "StageUi.h"
#include "Widgets/SCompoundWidget.h"

class AStageShow;

class SLooksPanel : public SCompoundWidget
{
public:
	enum class EPiece : uint8 { Bright, Flashes, Speed, Patterns };

	SLATE_BEGIN_ARGS(SLooksPanel) : _Piece(EPiece::Bright) {}
		SLATE_ARGUMENT(FStageUi, Ui)
		SLATE_ARGUMENT(EPiece, Piece)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AStageShow* InShow);

private:
	/** What the next press changes: spirals, poles or both of them, and one part of the sign. */
	enum class EWires : uint8 { Both, Spirals, Poles };
	TSharedRef<SWidget> Flashes(const FLightLook& Its);
	TSharedRef<SWidget> Patterns(const FLightLook& Its);
	TSharedRef<SWidget> Slider(const FText& Name, ELightPart Part);
	void PickWires(int32 Pattern);
	/** Whether this is the pattern of what the buttons are about. */
	bool ShowsWires(int32 Pattern) const;
	bool IsLed() const;
	/** The name of a pattern, for when its buttons are closed. */
	FText Says(ELightPlace First, ELightPlace Second) const;

	TWeakObjectPtr<AStageShow> Show;
	FStageUi Ui;
	EWires Wires = EWires::Both;
	ELightPlace SignPart = ELightPlace::Logo;
};
