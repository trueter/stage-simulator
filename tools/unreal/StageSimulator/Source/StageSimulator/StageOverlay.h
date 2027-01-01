// Everything between the hand and the stage: it takes mouse, trackpad and keys, and shows the buttons and what the light data does.
// The pointer always stays visible and is never captured by the picture, unlike in the Unreal editor.
#pragma once

#include "CoreMinimal.h"
#include "DevBar.h"
#include "FrameLog.h"
#include "Modes.h"
#include "SecretKeys.h"
#include "StageShow.h"
#include "StageUi.h"
#include "Styling/SlateTypes.h"
#include "UObject/StrongObjectPtr.h"
#include "Widgets/SCompoundWidget.h"

class AStageCamera;
class AStageFire;
class AStageLyrics;
class FStageUpdate;
class FStageUsage;
class AStageFlight;
class AStageOpening;
class AStageWorms;
class AStageLaser;
class AStageCrowd;
class AStageDrums;
class AStageAnimals;
class AStageTent;
class AStageSky;
struct FStageData;
struct FStageView;

class SStageOverlay : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SStageOverlay) : _Laser(nullptr), _Tent(nullptr), _Crowd(nullptr), _Animals(nullptr), _Flight(nullptr), _Worms(nullptr), _Fire(nullptr), _Lyrics(nullptr), _Opening(nullptr), _Drums(nullptr) {}
		SLATE_ARGUMENT(AStageLaser*, Laser) // Slate takes no more than five without a name
		SLATE_ARGUMENT(AStageTent*, Tent)
		SLATE_ARGUMENT(AStageCrowd*, Crowd)
		SLATE_ARGUMENT(AStageAnimals*, Animals)
		SLATE_ARGUMENT(AStageFlight*, Flight)
		SLATE_ARGUMENT(AStageWorms*, Worms)
		SLATE_ARGUMENT(AStageFire*, Fire)
		SLATE_ARGUMENT(AStageLyrics*, Lyrics)
		SLATE_ARGUMENT(AStageOpening*, Opening)
		SLATE_ARGUMENT(AStageDrums*, Drums)
		SLATE_ARGUMENT(TSharedPtr<FStageUpdate>, Update)
		SLATE_ARGUMENT(TSharedPtr<FStageUsage>, Usage)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, const FStageData& InData, AStageCamera* InCamera, AStageShow* InShow, AStageSky* InSky, const FString& InProblem);

	/** The world stands still, and only the last picture of it is there. */
	bool IsPaused() const { return bPaused; }

	/** Live light data arrives or somebody plays live, so nothing may come up by itself. */
	bool IsShowRunning() const;

	void TogglePause();
	/** Ends a pause. */
	void GoOn() { if (bPaused) TogglePause(); }

	/** Stage or DMX. While plan mode is open, this one is not to be seen and says Stage. */
	Stage::Mode ModeNow() const { return Mode; }
	void SetMode(Stage::Mode To);
	/** Only DMX shows the check of a light. It comes back with DMX. */
	void PauseCheck();
	/** Which tab of the stage is chosen, and whether its panel is open. */
	Stage::Tab TabNow() const { return Tab; }
	bool HasPanel() const { return bPanel; }
	void ShowTab(Stage::Tab To);
	/** The list of all views, above their numbers. */
	bool HasViews() const { return bViews; }
	void ShowViews(bool bIt) { if (bIt != bViews) Open(bViews); }
	/** The keys, and what is set once: the flash limit and developer mode. */
	bool HasHelp() const { return bHelp; }
	void ShowHelp(bool bIt);
	/** The view of the light data that arrives, which only DMX has. */
	bool HasIncoming() const { return bIncoming; }
	void ShowIncoming(bool bIt) { bIncoming = bIt; }
	/** Only the picture. */
	void ClosePanel()
	{
		FStageUi::CloseList();
		bPanel = false;
	}
	/** Nothing but the picture: no buttons, no panels, no words. Whatever opens a panel or the help ends it. */
	bool IsBare() const { return bBare; }
	void SetBare(bool bIt);
	/** What the demo flight shows now, or empty. */
	FText FlightWords() const;

	// ---- For StageControl ----
	/** How far a bar at the bottom left pushes up what is above it. */
	float Lifts() const;
	/** Flies to a view, or is there at once. Ends a pause: whoever wants to see something else wants to see it. */
	void LookFrom(const FStageView& View, bool bAtOnce = false);
	/** A number from the list of the show, or -1 for the planned colours. */
	void PlayDemo(int32 Demo);
	/** Goes on after a pause, because whoever changes the time wants to see it. */
	void ChangeTime(double Hours = 0);
	/** Nothing is to be in front of the stage: a pause ends, and the help closes. */
	void ClearView();
	void ToggleLog();
	const FFrameLog& DropLogNow() const { return DropLog; }
	/** The figures of Control and R, also while they are hidden. */
	const FText& SpeedNow() const { return Speed; }
	const FString& ViewNow() const { return ViewName; }
	/** Chooses a light by its number in the light list, or none with -1. */
	void ChooseLight(int32 Number);
	/** The favourites come first in their list, as on the page. */
	enum class EShelf { Views, Demos };
	bool IsStarred(EShelf Shelf, const FString& Name) const { return Stars[int32(Shelf)].Contains(Name); }
	/** Makes one a favourite, or takes that away. Stays when the app opens again. */
	void Star(EShelf Shelf, const FString& Name, bool bIt);
	/** Turns the camera towards the light that is chosen. */
	void LookAtLight();
	/** The question about usage numbers is there. */
	bool AsksUsage() const;
	/** The demo flight is on. */
	bool IsFlying() const { return Flies(); }
	/** The app begins with the opening, and the guide waits until that is over. */
	void WaitForOpening();
	/** At the start of the app: the guide comes once, after the opening if that plays. */
	void Greet();
	void ShowGuide(int32 Step = 0);
	class SStageGuide& Guiding() const { return *Guide; }
	/** After how many seconds since the start the stage was there. Less than 0: it is not yet. */
	double ThereAfter() const { return There; }
	/** Lets agents in, or out again. */
	TFunction<void()> OnControl;
	/** Whether they are in. */
	TFunction<bool()> HasAgents;
	/** How much room the box about them takes at the bottom left. */
	TFunction<float()> AgentsHigh;
	/** Where the box about agents begins, up from the lower edge of the window, or 0 while it is not there. */
	float AgentsTop() const;
	/** Turns developer mode on or off, see DevBar.h. */
	void BeDeveloper(bool bIt);
	/** As if the app had never been opened on this computer: forgets all it remembers and arrives from the plain. The sizes of plan mode stay. */
	void StartOver();
	/** Shows the buttons, which go when nobody touches anything for a while. */
	void Awake() { Idle = 0; }

	/** Opens the measured drawing. */
	TFunction<void()> OnPlan;
	/** Says for good that something is missing. */
	void Report(const FString& What) { if (Problem.IsEmpty()) Problem = What; }
	/** The stage is there again. If the hand holds this button down already, the drag goes on here with the next move. */
	void Return(const FKey& Button)
	{
		DropLog.Skip();
		Expected = Button;
	}
	/** Gives away the button that moves the camera just now, if one is down. */
	FKey LetGo();

	virtual ~SStageOverlay();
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
	TSharedRef<SWidget> Side(const FArguments& Args, const FStageData& InData, AStageShow* InShow, AStageSky* InSky);
	TSharedRef<SWidget> Signs();
	TSharedRef<SWidget> Strip();
	TSharedRef<SWidget> StateLine();
	TSharedRef<SWidget> Gauges();
	/** One of a list, with a frame while it is the one that is on. */
	TSharedRef<SWidget> Line(const FText& Name, TFunction<void()> Press, TFunction<bool()> Lit);
	static void Shelve(class SVerticalBox& Into, const TArray<TSharedRef<SWidget>>& All, int32 Columns);
	/** The debug view shows: only on the stage, and only for the autopilot. */
	bool IsDebugging() const;
	bool HasLiveKeys() const;
	/** The demo flight is on. */
	bool Flies() const;
	/** Something that can be hidden. */
	struct FHideable
	{
		FString Name;
		TFunction<bool()> Is;       // whether it shows
		TFunction<void(bool)> Show;
		TFunction<bool()> Gone = nullptr; // whether the theme does without it, so there is nothing to tick
	};
	/** A box to tick for all of these together, with its name beside it. */
	TSharedRef<SWidget> Check(const FText& Words, const TArray<FHideable>& Its, bool bHead = false);
	/** A group with its parts below it. */
	TSharedRef<SWidget> CheckGroup(const FString& Name, const TArray<FHideable>& Its);
	/** A low bar with all groups side by side. */
	TSharedRef<SWidget> Parts();
	TSharedRef<SWidget> Gauge(int32 Figure, const FText& Name);
	/** Opens one of the bars at the bottom and closes the others, or closes it if it is open. */
	void Open(bool& bBar);
	/** With a star beside it, which shows while the mouse is there. */
	TSharedRef<SWidget> Starred(EShelf Shelf, const FString& Name, const TSharedRef<SWidget>& Its);
	/** The names come a moment after the start. */
	void ListDemos();
	/** Favourites first. Not while somebody is choosing them, or the buttons would jump away under the hand. */
	void FillViews();
	void FillDemos();
	void StepDemo(int32 By);
	void Freeze(int32 Width, int32 Height, const TArray<FColor>& Picture);
	TSharedRef<SWidget> Help();
	/** The bar of the tools for developers. */
	TSharedRef<SWidget> Developer();
	void PlayOpening(bool bArrive);
	/** Says that there is a newer version, with a way to get it. */
	TSharedRef<SWidget> News();
	/** Asks once whether the app may send usage numbers. */
	TSharedRef<SWidget> UsageQuestion();
	/** The light that is chosen, while its panel is closed, and what is dark because of it. */
	TSharedRef<SWidget> Tag();
	/** The light that shows at a place of the window, or -1. */
	int32 LightAt(const FGeometry& Geometry, const FVector2D& Screen) const;
	/** The drum at a place of the window, or -1. Not every stage has some. */
	int32 DrumAt(const FGeometry& Geometry, const FVector2D& Screen) const;
	/** Whether a panel or a button is there. Between its buttons a panel lets the hand through to the stage, for drags, but a click there means the panel. */
	bool IsOnPanel(const FVector2D& Screen) const;
	void Go(int32 Number);
	/** Some views belong to an hour of the night. */
	void TakeHour(const FStageView& View, bool bAtOnce);
	void Steer();
	/** While the stage opens: nothing lies on the picture, and what comes from the hand only ends it. */
	void WatchOpening();
	/** Takes the picture away that has filled the window since the start, once the stage has been drawn behind it. */
	void Uncover(float Seconds);
	bool SkipOpening();
	bool PlayWithShift(const FKey& Key, bool bRepeat);
	void Measure(double Now);
	void Log();

	const FStageData* Data = nullptr;
	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageFlight> Flight;
	TWeakObjectPtr<AStageWorms> Worms;
	TWeakObjectPtr<AStageFire> Fire;
	TWeakObjectPtr<AStageLyrics> Lyrics;
	TWeakObjectPtr<AStageOpening> Opening;
	TWeakObjectPtr<AStageDrums> Drums;
	EVisibility CornerWas, BarWas; // before the buttons faded
	double SkippedAt = -1, There = -1, Waited = 0; // seconds
	float Cover = 0; // how much of the start picture shows
	int32 Drawn = 0; // frames, up to the first few
	bool bOpens = false, bGuideAfter = false;
	TSharedPtr<class SStageGuide> Guide;
	TSharedPtr<SWidget> HelpBox;
	TSharedPtr<SWidget> ModesRow, HelpSign, ViewsRow; // where the guide points
	TSharedPtr<FStageUpdate> Update;
	TSharedPtr<FStageUsage> Usage;
	FString Problem;
	AStageShow::FState StateNow;
	FStageUi Ui, Frame; // Frame: for what only changes the window, so that a pause goes on
	Stage::Mode Mode = Stage::Mode::Stage;
	Stage::Tab Tab = Stage::Tab::Lights;
	FButtonStyle Look, Plain; // of a name in a list, and of one with a box to tick
	FSlateBrush Panel, Asks, Dot;
	TSharedPtr<SWidget> Note, Notes, Corner, Bar, Low, Above, Beside, NewsBox, UsageBox; // Above: over the numbers of the views. Beside: over the button at the bottom right
	TSharedPtr<class SVerticalBox> DemoList, ViewList;
	TSharedPtr<class SScrollBox> Content;
	TArray<FString> Stars[2]; // in the order of EShelf
	TSharedPtr<class SLightsPanel> Lights;
	TSharedPtr<class SFixturesPanel> Fixtures;
	TSharedPtr<class STimePanel> Scene;
	TStrongObjectPtr<class UTexture2D> Still; // the last picture before a pause, in grey
	FSlateBrush StillBrush;
	FDelegateHandle Captured;
	TSet<FKey> Held;
	Stage::SecretKeys Secret; // for Play and Grove under Fun
	FKey Dragging, Expected; // the button that moves the camera, and the one that will, because the hand came from plan mode with it down
	FVector2D Touched = FVector2D::ZeroVector; // on the screen, where the button went down
	bool bTaps = false; // it has hardly moved since
	FFrameLog DropLog;
	FDevHint DevHint;
	FString ViewName;
	uint32 PicksAtStart = 0; // of light demos: if it is still the same, nobody has picked one yet
	double LogShown = 0; // seconds that the place of a finished log still shows
	double Idle = 0, Asked = 1;
	bool bGone = false; // the buttons have faded, or are hidden
	bool bRests = false; // the mouse has rested for so long that the pointer is gone too
	bool bBare = false;
	int32 AskPointer = 0; // frames for which Slate is asked to look again which pointer it has to show
	float Clear = 1; // how much of the buttons shows
	FText Speed, Figures[3], Drawing; // one line for the log; frames a second, CPU and GPU; what draws the light
	double MeasuredAt = 0, Processor = 0; // seconds, and seconds of processor time until then
	uint64 FramesUntil = 0;
	bool bDebugged = false; // the debug view was open in the last frame
	bool bHelp = true, bSpeed = false, bPaused = false, bPanel = true, bIncoming = true, bParts = false, bDev = false, bViews = false, bSort = false, bSortDemos = false;
};

/** Between a window and the whole screen. */
void ToggleFullScreen();
