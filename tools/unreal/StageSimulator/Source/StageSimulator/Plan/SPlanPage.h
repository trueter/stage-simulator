// Plan mode as the hand meets it: the drawing, and round it the sheets, the list of measurements, the explanation of measuring by hand, and the card for corrections.
// It looks and works like the Plan tab of the stage page.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

#include "../Modes.h"
#include "PlanBoard.h"

class SPlanPage : public SCompoundWidget
{
public:
	DECLARE_DELEGATE_OneParam(FTo, Stage::Mode);

	SLATE_BEGIN_ARGS(SPlanPage) {}
		/** Somebody wants another mode than the one that is open. */
		SLATE_EVENT(FTo, OnMode)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, const TSharedRef<Stage::Plan::Board>& InBoard);
	/** Milliseconds that the last picture of the drawing took. */
	double LastPaint() const;
	/** A drag that began on the stage with this button goes on in the drawing. Nothing is fine too. */
	void Expect(const FKey& Button);
	/** Gives away the button that drags the drawing just now, if one is down. */
	FKey LetGo();
	/** Only the drawing with its numbers: no sheets, no list, no buttons. A card that is open comes back with the rest. */
	bool IsBare() const { return bBare; }
	void SetBare(bool bIt);
	/** For a test: the drawing takes no notice of the mouse. */
	void Ignore(bool bMouse);
	/** Where a place in the drawing, and the field for the real size, are on the desktop. */
	FVector2D ScreenOf(const Stage::Plan::Spot& At) const;
	FVector2D FieldAt() const;

	virtual bool SupportsKeyboardFocus() const override { return true; }
	virtual void Tick(const FGeometry& Geometry, const double Now, const float Seconds) override;
	virtual FReply OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseWheel(const FGeometry& Geometry, const FPointerEvent& Event) override { return FReply::Handled(); } // the stage behind has no part in this
	virtual FReply OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) override;
	virtual FReply OnKeyUp(const FGeometry& Geometry, const FKeyEvent& Event) override;
	virtual void OnFocusLost(const FFocusEvent& Event) override;

private:
	TSharedRef<SWidget> Head();
	/** The switch of the stage in the colours of the drawing, at the same place as there. */
	TSharedRef<SWidget> Modes();
	TSharedRef<SWidget> SheetTab(Stage::Plan::Sheet To);
	TSharedRef<SWidget> Middle();
	TSharedRef<SWidget> Explanation();
	TSharedRef<SWidget> HoldRow(Stage::Plan::Hold Which, const FText& Key, TFunction<FText()> What);
	TSharedRef<SWidget> KeyRow(const FText& Key, TFunction<FText()> What);
	TSharedRef<SWidget> Card();
	TSharedRef<SWidget> Side();
	/** What nobody knows yet, and a button that copies it as a task. */
	TSharedRef<SWidget> Questions();
	/** The list and the last line belong to one drawing. */
	void Renew();
	/** Planning or Wiring. */
	Stage::Mode Open() const;
	TSharedRef<SWidget> Row(const Stage::Plan::Reading& R, bool bWithPart);
	TSharedRef<SWidget> Foot();
	/** Something to press that looks like what is in it. */
	TSharedRef<SWidget> Press(TFunction<void()> Do, const TSharedRef<SWidget>& Inside);
	/** Gone while only the drawing shows. */
	TSharedRef<SWidget> Round(const TSharedRef<SWidget>& Inside);
	TSharedRef<SWidget> Rule(const FSlateBrush& Color, float Thick = 1);

	void Pick(const std::string& Code);
	void Copy();
	void CopyTask();
	bool IsTyping() const;

	TSharedPtr<Stage::Plan::Board> Board;
	FTo ToMode;
	TSharedPtr<class SPlanPicture> Picture;
	TSharedPtr<class SEditableTextBox> Typed;
	std::string Shown;    // the code that the card shows
	bool bBare = false;
	bool bFilling = false; // the card changes its own field
	bool bWired = false;   // the list is the one of the wiring
	double CopiedAt = -10, TaskAt = -10;
	TSharedPtr<class SBox> SideBox, FootBox;
	TSet<int32> Unfolded;  // questions that show their answer so far

	FSlateBrush White, Ink, Light, Pale, Blue, PaleBlue, Green, Framed, Cap, WhiteCap, Tags[3], None;
	FButtonStyle Quiet;
	FEditableTextBoxStyle Field;
	FScrollBarStyle Bar;
	FScrollBoxStyle Long;
};
