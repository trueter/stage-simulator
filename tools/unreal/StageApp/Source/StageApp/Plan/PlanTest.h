// For app.sh plan: uses plan mode by itself as a hand would, through the same events, takes pictures, and writes down what came of it.
#pragma once

#include "CoreMinimal.h"
#include "InputCoreTypes.h"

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
	void Write(const FString& Text);
	void Point(const Stage::Plan::Spot& At);
	void Click();
	void Say(const FString& Line);
	/** While somebody uses the computer, only what the test itself does may count. */
	void Listen(bool bToTest);
	/** Where this is in the drawing. */
	Stage::Plan::Spot On(const Stage::Plan::Vec& P) const;
	/** Compares the drawing with the camera of the stage: how far the same places are apart in the window. */
	FString Match() const;

	struct FStep
	{
		FString Name;
		TFunction<void()> Do;
	};
	FPlanMode& Mode;
	TArray<FStep> Steps;
	FString Result;
	FVector2D Hand = FVector2D::ZeroVector;
	double Began = 0, High = 0;
	int32 Next = 0, Frames = 0;
	bool bPictured = true;
	TSet<FKey> Down, Buttons;
	TSharedPtr<class FPlanGuard> Guard;
};
