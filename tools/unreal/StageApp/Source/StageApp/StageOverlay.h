// Everything between the hand and the stage: it takes mouse, trackpad and keys, and shows the buttons and what the light data does.
// The pointer always stays visible and is never captured by the picture, unlike in the Unreal editor.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class AStageCamera;
class AStageShow;
struct FStageData;

class SStageOverlay : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SStageOverlay) {}
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, const FStageData& InData, AStageCamera* InCamera, AStageShow* InShow, const FString& InProblem);

	virtual bool SupportsKeyboardFocus() const override { return true; }
	virtual void Tick(const FGeometry& Geometry, const double Now, const float Seconds) override;
	virtual FReply OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseButtonDoubleClick(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseButtonUp(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseWheel(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnTouchGesture(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) override;
	virtual FReply OnKeyUp(const FGeometry& Geometry, const FKeyEvent& Event) override;
	virtual void OnFocusLost(const FFocusEvent& Event) override;
	virtual void OnMouseCaptureLost(const FCaptureLostEvent& Event) override;
	virtual FCursorReply OnCursorQuery(const FGeometry& Geometry, const FPointerEvent& Event) const override;

private:
	TSharedRef<SWidget> Button(const FText& Words, TFunction<void()> Press);
	TSharedRef<SWidget> Help();
	void Go(int32 View);
	void Steer();
	void Measure(double Now);
	void Awake() { Idle = 0; }

	const FStageData* Data = nullptr;
	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageShow> Show;
	FString Problem;
	FText Line;
	FButtonStyle Look;
	FSlateBrush Panel;
	TSharedPtr<SWidget> Note, Corner, Bar;
	TSet<FKey> Held;
	FKey Dragging;
	double Idle = 0, Asked = 1;
	FText Speed;
	double MeasuredAt = 0, Processor = 0; // seconds, and seconds of processor time until then
	uint64 FramesUntil = 0;
	bool bGood = false, bHelp = true, bSpeed = false;
};

/** Between a window and the whole screen. */
void ToggleFullScreen();
