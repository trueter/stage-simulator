#include "TentPanel.h"

#include "StageStyle.h"
#include "StageTent.h"
#include "Widgets/SBoxPanel.h"

#define LOCTEXT_NAMESPACE "TentPanel"

void STentPanel::Construct(const FArguments& Args, AStageTent* InTent)
{
	Tent = InTent;
	Ui = Args._Ui;
	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()
		[
			Ui.Slide(LOCTEXT("Title", "Tent video"), [this] { return Tent.IsValid() ? float(Tent->Bright() / Tent->Most()) : 0.f; }, [this](float Value) { if (Tent.IsValid()) Tent->SetBright(Value * Tent->Most()); },
				[this] { return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(Tent.IsValid() ? FMath::RoundToInt(Tent->Bright() * 100) : 0)); })
		]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Words(TAttribute<FText>::CreateLambda([this] { return Tent.IsValid() ? Tent->Dark() : FText(); }), FSlateColor(StageStyle::Wait))]
	];
}

#undef LOCTEXT_NAMESPACE
