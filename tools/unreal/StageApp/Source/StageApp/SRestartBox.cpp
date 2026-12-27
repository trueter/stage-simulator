#include "SRestartBox.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "RestartBox"

void SRestartBox::Construct(const FArguments& Args)
{
	Panel = FSlateRoundedBoxBrush(FLinearColor(.01f, .01f, .015f, .985f), 12.f, FLinearColor(1, .73f, .01f, .9f), 1.5f);
	Look.SetNormal(FSlateRoundedBoxBrush(FLinearColor(.12f, .12f, .14f, .9f), 8.f))
		.SetHovered(FSlateRoundedBoxBrush(FLinearColor(.25f, .25f, .28f, .95f), 8.f))
		.SetPressed(FSlateRoundedBoxBrush(FLinearColor(.5f, .1f, .3f, .9f), 8.f))
		.SetNormalPadding(FMargin(0)).SetPressedPadding(FMargin(0));
	const auto Font = [](int32 Size, const char* Weight) { return FCoreStyle::GetDefaultFontStyle(Weight, Size); };
	const auto Line = [this, Font](int32 Size, const char* Weight, const FLinearColor& Colour, FText SRestartBox::*Which)
	{
		return SNew(STextBlock).Font(Font(Size, Weight)).WrapTextAt(460).ColorAndOpacity(Colour).Text_Lambda([this, Which] { return this->*Which; });
	};
	const auto Button = [this, Font](const FText& Words, const FSimpleDelegate& Press)
	{
		return SNew(SButton).ButtonStyle(&Look).ContentPadding(FMargin(16, 8)).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.OnClicked_Lambda([Press] { Press.ExecuteIfBound(); return FReply::Handled(); })
			[
				SNew(STextBlock).Font(Font(13, "Bold")).ColorAndOpacity(FLinearColor::White).Text(Words)
			];
	};
	ChildSlot.HAlign(HAlign_Center).VAlign(VAlign_Center)
	[
		SNew(SBorder).BorderImage(&Panel).Padding(FMargin(22, 16))
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[Line(15, "Bold", FLinearColor(1, .73f, .01f), &SRestartBox::Head)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[Line(13, "Regular", FLinearColor::White, &SRestartBox::Why)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[Line(12, "Regular", FLinearColor(.75f, .75f, .78f), &SRestartBox::Next)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 14, 0, 0)
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 10, 0)[Button(LOCTEXT("Go", "Restart now"), Args._OnGo)]
				+ SHorizontalBox::Slot().AutoWidth()[Button(LOCTEXT("Later", "Later"), Args._OnLater)]
			]
		]
	];
}

#undef LOCTEXT_NAMESPACE
