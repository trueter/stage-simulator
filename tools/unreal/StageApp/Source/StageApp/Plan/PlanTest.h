// For app.sh plan: uses plan mode by itself as a hand would, through the same events, takes pictures, and writes down what came of it.
#pragma once

#include "CoreMinimal.h"
#include "GenericPlatform/GenericWindow.h"
#include "InputCoreTypes.h"
#include "Layout/SlateRect.h"

#include "PlanBoard.h"

class FPlanMode;

class FPlanTest
{
public:
	explicit FPlanTest(FPlanMode& InMode);
	~FPlanTest();
	void Tick();

private:
	void Key(const FKey& Which, bool bDown);
	void Tap(const FKey& Which);
	void To(const FKey& Digit);
	void Write(const FString& Text);
	/** Gives the keys to the stage if they go nowhere, because another app was active. */
	void Focus();
	void Point(const Stage::Plan::Spot& At);
	/** Moves the pointer to a place on the desktop. */
	void Reach(const FVector2D& To);
	void Press(bool bDown);
	void Click();
	/** Moves the pointer sideways in small steps, by so many pixels, and writes down whether Slate gave us the mouse for it. It does not while another app is active. */
	void Drag(double Pixels);
	void Say(const FString& Line);
	/** While somebody uses the computer, only what the test itself does may count. */
	void Listen(bool bToTest);
	/** Where this is in the drawing. */
	Stage::Plan::Spot On(const Stage::Plan::Vec& P) const;
	/** Compares the drawing with the camera of the stage: how far the same places are apart in the window. */
	FString Match() const;
	/** The whole window, on the desktop. */
	FSlateRect Window() const;
	/** Which way the camera of the stage looks, and which way the drawing is seen, in degrees round the stage. */
	double StageFaces() const;
	double DrawingFaces() const;
	/** Compares a turn with what a drag by so many pixels should do. */
	FString Turned(double From, double To, double Pixels) const;

	struct FStep
	{
		FString Name;
		TFunction<void()> Do;
	};
	FPlanMode& Mode;
	TArray<FStep> Steps;
	FString Result;
	FVector2D Hand = FVector2D::ZeroVector;
	double Began = 0, High = 0, Faced = 0;
	int32 Next = 0, Frames = 0;
	FIntPoint Size = FIntPoint::ZeroValue; // of the window, and what kind of window, before the test changed it
	EWindowMode::Type Kind = EWindowMode::Windowed;
	bool bPictured = true;
	TSet<FKey> Down, Buttons;
	TSharedPtr<class FPlanGuard> Guard;
};
