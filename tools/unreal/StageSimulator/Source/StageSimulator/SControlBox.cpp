#include "SControlBox.h"

#include "StageStyle.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "ControlBox"

void SControlBox::Construct(const FArguments& Args)
{
	Stop = Args._OnStop;
	Panel = StageStyle::Asks();
	Look = StageStyle::Button();
	OnStage = Box(false);
	ChildSlot
	[
		SNew(SOverlay).Visibility(EVisibility::SelfHitTestInvisible)
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(TAttribute<FMargin>::CreateLambda([Lift = Args._Lift] { return FMargin(96, 20, 20, 84 + Lift.Get()); }))[OnStage.ToSharedRef()] // above the buttons and next to the compass
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(20, 20, 20, 48)[Box(true)] // above the line that explains the drawing
	];
}

TSharedRef<SWidget> SControlBox::Box(bool bForPlan)
{
	const auto Line = [this](int32 Size, bool bBold, const FLinearColor& Colour, FText FWords::*Which)
	{
		return SNew(STextBlock).Font(StageStyle::Font(Size, bBold)).WrapTextAt(420).ColorAndOpacity(Colour).Text_Lambda([this, Which] { return Words.*Which; })
			.Visibility_Lambda([this, Which] { return (Words.*Which).IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; });
	};
	return SNew(SBorder).BorderImage(&Panel).Padding(FMargin(14, 10)).Visibility_Lambda([this, bForPlan] { return bInPlan == bForPlan && (bForPlan || !bQuiet) ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
	[
		SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[Line(13, true, StageStyle::Wait, &FWords::Head)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 3, 0, 0)[Line(12, false, StageStyle::Soft, &FWords::Goal)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 3, 0, 0)[Line(12, false, StageStyle::Ink, &FWords::Aim)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 3, 0, 0)[Line(11, false, StageStyle::Soft, &FWords::Doing)]
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(16, 0, 0, 0)
		[
			SNew(SButton).ButtonStyle(&Look).ContentPadding(FMargin(12, 6)).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.Visibility_Lambda([this] { return Words.bCanStop ? EVisibility::Visible : EVisibility::Collapsed; })
			.OnClicked_Lambda([this] { Stop.ExecuteIfBound(); return FReply::Handled(); })
			[
				SNew(STextBlock).Font(StageStyle::Font(12, true)).ColorAndOpacity(StageStyle::Ink).Text(LOCTEXT("Stop", "Stop"))
			]
		]
	];
}

#undef LOCTEXT_NAMESPACE
