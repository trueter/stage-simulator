#include "FlightPanel.h"

#include "StageStyle.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "FlightPanel"

static FText MinutesText(double Seconds)
{
	const int32 Whole = FMath::FloorToInt32(Seconds);
	return FText::FromString(FString::Printf(TEXT("%d:%02d"), Whole / 60, Whole % 60));
}

void SFlightPanel::Construct(const FArguments& Args, AStageFlight* InFlight)
{
	Flight = InFlight;
	Ui = Args._Ui;
	const auto Does = [this](TFunction<void(AStageFlight&)> Press) { return [this, Press = MoveTemp(Press)] { if (Flight.IsValid()) Press(*Flight); }; };
	const auto Is = [this](TFunction<bool(const Stage::FlightClock&)> Lit) { return [this, Lit = MoveTemp(Lit)] { return Flight.IsValid() && Lit(Flight->Clock()); }; };
	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
			[
				SNew(SSlider).Style(&StageStyle::Slider()).IsFocusable(false)
				.Value_Lambda([this] { return Flight.IsValid() && Flight->Long() > 0 ? float(Flight->Clock().Now() / Flight->Long()) : 0.f; })
				.OnValueChanged_Lambda([this](float Value)
				{
					if (Flight.IsValid()) Flight->Seek(Value * Flight->Long());
					if (Ui.OnUse) Ui.OnUse();
				})
			]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(10, 0, 0, 0)
			[
				SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([this] { return Flight.IsValid() ? FText::Format(LOCTEXT("At", "{0} of {1}"), MinutesText(Flight->Clock().Now()), MinutesText(Flight->Long())) : FText(); })
			]
		]
		+ SVerticalBox::Slot().AutoHeight()
		[
			Ui.Row({
				Ui.Act(LOCTEXT("Previous", "Back"), Does([](AStageFlight& F) { F.Previous(); })),
				Ui.Act(LOCTEXT("Next", "Next"), Does([](AStageFlight& F) { F.Next(); })),
				Ui.Act(LOCTEXT("Hold", "Stand still"), Does([](AStageFlight& F) { F.Pause(!F.Clock().IsPaused()); }), nullptr, Is([](const Stage::FlightClock& C) { return C.IsPaused(); })),
				Ui.Act(LOCTEXT("Follow", "Fly along"), Does([](AStageFlight& F) { F.Follow(!F.Clock().IsFollowing()); }), nullptr, Is([](const Stage::FlightClock& C) { return C.IsFollowing(); }))})
		]
	];
}

#undef LOCTEXT_NAMESPACE
