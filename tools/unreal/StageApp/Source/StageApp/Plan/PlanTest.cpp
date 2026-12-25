#include "PlanTest.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "Framework/Application/IInputProcessor.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/PlayerController.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"
#include "Input/Events.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "PlanMode.h"
#include "SPlanPage.h"
#include "../StageOverlay.h"
#include "UnrealClient.h"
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
	Steps.Add({TEXT("same"), [this] { Tap(EKeys::G); }});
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
	Steps.Add({TEXT("back"), [this] { Tap(EKeys::G); }});
	Steps.Add({TEXT("end"), [this]
	{
		Say(FString::Printf(TEXT("Back on the stage: the world is %s, the keys go %s"), GEngine->GameViewport->bDisableWorldRendering ? TEXT("not drawn") : TEXT("drawn"), Mode.Overlay->HasKeyboardFocus() ? TEXT("there") : TEXT("nowhere")));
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
	return FString::Printf(TEXT("The drawing lies on the picture of the stage: %d places, at most %.1f pixels apart"), Places, Worst);
}

static FModifierKeysState ModifiersOf(const TSet<FKey>& Down)
{
	return FModifierKeysState(Down.Contains(EKeys::LeftShift), false, false, false, Down.Contains(EKeys::LeftAlt), false, false, false, false);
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

void FPlanTest::Point(const Stage::Plan::Spot& At)
{
	const FVector2D Last = Hand;
	Hand = Mode.Page->ScreenOf(At);
	FSlateApplication::Get().ProcessMouseMoveEvent(FPointerEvent(FSlateApplication::CursorPointerIndex, Hand, Last, Buttons, EKeys::Invalid, 0, ModifiersOf(Down)));
}

void FPlanTest::Click()
{
	Buttons.Add(EKeys::LeftMouseButton);
	FSlateApplication::Get().ProcessMouseButtonDownEvent(nullptr, FPointerEvent(FSlateApplication::CursorPointerIndex, Hand, Hand, Buttons, EKeys::LeftMouseButton, 0, ModifiersOf(Down)));
	Buttons.Reset();
	FSlateApplication::Get().ProcessMouseButtonUpEvent(FPointerEvent(FSlateApplication::CursorPointerIndex, Hand, Hand, Buttons, EKeys::LeftMouseButton, 0, ModifiersOf(Down)));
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
