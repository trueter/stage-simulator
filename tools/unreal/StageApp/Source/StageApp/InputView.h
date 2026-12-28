// The light data as it arrives, in DMX, as on the page: who sends it, what is wrong with it, every universe, and the 512 channels of one of them.
// It only shows, it changes nothing but which light is chosen. Arrivals.h counts and finds the words, packages/viewer/src/input-view.ts is the same view on the page.
#pragma once

#include "Arrivals.h"
#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SCompoundWidget.h"
#include "Widgets/SLeafWidget.h"

class AStageShow;
struct FStageData;

/** The tiles of the universes and the channels below them. */
class SInputGrid : public SLeafWidget
{
public:
	DECLARE_DELEGATE_OneParam(FChooses, int32);
	SLATE_BEGIN_ARGS(SInputGrid) {}
		/** Somebody clicks a channel that has a light. */
		SLATE_EVENT(FChooses, OnChoose)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, const FStageData& InData);
	/** What there is to show now. Light: the chosen one, or -1. */
	void Show(std::vector<Stage::UniverseNow> InNow, const std::vector<Stage::Warning>& Warnings, int32 Light);
	/** What the channel under the mouse, or the clicked one, is at and does. */
	FText Says() const;

	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float Scale) const override;
	virtual FReply OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual void OnMouseLeave(const FPointerEvent& Event) override;

private:
	const Stage::UniverseNow* Its() const;
	float TilesHigh() const;
	/** Which universe or which channel is there. 0 for none, and universes from the first tile on, counted from 1. */
	void Under(const FVector2D& Place, int32& Tile, int32& Channel) const;

	const FStageData* Data = nullptr;
	FChooses OnChoose;
	FSlateBrush White;
	std::vector<Stage::UniverseNow> Now;
	TArray<int32> Numbers;  // the universes that have a tile
	TSet<int32> Warned;
	int32 Universe = 0, Chosen = -1, Over = 0, Clicked = 0; // Over and Clicked: channels, from 1, or 0
};

class SInputView : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SInputView) {}
		/** Somebody chooses a light by one of its channels. */
		SLATE_EVENT(SInputGrid::FChooses, OnChoose)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, const FStageData& InData, AStageShow* InShow);
	virtual void Tick(const FGeometry& Geometry, const double Now, const float Seconds) override;

private:
	const FStageData* Data = nullptr;
	TWeakObjectPtr<AStageShow> Show;
	FSlateBrush Panel;
	TSharedPtr<SInputGrid> Grid;
	FText Says, Wrong;
	double Last = -1;
};
