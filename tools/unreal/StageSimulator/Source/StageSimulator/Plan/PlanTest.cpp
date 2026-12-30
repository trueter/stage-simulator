#include "PlanTest.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "Framework/Application/IInputProcessor.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"
#include "Input/Events.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "PlanMode.h"
#include "SPlanPage.h"
#include "../Sharp.h"
#include "../StageCamera.h"
#include "../StageData.h"
#include "../StageOverlay.h"
#include "../WindowSight.h"
#include "UnrealClient.h"
#include "UnrealEngine.h"
#include "Widgets/SViewport.h"

/** Gets the keys and the mouse before everything else. */
class FPlanGuard : public IInputProcessor
{
public:
	bool bOpen = false;
	virtual void Tick(const float Seconds, FSlateApplication& App, TSharedRef<ICursor> Cursor) override {}
	virtual bool HandleKeyDownEvent(FSlateApplication& App, const FKeyEvent& Event) override { return !bOpen; }
	virtual bool HandleKeyUpEvent(FSlateApplication& App, const FKeyEvent& Event) override { return !bOpen; }
	virtual bool HandleMouseMoveEvent(FSlateApplication& App, const FPointerEvent& Event) override { return !bOpen; }
	virtual bool HandleMouseButtonDownEvent(FSlateApplication& App, const FPointerEvent& Event) override { return !bOpen; }
	virtual bool HandleMouseButtonUpEvent(FSlateApplication& App, const FPointerEvent& Event) override { return !bOpen; }
	virtual bool HandleMouseButtonDoubleClickEvent(FSlateApplication& App, const FPointerEvent& Event) override { return !bOpen; }
	virtual bool HandleMouseWheelOrGestureEvent(FSlateApplication& App, const FPointerEvent& Wheel, const FPointerEvent* Gesture) override { return !bOpen; }
};

/** Slate also makes moves of its own, from the last place it knows to the real pointer, and they go past the guard. While the app is active, whoever has the mouse does not get them. Otherwise a drag does. */
static void LetSlateMove(bool bMay)
{
	if (IConsoleVariable* const Its = IConsoleManager::Get().FindConsoleVariable(TEXT("Slate.EnableSyntheticCursorMoves"))) Its->Set(bMay, ECVF_SetByCode);
}

FPlanTest::FPlanTest(FPlanMode& InMode) : Mode(InMode), Guard(MakeShared<FPlanGuard>())
{
	FSlateApplication::Get().RegisterInputPreProcessor(Guard);
	using namespace Stage::Plan;
	const auto Of = [this](const char* Code, Sheet Where) { return Mode.Board->Get().Find(Code)->At[size_t(Where)]; };
	const auto Newest = [this]
	{
		const std::vector<Measured>& Made = Mode.Board->Tool().Made();
		return Made.empty() ? FString(TEXT("nothing")) : FString::Printf(TEXT("%.3f m"), Distance(Made.back().A, Made.back().B));
	};
	Steps.Add({TEXT("stage"), [] {}});
	Steps.Add({TEXT("same"), [this] { To(EKeys::Two); }});
	Steps.Add({TEXT("up"), [this]
	{
		Say(Match());
		Point(On({2, 0, 2}));
		Key(EKeys::LeftShift, true);
		Click();
		Point(On({2, 2.5, 2}));
	}});
	Steps.Add({TEXT("upright"), [this, Newest]
	{
		Click();
		Key(EKeys::LeftShift, false);
		Say(FString::Printf(TEXT("Measured straight up: %s, should be 2.500 m"), *Newest()));
	}});
	Steps.Add({TEXT("plan"), [this] { Tap(EKeys::One); }});
	Steps.Add({TEXT("side"), [this] { Tap(EKeys::Three); }});
	Steps.Add({TEXT("3d"), [this]
	{
		Tap(EKeys::Four);
		const bool bStayed = Mode.Board->Standing().has_value();
		Tap(EKeys::Zero);
		Say(FString::Printf(TEXT("The 3D drawing %s, and the key 0 %s"), bStayed ? TEXT("still had the place on the stage") : TEXT("forgot the place on the stage"), Mode.Board->Standing() ? TEXT("does nothing") : TEXT("shows all of it")));
	}});
	Steps.Add({TEXT("front"), [this] { Tap(EKeys::Two); }});
	Steps.Add({TEXT("begun"), [this, Of] { const Span S = Of("S4", Sheet::Front); Point(On(S.A)); Click(); Point(On(S.B)); }});
	Steps.Add({TEXT("measured"), [this, Of, Newest]
	{
		const Span S = Of("S4", Sheet::Front);
		Click();
		Point({30, 200});
		Say(FString::Printf(TEXT("Measured by hand: %s, should be %.3f m"), *Newest(), Distance(S.A, S.B)));
	}});
	Steps.Add({TEXT("card"), [this]
	{
		Tap(EKeys::Four);
		Point(On({0, 0, 12})); // away from the last measurement, or the click would be for that
		Click();
		const bool bBegun = Mode.Board->Tool().HasBegun();
		if (bBegun) Tap(EKeys::Escape); // it would close plan mode if nothing had begun
		Say(FString::Printf(TEXT("Escape %s"), !bBegun ? TEXT("was not tried, because no measurement had begun") : Mode.Board->Tool().HasBegun() ? TEXT("did not drop what had begun") : TEXT("dropped what had begun")));
		Tap(EKeys::Two);
		for (const Label& L : Mode.Board->Over().Labels)
			if (L.Code == "M2") Point(L.At);
		Click();
		Say(FString::Printf(TEXT("Clicked on M2: %s"), Mode.Board->Picked() && Mode.Board->Picked()->Code == "M2" ? TEXT("its card is there") : TEXT("nothing happened")));
	}});
	Steps.Add({TEXT("typed"), [this]
	{
		High = Mode.Board->Seen().High;
		Hand = Mode.Page->FieldAt();
		Click();
		Write(TEXT("5,25"));
		Say(FString::Printf(TEXT("Typed 5,25: the correction is %.2f"), Mode.Board->Fixed("M2")));
	}});
	Steps.Add({TEXT("corrected"), [this]
	{
		Say(FString::Printf(TEXT("With the button to copy, the drawing is %s"), FMath::Abs(Mode.Board->Seen().High - High) < .01 ? TEXT("as high as before") : TEXT("not as high as before")));
		Tap(EKeys::Enter);
		Say(FString::Printf(TEXT("After Enter the card is %s"), Mode.Board->Picked() ? TEXT("still there") : TEXT("closed")));
		Tap(EKeys::One);
		Say(FString::Printf(TEXT("Then the key 1 %s"), Mode.Board->On() == Sheet::Plan ? TEXT("works") : TEXT("does nothing")));
	}});
	Steps.Add({TEXT("back"), [this]
	{
		To(EKeys::One);
		Mode.Overlay->ClosePanel(); // it lies where plan mode has its list, and some drags begin there
	}});
	Steps.Add({TEXT("dragged"), [this]
	{
		Say(FString::Printf(TEXT("Back on the stage: the world is %s, the keys go %s"), GEngine->GameViewport->bDisableWorldRendering ? TEXT("not drawn") : TEXT("drawn"), Mode.Overlay->HasKeyboardFocus() ? TEXT("there") : TEXT("nowhere")));
		// The button stays down from here until the drag has come back to the stage
		const FSlateRect All = Window();
		Reach(FVector2D(FMath::Lerp(All.Left, All.Right, .4f), FMath::Lerp(All.Top, All.Bottom, .5f)));
		Press(true);
		Drag(80);
		To(EKeys::Two);
	}});
	Steps.Add({TEXT("joined"), [this]
	{
		const double Before = DrawingFaces();
		Drag(120);
		Faced = DrawingFaces();
		Say(TEXT("Plan mode opened during a drag: in the drawing it ") + Turned(Before, Faced, 120));
		To(EKeys::One);
		Say(FString::Printf(TEXT("Closed again: the stage is seen %.2f degrees beside the drawing, should be 0"), FMath::FindDeltaAngleDegrees(Faced, StageFaces())));
	}});
	Steps.Add({TEXT("returned"), [this]
	{
		Faced = StageFaces();
		Drag(-200);
		Press(false);
	}});
	Steps.Add({TEXT("beside"), [this]
	{
		Say(TEXT("On the stage it ") + Turned(Faced, StageFaces(), -200));
		const FSlateRect All = Window(); // where plan mode has its list
		Reach(FVector2D(FMath::Lerp(All.Left, All.Right, .9f), FMath::Lerp(All.Top, All.Bottom, .5f)));
		Press(true);
		Drag(-40);
		To(EKeys::Two);
	}});
	Steps.Add({TEXT("released"), [this]
	{
		double Before = DrawingFaces();
		Drag(-60);
		Say(TEXT("A drag that comes in over the list ") + Turned(Before, DrawingFaces(), -60));
		Press(false);
		Before = DrawingFaces();
		Drag(60);
		Say(TEXT("After the button is up it ") + Turned(Before, DrawingFaces(), 0));
		To(EKeys::One);
	}});
	Steps.Add({TEXT("whole"), [this]
	{
		Faced = StageFaces();
		const FSlateRect All = Window();
		Reach(FVector2D((All.Left + All.Right) / 2, (All.Top + All.Bottom) / 2));
		Press(true);
		Drag(50);
		Press(false);
	}});
	// The same while another app is active, as for an agent. Slate only has to believe it, so this needs no other app
	Steps.Add({TEXT("inactive"), [this]
	{
		Say(TEXT("A drag from start to end on the stage ") + Turned(Faced, StageFaces(), 50));
		FSlateApplication::Get().ProcessApplicationActivationEvent(false);
		LetSlateMove(false); // the real pointer is elsewhere, and the button stays down until the next step
		Faced = StageFaces();
		const FSlateRect All = Window();
		Reach(FVector2D(FMath::Lerp(All.Left, All.Right, .9f), FMath::Lerp(All.Top, All.Bottom, .5f)));
		Press(true);
		Drag(-50);
	}});
	Steps.Add({TEXT("entered"), [this]
	{
		Say(TEXT("Not active, on the stage it ") + Turned(Faced, StageFaces(), -50));
		Focus();
		To(EKeys::Two);
	}});
	Steps.Add({TEXT("left"), [this]
	{
		const double Before = DrawingFaces();
		Drag(-60);
		Say(TEXT("Not active, over the list it ") + Turned(Before, DrawingFaces(), -60));
		To(EKeys::One);
	}});
	Steps.Add({TEXT("dropped"), [this]
	{
		Faced = StageFaces();
		Drag(100);
		Press(false);
	}});
	// In a window of another shape, which the first match does not see
	Steps.Add({TEXT("narrow"), [this]
	{
		Say(TEXT("Not active, back on the stage it ") + Turned(Faced, StageFaces(), 100));
		FSlateApplication::Get().ProcessApplicationActivationEvent(true);
		LetSlateMove(true);
		Size = FIntPoint(GSystemResolution.ResX, GSystemResolution.ResY);
		Kind = GSystemResolution.WindowMode;
		const FIntPoint Narrow = Stage::PixelsOf(FIntPoint(1000, 700));
		FSystemResolution::RequestResolutionChange(Narrow.X, Narrow.Y, EWindowMode::Windowed);
	}});
	Steps.Add({TEXT("fitting"), [this]
	{
		Focus();
		To(EKeys::Two);
	}});
	Steps.Add({TEXT("end"), [this]
	{
		Say(Match());
		To(EKeys::One);
		FSystemResolution::RequestResolutionChange(Size.X, Size.Y, Kind); // the app keeps the size of its window for the next time
	}});
	Say(TEXT("Started"));
	Began = FPlatformTime::Seconds();
}

FPlanTest::~FPlanTest()
{
	if (FSlateApplication::IsInitialized()) FSlateApplication::Get().UnregisterInputPreProcessor(Guard);
}

void FPlanTest::Listen(bool bToTest)
{
	Guard->bOpen = bToTest;
	if (Mode.Page) Mode.Page->Ignore(!bToTest);
}

/** Written at once, so that the file shows how far it came if the app ends early. */
void FPlanTest::Say(const FString& Line)
{
	Result += Line + TEXT("\n");
	FFileHelper::SaveStringToFile(Result, *(FPaths::ProjectSavedDir() / TEXT("Pictures/test.txt")));
}

Stage::Plan::Spot FPlanTest::On(const Stage::Plan::Vec& P) const { return Mode.Board->Seen().ToScreen(P); }

FString FPlanTest::Match() const
{
	using namespace Stage::Plan;
	const UGameViewportClient* View = GEngine->GameViewport;
	const APlayerController* Player = View && View->GetWorld() ? View->GetWorld()->GetFirstPlayerController() : nullptr;
	const TSharedPtr<SViewport> Window = View ? View->GetGameViewportWidget() : nullptr;
	const Look& Seen = Mode.Board->Seen();
	if (!Player || !Window || !Seen.bPerspective) return TEXT("The drawing is not seen from the stage's camera");
	FVector2D Pixels;
	View->GetViewportSize(Pixels);
	const FGeometry& Its = Window->GetTickSpaceGeometry();
	double Worst = 0;
	int32 Places = 0;
	for (const Reading& R : Mode.Board->Get().Readings)
		for (const Vec& P : {R.At[size_t(Sheet::Solid)].A, R.At[size_t(Sheet::Solid)].B})
		{
			FVector2D There;
			if (!R.At[size_t(Sheet::Solid)].bThere || !Seen.Shows(P) || !Player->ProjectWorldLocationToScreen(FVector(P.X, P.Z, P.Y) * 100, There)) continue;
			const FVector2D Stage = FVector2D(Its.LocalToAbsolute(FVector2D(Its.GetLocalSize()) * There / Pixels));
			Worst = FMath::Max(Worst, FVector2D::Distance(Stage, Mode.Page->ScreenOf(Seen.ToScreen(P))));
			Places++;
		}
	return FString::Printf(TEXT("The drawing lies on the picture of the stage: %d places, at most %.1f pixels apart, in a window of %.0f x %.0f"), Places, Worst, Pixels.X, Pixels.Y);
}

FSlateRect FPlanTest::Window() const { return GEngine->GameViewport->GetGameViewportWidget()->GetTickSpaceGeometry().GetLayoutBoundingRect(); }

static double Faces(const FStageView& View) { return (View.Look - View.At).Rotation().Yaw; }

double FPlanTest::StageFaces() const { return Mode.Camera.IsValid() ? Faces(Mode.Camera->Now()) : 0; }

double FPlanTest::DrawingFaces() const
{
	const std::optional<Stage::Plan::Stand> Place = Mode.Board->Standing();
	return Place ? Faces(FPlanMode::ViewOf(*Place)) : 0;
}

FString FPlanTest::Turned(double From, double To, double Pixels) const
{
	const FSlateRect All = Window();
	return FString::Printf(TEXT("turned by %.1f degrees, should be %.1f"), FMath::FindDeltaAngleDegrees(From, To), Pixels / (All.Bottom - All.Top) * 360);
}

static FModifierKeysState ModifiersOf(const TSet<FKey>& Down)
{
	return FModifierKeysState(Down.Contains(EKeys::LeftShift), false, Down.Contains(EKeys::LeftControl), false, Down.Contains(EKeys::LeftAlt), false, false, false, false);
}

void FPlanTest::Key(const FKey& Which, bool bIsDown)
{
	if (bIsDown) Down.Add(Which);
	else Down.Remove(Which);
	const FKeyEvent Event(Which, ModifiersOf(Down), 0, false, 0, 0);
	if (bIsDown) FSlateApplication::Get().ProcessKeyDownEvent(Event);
	else FSlateApplication::Get().ProcessKeyUpEvent(Event);
}

void FPlanTest::Tap(const FKey& Which)
{
	Key(Which, true);
	Key(Which, false);
}

/** To another mode. */
void FPlanTest::To(const FKey& Digit)
{
	Key(EKeys::LeftControl, true);
	Tap(Digit);
	Key(EKeys::LeftControl, false);
}

void FPlanTest::Focus()
{
	FSlateApplication& App = FSlateApplication::Get();
	if (!App.GetKeyboardFocusedWidget()) App.SetAllUserFocus(Mode.Overlay, EFocusCause::SetDirectly);
}

/** As from the system: after each key its letter, also if somebody took the key. A text field takes both. */
void FPlanTest::Write(const FString& Text)
{
	for (const TCHAR Letter : Text)
	{
		const FKey Its = Letter == TEXT(',') ? EKeys::Comma : Letter == TEXT('5') ? EKeys::Five : EKeys::Two;
		FSlateApplication::Get().ProcessKeyDownEvent(FKeyEvent(Its, FModifierKeysState(), 0, false, Letter, 0));
		FSlateApplication::Get().ProcessKeyCharEvent(FCharacterEvent(Letter, FModifierKeysState(), 0, false));
		FSlateApplication::Get().ProcessKeyUpEvent(FKeyEvent(Its, FModifierKeysState(), 0, false, Letter, 0));
	}
}

void FPlanTest::Point(const Stage::Plan::Spot& At) { Reach(Mode.Page->ScreenOf(At)); }

void FPlanTest::Reach(const FVector2D& To)
{
	const FVector2D Last = Hand;
	Hand = To;
	FSlateApplication::Get().ProcessMouseMoveEvent(FPointerEvent(FSlateApplication::CursorPointerIndex, Hand, Last, Buttons, EKeys::Invalid, 0, ModifiersOf(Down)));
}

void FPlanTest::Press(bool bDown)
{
	if (bDown) Buttons.Add(EKeys::LeftMouseButton);
	else Buttons.Reset();
	const FPointerEvent Event(FSlateApplication::CursorPointerIndex, Hand, Hand, Buttons, EKeys::LeftMouseButton, 0, ModifiersOf(Down));
	if (bDown) FSlateApplication::Get().ProcessMouseButtonDownEvent(nullptr, Event);
	else FSlateApplication::Get().ProcessMouseButtonUpEvent(Event);
}

void FPlanTest::Click()
{
	Press(true);
	Press(false);
}

void FPlanTest::Drag(double Pixels)
{
	FSlateApplication& App = FSlateApplication::Get();
	const FVector2D From = Hand;
	int32 Held = 0;
	for (int32 I = 1; I <= 10; I++)
	{
		Reach(From + FVector2D(Pixels * I / 10, 0));
		Held += App.HasAnyMouseCaptor();
	}
	Say(FString::Printf(TEXT("A drag by %.0f pixels: the mouse was ours after %d of 10 moves. The app is %s, its window %s"), Pixels, Held, App.IsActive() ? TEXT("active") : TEXT("not active"), Stage::IsWindowInSight() ? TEXT("can be seen") : TEXT("is covered")));
}

/** 8 seconds to settle, then a step every 2 seconds, and a picture before the next one. */
void FPlanTest::Tick()
{
	const double T = FPlatformTime::Seconds() - Began - 8 - Next * 2;
	Frames++;
	if (!bPictured && T > -.5)
	{
		bPictured = true;
		const FString& Name = Steps[Next - 1].Name;
		Say(FString::Printf(TEXT("%-10s %3.0f frames a second, the last drawing took %.1f ms"), *Name, Frames / 1.5, Mode.Page->LastPaint()));
		FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir() / FString::Printf(TEXT("Pictures/plan_%02d_%s.png"), Next, *Name), true, false);
	}
	if (T < 0) return;
	if (!Steps.IsValidIndex(Next))
	{
		Say(TEXT("Finished"));
		FPlatformMisc::RequestExit(false);
		return;
	}
	Listen(true);
	Steps[Next++].Do();
	Listen(false);
	Frames = 0;
	bPictured = false;
}
