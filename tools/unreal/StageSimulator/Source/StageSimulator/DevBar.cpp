#include "DevBar.h"

#include "HAL/PlatformApplicationMisc.h"
#include "HAL/PlatformMisc.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "LastPicked.h"
#include "RHI.h"
#include "RHIGlobals.h"
#include "StageData.h"
#include "StageStyle.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "DevBar"

static constexpr double AsksFor = 6, SaysFor = 5; // seconds
static constexpr float RowWide = 860; // of the switches and of what they say. The panel on the right begins about 930 from the left in a window of 1280, and must stay free

static bool& Developer()
{
	static bool bIt = !FLastPicked::Read(FLastPicked::Developer).IsEmpty();
	return bIt;
}

bool SDevBar::IsOn() { return Developer(); }

void SDevBar::Turn(bool bIt)
{
	Developer() = bIt;
	FLastPicked::Keep(FLastPicked::Developer, bIt ? TEXT("yes") : FString());
}

bool FDevHint::Allows()
{
	Until = SDevBar::IsOn() ? 0 : FPlatformTime::Seconds() + SaysFor;
	return SDevBar::IsOn();
}

FString SDevBar::ThisBuild()
{
	FString System, Edition;
	FPlatformMisc::GetOSVersions(System, Edition);
	FVector2D Window = FVector2D::ZeroVector;
	if (GEngine && GEngine->GameViewport) GEngine->GameViewport->GetViewportSize(Window);
	const FString Chip = FPlatformMisc::GetCPUBrand().TrimStartAndEnd(), Makers = Chip == GRHIAdapterName ? Chip : Chip + TEXT(", ") + GRHIAdapterName; // on a Mac both are one
	return FString::Printf(TEXT("Stage Simulator %s, %s %s, %s, window %.0f x %.0f"), *FStageData::Version(), *System, *Edition, *Makers, Window.X, Window.Y);
}

void SDevBar::Construct(const FArguments& Args)
{
	Panel = StageStyle::Panel();
	Says = Args._Says;
	const TSharedRef<SWrapBox> Checks = SNew(SWrapBox).PreferredSize(RowWide).InnerSlotPadding(FVector2D(10, 8));
	const TSharedRef<SHorizontalBox> Buttons = SNew(SHorizontalBox);
	for (const FSwitch& One : Args._Switches) Checks->AddSlot()[Args._Check.Execute(One)];
	const auto Add = [&](const TAttribute<FText>& Words, TFunction<void()> Do) { Buttons->AddSlot().AutoWidth().Padding(0, 0, 8, 0)[Args._Button.Execute(Words, MoveTemp(Do), nullptr)]; };
	for (const FAct& One : Args._Acts) Add(One.Name, One.Do);
	Add(TAttribute<FText>::CreateLambda([this] { return FPlatformTime::Seconds() < AsksUntil ? LOCTEXT("Really", "Forget everything? Press again") : LOCTEXT("First", "Like the first time"); }), [this, Forget = Args._OnForget]
	{
		const bool bAgain = FPlatformTime::Seconds() < AsksUntil;
		AsksUntil = bAgain ? 0 : FPlatformTime::Seconds() + AsksFor;
		if (bAgain) Forget.ExecuteIfBound();
	});
	Add(TAttribute<FText>::CreateLambda([this] { return FPlatformTime::Seconds() < CopiedUntil ? LOCTEXT("Copied", "Copied") : LOCTEXT("Copy", "Copy this build"); }), [this]
	{
		FPlatformApplicationMisc::ClipboardCopy(*ThisBuild());
		CopiedUntil = FPlatformTime::Seconds() + 2;
	});
	ChildSlot
	[
		SNew(SBorder).BorderImage(&Panel).Padding(FMargin(8, 8))
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().Padding(7, 0, 0, 8)[SNew(STextBlock).Font(StageStyle::Font(12)).WrapTextAt(RowWide).Text_Lambda([this] { return Says.Get(); }).Visibility_Lambda([this] { return Says.Get().IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })] // at the top: the bar grows upwards, so the switches stay under the mouse
			+ SVerticalBox::Slot().AutoHeight()[Checks]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 0)[Buttons]
			+ SVerticalBox::Slot().AutoHeight().Padding(7, 8, 0, 0)[SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([] { return FText::FromString(ThisBuild()); })]
		]
	];
}

#undef LOCTEXT_NAMESPACE
