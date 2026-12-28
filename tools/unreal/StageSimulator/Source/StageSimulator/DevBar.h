// Developer mode: a switch at the bottom of the help, and with Control and D. It adds a low bar with tools for whoever works on the app, and takes nothing away. Off at first, and it stays as somebody left it.
// Agents do not need it: each of its tools has a question in StageControl.cpp.
#pragma once

#include "CoreMinimal.h"
#include "HAL/PlatformTime.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class SDevBar : public SCompoundWidget
{
public:
	/** Something that is on or off. */
	struct FSwitch
	{
		FText Name;
		TFunction<bool()> Is;
		TFunction<void(bool)> Turn;
	};
	/** Something that happens at once. */
	struct FAct
	{
		FText Name;
		TFunction<void()> Do;
	};
	DECLARE_DELEGATE_RetVal_ThreeParams(TSharedRef<SWidget>, FMakeButton, const TAttribute<FText>&, TFunction<void()>, TFunction<bool()>);
	DECLARE_DELEGATE_RetVal_OneParam(TSharedRef<SWidget>, FMakeCheck, const FSwitch&);

	SLATE_BEGIN_ARGS(SDevBar) {}
		SLATE_EVENT(FMakeButton, Button)
		SLATE_EVENT(FMakeCheck, Check)
		SLATE_ARGUMENT(TArray<FSwitch>, Switches)
		SLATE_ARGUMENT(TArray<FAct>, Acts)
		/** A line about what a tool does just now. Empty: none. */
		SLATE_ATTRIBUTE(FText, Says)
		/** Forgets all that the app remembers. It asks first. */
		SLATE_EVENT(FSimpleDelegate, OnForget)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args);

	/** Whether developer mode is on. */
	static bool IsOn();
	static void Turn(bool bIt);
	/** Version, system, computer and window, for a report. */
	static FString ThisBuild();

private:
	FSlateBrush Panel;
	TAttribute<FText> Says;
	double AsksUntil = 0; // "Like the first time" waits for a second press until then. Seconds
	double CopiedUntil = 0;
};

/** What a key says while developer mode is off, for a few seconds. */
class FDevHint
{
public:
	/** Whether developer mode is on. If not, the hint shows. */
	bool Allows();
	bool IsShown() const { return FPlatformTime::Seconds() < Until; }

private:
	double Until = 0;
};
