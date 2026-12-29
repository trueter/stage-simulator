// Plan mode over the stage, which is the modes Planning and Wiring: opens and closes it, and keeps what was measured and corrected for the next time.
#pragma once

#include "CoreMinimal.h"
#include "UObject/WeakObjectPtr.h"

#include "../Modes.h"
#include "PlanBoard.h"

class AStageCamera;
class AStageShow;
class FPlanTest;
class SPlanPage;
class SStageOverlay;
struct FStageView;

class FPlanMode
{
public:
	FPlanMode(const TSharedRef<SStageOverlay>& InOverlay, AStageShow* InShow, AStageCamera* InCamera);
	~FPlanMode();

	bool IsOpen() const { return bOpen; }
	/** Open, or about to open with the next frame. */
	bool IsWanted() const { return bWanted; }
	/** Only the drawing, without everything round it. Whoever opens plan mode sees it all at first. */
	bool IsBare() const;
	void SetBare(bool bIt);
	void Toggle() { SetOpen(!bOpen); }
	/** From the next frame on, because whatever was pressed wants its focus back first. It opens in 3D, with everything at the place where the stage shows it now.
	 *  On the way back the stage shows it from where a hand has turned the drawing to meanwhile. A drag goes on in both directions. */
	void SetOpen(bool bIt);
	/** Opens Planning or Wiring, or goes from one to the other, with everything round it. */
	void GoTo(Stage::Mode To);
	/** Which of the two is open, or would be. */
	Stage::Mode Which() const { return Board->IsWiring() ? Stage::Mode::Wiring : Stage::Mode::Planning; }
	/** The place on the stage that the 3D drawing is seen from. */
	static FStageView ViewOf(const Stage::Plan::Stand& Place);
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
	TWeakObjectPtr<AStageCamera> Camera;
	TSharedPtr<SPlanPage> Page;
	TSharedPtr<FPlanTest> Test;
	FString File; // where the measurements are kept
	int32 Kept = 0;
	bool bHelp = true, bOpen = false, bWanted = false;
};
