// Plan mode over the stage: opens and closes it, and keeps what was measured and corrected for the next time.
#pragma once

#include "CoreMinimal.h"
#include "UObject/WeakObjectPtr.h"

#include "PlanBoard.h"

class AStageShow;
class FPlanTest;
class SPlanPage;
class SStageOverlay;

class FPlanMode
{
public:
	FPlanMode(const TSharedRef<SStageOverlay>& InOverlay, AStageShow* InShow);
	~FPlanMode();

	bool IsOpen() const { return bOpen; }
	/** From the next frame on, because whatever was pressed wants its focus back first. */
	void Toggle() { SetOpen(!bOpen); }
	void SetOpen(bool bIt) { bWanted = bIt; }
	/** The drawing, or nothing if it could not be loaded. */
	Stage::Plan::Board* Drawing() const { return Page ? &Board.Get() : nullptr; }
	void Tick();
	/** The keys go to the open drawing. */
	void TakeFocus();

private:
	friend class FPlanTest;
	void Open();
	void Close();

	TSharedRef<Stage::Plan::Board> Board;
	TSharedRef<SStageOverlay> Overlay;
	TWeakObjectPtr<AStageShow> Show;
	TSharedPtr<SPlanPage> Page;
	TSharedPtr<FPlanTest> Test;
	FString File; // where the measurements are kept
	int32 Kept = 0;
	bool bHelp = true, bOpen = false, bWanted = false;
};
