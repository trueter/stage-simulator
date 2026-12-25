#include "PlanTest.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"
#include "Input/Events.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "PlanMode.h"
#include "SPlanPage.h"
#include "../StageOverlay.h"
#include "UnrealClient.h"

FPlanTest::FPlanTest(FPlanMode& InMode) : Mode(InMode)
{
	using namespace Stage::Plan;
	const auto Of = [this](const char* Code, Sheet Where) { return Mode.Board->Get().Find(Code)->At[size_t(Where)]; };
	const auto Newest = [this]
	{
		const std::vector<Measured>& Made = Mode.Board->Tool().Made();
		return Made.empty() ? FString(TEXT("nothing")) : FString::Printf(TEXT("%.3f m"), Distance(Made.back().A, Made.back().B));
	};
	Steps.Add({TEXT("stage"), [] {}});
	Steps.Add({TEXT("plan"), [this] { Tap(EKeys::G); }});
	Steps.Add({TEXT("side"), [this] { Tap(EKeys::Three); }});
	Steps.Add({TEXT("3d"), [this] { Tap(EKeys::Four); }});
	Steps.Add({TEXT("front"), [this] { Tap(EKeys::Two); }});
	Steps.Add({TEXT("begun"), [this, Of] { const Span S = Of("S4", Sheet::Front); Point(On(S.A)); Click(); Point(On(S.B)); }});
	Steps.Add({TEXT("measured"), [this, Of, Newest]
	{
		const Span S = Of("S4", Sheet::Front);
		Click();
		Point({30, 200});
		Say(FString::Printf(TEXT("Measured by hand: %s, should be %.3f m"), *Newest(), Distance(S.A, S.B)));
	}});
	Steps.Add({TEXT("up"), [this]
	{
		Tap(EKeys::Four);
		Key(EKeys::LeftShift, true);
		Point(On({3, 0, 6}));
		Click();
		Point(On({3, 2.5, 6}));
	}});
	Steps.Add({TEXT("card"), [this]
	{
		Tap(EKeys::Escape);
		Key(EKeys::LeftShift, false);
		Tap(EKeys::Two);
		for (const Label& L : Mode.Board->Over().Labels)
			if (L.Code == "M2") Point(L.At);
		Click();
		Say(FString::Printf(TEXT("Clicked on M2: %s"), Mode.Board->Picked() && Mode.Board->Picked()->Code == "M2" ? TEXT("its card is there") : TEXT("nothing happened")));
	}});
	Steps.Add({TEXT("typed"), [this]
	{
		Hand = Mode.Page->FieldAt();
		Click();
		Write(TEXT("5,25"));
		Say(FString::Printf(TEXT("Typed 5,25: the correction is %.2f"), Mode.Board->Fixed("M2")));
	}});
	Steps.Add({TEXT("corrected"), [this]
	{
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

/** Written at once, so that the file shows how far it came if the app ends early. */
void FPlanTest::Say(const FString& Line)
{
	Result += Line + TEXT("\n");
	FFileHelper::SaveStringToFile(Result, *(FPaths::ProjectSavedDir() / TEXT("Pictures/test.txt")));
}

Stage::Plan::Spot FPlanTest::On(const Stage::Plan::Vec& P) const { return Mode.Board->Seen().ToScreen(P); }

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

/** As from the system: a letter follows only if nobody took its key. */
void FPlanTest::Write(const FString& Text)
{
	for (const TCHAR Letter : Text)
	{
		const FKey Its = Letter == TEXT(',') ? EKeys::Comma : Letter == TEXT('5') ? EKeys::Five : EKeys::Two;
		if (!FSlateApplication::Get().ProcessKeyDownEvent(FKeyEvent(Its, FModifierKeysState(), 0, false, Letter, 0)))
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
	Steps[Next++].Do();
	Frames = 0;
	bPictured = false;
}
