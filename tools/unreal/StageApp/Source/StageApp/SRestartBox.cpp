#include "SRestartBox.h"

#include "StageStyle.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "RestartBox"

void SRestartBox::Construct(const FArguments& Args)
{
	Panel = StageStyle::Asks();
	Look = StageStyle::Button();
	const auto Line = [this](int32 Size, bool bBold, const FLinearColor& Colour, FText SRestartBox::*Which)
	{
		return SNew(STextBlock).Font(StageStyle::Font(Size, bBold)).WrapTextAt(460).ColorAndOpacity(Colour).Text_Lambda([this, Which] { return this->*Which; });
	};
	const auto Button = [this](const FText& Words, const FSimpleDelegate& Press)
	{
		return SNew(SButton).ButtonStyle(&Look).ContentPadding(FMargin(16, 8)).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.OnClicked_Lambda([Press] { Press.ExecuteIfBound(); return FReply::Handled(); })
			[
				SNew(STextBlock).Font(StageStyle::Font(13, true)).ColorAndOpacity(StageStyle::Ink).Text(Words)
			];
	};
	ChildSlot.HAlign(HAlign_Center).VAlign(VAlign_Center)
	[
		SNew(SBorder).BorderImage(&Panel).Padding(FMargin(22, 16))
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[Line(15, true, StageStyle::Wait, &SRestartBox::Head)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[Line(13, false, StageStyle::Ink, &SRestartBox::Why)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[Line(12, false, StageStyle::Soft, &SRestartBox::Next)]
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
