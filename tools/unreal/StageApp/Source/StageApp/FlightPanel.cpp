#include "FlightPanel.h"

#include "StageStyle.h"
#include "StageWorms.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "FlightPanel"

static FText MinutesText(double Seconds)
{
	const int32 Whole = FMath::FloorToInt32(Seconds);
	return FText::FromString(FString::Printf(TEXT("%d:%02d"), Whole / 60, Whole % 60));
}

void SFlightPanel::Construct(const FArguments& Args, AStageFlight* InFlight, AStageWorms* InWorms)
{
	Flight = InFlight;
	Worms = InWorms;
	Ui = Args._Ui;
	const auto Does = [this](TFunction<void(AStageFlight&)> Press) { return [this, Press = MoveTemp(Press)] { if (Flight.IsValid()) Press(*Flight); }; };
	const auto Is = [this](TFunction<bool(const Stage::FlightClock&)> Lit) { return [this, Lit = MoveTemp(Lit)] { return Flight.IsValid() && Lit(Flight->Clock()); }; };
	const auto IsOn = Is([](const Stage::FlightClock& C) { return C.IsOn(); });
	const TSharedRef<SWidget> Hold = Ui.Act(LOCTEXT("Hold", "Stand still"), Does([](AStageFlight& F) { F.Pause(!F.Clock().IsPaused()); }), nullptr, Is([](const Stage::FlightClock& C) { return C.IsPaused(); }));
	const TSharedRef<SWidget> Along = Ui.Act(LOCTEXT("Follow", "Fly along"), Does([](AStageFlight& F) { F.Follow(!F.Clock().IsFollowing()); }), nullptr, Is([](const Stage::FlightClock& C) { return C.IsFollowing(); }));
	Hold->SetEnabled(TAttribute<bool>::CreateLambda(IsOn));
	Along->SetEnabled(TAttribute<bool>::CreateLambda(IsOn));

	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth()[Ui.Act(LOCTEXT("Play", "Play the flight"), Does([](AStageFlight& F) { F.Clock().IsOn() ? F.Stop() : F.Play(); }), TEXT("play"), IsOn)]
			+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).HAlign(HAlign_Right)
			[
				SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([this] { return Flight.IsValid() ? FText::Format(LOCTEXT("At", "{0} of {1}"), MinutesText(Flight->Clock().Now()), MinutesText(Flight->Long())) : FText(); })
			]
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 0)
		[
			SNew(SSlider).Style(&StageStyle::Slider()).IsFocusable(false)
			.Value_Lambda([this] { return Flight.IsValid() && Flight->Long() > 0 ? float(Flight->Clock().Now() / Flight->Long()) : 0.f; })
			.OnValueChanged_Lambda([this](float Value)
			{
				if (Flight.IsValid()) Flight->Seek(Value * Flight->Long());
				if (Ui.OnUse) Ui.OnUse();
			})
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 8)
		[
			FStageUi::Words(TAttribute<FText>::CreateLambda([this] // what this part shows. Never empty, so that nothing moves
			{
				return Flight.IsValid() && Flight->Parts() ? FText::Format(LOCTEXT("Part", "{0} of {1}: {2}"), Flight->Part() + 1, Flight->Parts(), Flight->Shows(Flight->Part())) : LOCTEXT("Missing", "The flight could not be loaded");
			}))
		]
		+ SVerticalBox::Slot().AutoHeight()
		[
			Ui.Row({Ui.Act(LOCTEXT("Previous", "Back"), Does([](AStageFlight& F) { F.Previous(); })), Ui.Act(LOCTEXT("Next", "Next"), Does([](AStageFlight& F) { F.Next(); })), Hold, Along})
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 0)
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth()[Ui.Act(LOCTEXT("Dune", "Play Dune"), [this] { if (Worms.IsValid()) Worms->IsOn() ? Worms->Stop() : Worms->Play(); }, TEXT("play"), [this] { return Worms.IsValid() && Worms->IsOn(); })]
			+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(12, 0, 0, 0)[FStageUi::Words(LOCTEXT("DuneWhat", "Sandworms on the plain"))]
		]
	];
}

#undef LOCTEXT_NAMESPACE
