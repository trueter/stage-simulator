#include "SControlBox.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "ControlBox"

void SControlBox::Construct(const FArguments& Args)
{
	Stop = Args._OnStop;
	Panel = FSlateRoundedBoxBrush(FLinearColor(.01f, .01f, .015f, .85f), 10.f, FLinearColor(1, .73f, .01f, .8f), 1.f);
	Look.SetNormal(FSlateRoundedBoxBrush(FLinearColor(.12f, .12f, .14f, .9f), 8.f))
		.SetHovered(FSlateRoundedBoxBrush(FLinearColor(.25f, .25f, .28f, .95f), 8.f))
		.SetPressed(FSlateRoundedBoxBrush(FLinearColor(.5f, .1f, .3f, .9f), 8.f))
		.SetNormalPadding(FMargin(0)).SetPressedPadding(FMargin(0));
	ChildSlot
	[
		SNew(SOverlay).Visibility(EVisibility::SelfHitTestInvisible)
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(96, 20, 20, 84)[Box(false)] // above the views and next to the compass
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(20, 20, 20, 48)[Box(true)] // above the line that explains the drawing
	];
}

TSharedRef<SWidget> SControlBox::Box(bool bForPlan)
{
	const auto Font = [](int32 Size, const char* Weight) { return FCoreStyle::GetDefaultFontStyle(Weight, Size); };
	const auto Line = [this, Font](int32 Size, const char* Weight, const FLinearColor& Colour, FText FWords::*Which)
	{
		return SNew(STextBlock).Font(Font(Size, Weight)).WrapTextAt(420).ColorAndOpacity(Colour).Text_Lambda([this, Which] { return Words.*Which; })
			.Visibility_Lambda([this, Which] { return (Words.*Which).IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; });
	};
	return SNew(SBorder).BorderImage(&Panel).Padding(FMargin(14, 10)).Visibility_Lambda([this, bForPlan] { return bInPlan == bForPlan ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
	[
		SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[Line(13, "Bold", FLinearColor(1, .73f, .01f), &FWords::Head)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 3, 0, 0)[Line(12, "Regular", FLinearColor(.75f, .75f, .78f), &FWords::Goal)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 3, 0, 0)[Line(12, "Regular", FLinearColor::White, &FWords::Aim)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 3, 0, 0)[Line(11, "Regular", FLinearColor(.75f, .75f, .78f), &FWords::Doing)]
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(16, 0, 0, 0)
		[
			SNew(SButton).ButtonStyle(&Look).ContentPadding(FMargin(12, 6)).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.Visibility_Lambda([this] { return Words.bCanStop ? EVisibility::Visible : EVisibility::Collapsed; })
			.OnClicked_Lambda([this] { Stop.ExecuteIfBound(); return FReply::Handled(); })
			[
				SNew(STextBlock).Font(Font(12, "Bold")).ColorAndOpacity(FLinearColor::White).Text(LOCTEXT("Stop", "Stop"))
			]
		]
	];
}

#undef LOCTEXT_NAMESPACE
