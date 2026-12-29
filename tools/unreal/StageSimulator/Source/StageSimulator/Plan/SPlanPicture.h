// The drawing of plan mode on the screen. PlanPainter makes the picture, this puts it there with its words and takes the mouse and the trackpad.
#pragma once

#include "CoreMinimal.h"
#include "Fonts/SlateFontInfo.h"
#include "Styling/SlateBrush.h"
#include "UObject/StrongObjectPtr.h"
#include "Widgets/SLeafWidget.h"

#include "PlanBoard.h"

namespace Stage::Plan
{
	/** The page is laid out in the sizes of the web page. This many units of the app are one of them. */
	inline constexpr float PageUnit = 1.15f;

	inline FLinearColor ColorOf(uint32 Color) { return FLinearColor::FromSRGBColor(FColor(uint8(Color >> 16), uint8(Color >> 8), uint8(Color))); }
	inline FString ToText(const std::string& Words) { return FString(UTF8_TO_TCHAR(Words.c_str())); }
	/** A font of this height in the sizes of the web page. */
	FSlateFontInfo FontOf(float Pixels, bool bBold = false);
}

class SPlanPicture : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SPlanPicture) {}
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, Stage::Plan::Board& InBoard);
	/** What lies over the picture, so that no label goes there. */
	void KeepClearOf(const TSharedRef<SWidget>& Other) { Above.Add(Other); }
	/** What fills the whole window, and gets the keys after a click. */
	void BelongTo(const TSharedRef<SWidget>& Other) { Page = Other; }
	/** Milliseconds that the last picture took. */
	double LastPaint() const { return Took; }
	/** A button that the hand holds down already, because it came from the stage like that. The drag goes on here with the next move. */
	void Expect(const FKey& Its) { Expected = Its; }
	/** For a move without the capture, wherever on the page the pointer is: takes that drag over, or goes on with one, and asks for the capture (again). Unhandled if there is none, or if the button has come up since. */
	FReply Join(const FPointerEvent& Event);
	/** Gives away the button that moves the drawing just now, if one is down. */
	FKey LetGo();
	/** Set in a test, so that the real mouse does not disturb it. */
	bool bDeaf = false;
	/** Nothing lies over the drawing, so it has all the room. */
	bool bAlone = false;

	virtual void Tick(const FGeometry& Geometry, const double Now, const float Seconds) override;
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float Scale) const override { return FVector2D(200, 200); }
	virtual FReply OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseButtonDoubleClick(const FGeometry& Geometry, const FPointerEvent& Event) override { return OnMouseButtonDown(Geometry, Event); }
	virtual FReply OnMouseButtonUp(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual void OnMouseLeave(const FPointerEvent& Event) override;
	virtual void OnMouseCaptureLost(const FCaptureLostEvent& Event) override;
	virtual FReply OnMouseWheel(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnTouchGesture(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FCursorReply OnCursorQuery(const FGeometry& Geometry, const FPointerEvent& Event) const override;

private:
	void Repaint(int32 Wide, int32 High, double Scale);
	/** Ends a drag that no click may come of. */
	void Drop();

	Stage::Plan::Board* Board = nullptr;
	TArray<TWeakPtr<SWidget>> Above;
	TWeakPtr<SWidget> Page;
	TStrongObjectPtr<class UTexture2D> Picture;
	FSlateBrush PictureBrush, Round, Flat;
	FSlateFontInfo Bold, Plain, Halo, Large;
	FKey Button, Expected; // the one that is down, and the one that will be
	int32 Painted = 0; // the version of the board that the picture shows
	double Took = 0;
};

/** A few lines as a picture, for the legends. */
class SPlanSign : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SPlanSign) {}
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, const std::vector<Stage::Plan::Stroke>& InLines, float InWide, float InHigh);
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float Scale) const override { return FVector2D(Wide, High) * Stage::Plan::PageUnit; }

private:
	std::vector<Stage::Plan::Stroke> Lines;
	float Wide = 0, High = 0;
};
