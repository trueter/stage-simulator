#include "TentPanel.h"

#include "StageStyle.h"
#include "StageTent.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "TentPanel"

void STentPanel::Construct(const FArguments& Args, AStageTent* InTent)
{
	Tent = InTent;
	OnUse = Args._OnUse;
	Panel = StageStyle::Panel();
	const FSlateFontInfo Small = StageStyle::Font(11), Plain = StageStyle::Font(12);
	ChildSlot
	[
		SNew(SBorder).BorderImage(&Panel).Padding(FMargin(16, 10, 16, 12)).Visibility(EVisibility::SelfHitTestInvisible)
		[
			SNew(SBox).WidthOverride(300)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(Plain).Text(LOCTEXT("Title", "Video on the tent"))]
					+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(12, 4)
					[
						SNew(SSlider).Style(&StageStyle::Slider()).IsFocusable(false)
						.Value_Lambda([this] { return Tent.IsValid() ? float(Tent->Bright() / Tent->Most()) : 0.f; })
						.OnValueChanged_Lambda([this](float Value)
						{
							if (Tent.IsValid()) Tent->SetBright(Value * Tent->Most());
							OnUse.ExecuteIfBound();
						})
					]
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
					[
						SNew(SBox).WidthOverride(48).HAlign(HAlign_Right)
						[
							SNew(STextBlock).Font(Plain).Text_Lambda([this] { return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(Tent.IsValid() ? FMath::RoundToInt(Tent->Bright() * 100) : 0)); })
						]
					]
				]
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SBox).MinDesiredHeight(17) // it keeps its place, so that nothing moves when there is something to say
					[
						SNew(STextBlock).Font(Small).ColorAndOpacity(StageStyle::Wait).Text_Lambda([this] { return Tent.IsValid() ? Tent->Dark() : FText(); })
					]
				]
			]
		]
	];
}

#undef LOCTEXT_NAMESPACE
