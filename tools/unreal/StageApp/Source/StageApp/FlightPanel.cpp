#include "FlightPanel.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "StageWorms.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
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
	OnUse = Args._OnUse;
	Panel = FSlateRoundedBoxBrush(FLinearColor(.01f, .01f, .015f, .72f), 10.f);
	const auto Font = [](int32 Size, const char* Weight = "Regular") { return FCoreStyle::GetDefaultFontStyle(Weight, Size); };
	const auto Button = [this, &Args](const FText& Words, TFunction<void(AStageFlight&)> Press, TFunction<bool(const Stage::FlightClock&)> Lit)
	{
		return Args._Button(Words, [this, Press = MoveTemp(Press)]
		{
			if (Flight.IsValid()) Press(*Flight);
			OnUse.ExecuteIfBound();
		}, [this, Lit = MoveTemp(Lit)] { return Lit && Flight.IsValid() && Lit(Flight->Clock()); });
	};
	const auto IsOn = [this] { return Flight.IsValid() && Flight->Clock().IsOn(); };

	ChildSlot
	[
		SNew(SBorder).BorderImage(&Panel).Padding(FMargin(16, 12, 16, 14)).Visibility(EVisibility::SelfHitTestInvisible)
		[
			SNew(SBox).WidthOverride(400)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(Font(22, "Bold")).Text(LOCTEXT("Title", "Demo flight"))]
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(14, 0, 0, 0)
					[
						Button(LOCTEXT("Play", "Play"), [](AStageFlight& F) { F.Clock().IsOn() ? F.Stop() : F.Play(); }, [](const Stage::FlightClock& C) { return C.IsOn(); })
					]
					+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).HAlign(HAlign_Right)
					[
						SNew(STextBlock).Font(Font(13)).Text_Lambda([this] { return Flight.IsValid() ? FText::Format(LOCTEXT("At", "{0} of {1}"), MinutesText(Flight->Clock().Now()), MinutesText(Flight->Long())) : FText(); })
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 10, 0, 0)
				[
					SNew(SSlider).IsFocusable(false)
					.Value_Lambda([this] { return Flight.IsValid() && Flight->Long() > 0 ? float(Flight->Clock().Now() / Flight->Long()) : 0.f; })
					.OnValueChanged_Lambda([this](float Value)
					{
						if (Flight.IsValid()) Flight->Seek(Value * Flight->Long());
						OnUse.ExecuteIfBound();
					})
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 10)
				[
					SNew(STextBlock).Font(Font(12)).Text_Lambda([this] // what this part shows. Never empty, so that nothing moves
					{
						return Flight.IsValid() && Flight->Parts() ? FText::Format(LOCTEXT("Part", "{0} of {1}: {2}"), Flight->Part() + 1, Flight->Parts(), Flight->Shows(Flight->Part())) : LOCTEXT("Missing", "The flight could not be loaded");
					})
				]
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth()[Button(LOCTEXT("Previous", "Back"), [](AStageFlight& F) { F.Previous(); }, nullptr)]
					+ SHorizontalBox::Slot().AutoWidth().Padding(6, 0)[Button(LOCTEXT("Next", "Next"), [](AStageFlight& F) { F.Next(); }, nullptr)]
					+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 6, 0)
					[
						SNew(SBox).IsEnabled_Lambda(IsOn)[Button(LOCTEXT("Hold", "Stand still"), [](AStageFlight& F) { F.Pause(!F.Clock().IsPaused()); }, [](const Stage::FlightClock& C) { return C.IsPaused(); })]
					]
					+ SHorizontalBox::Slot().AutoWidth()
					[
						SNew(SBox).IsEnabled_Lambda(IsOn)[Button(LOCTEXT("Follow", "Fly along"), [](AStageFlight& F) { F.Follow(!F.Clock().IsFollowing()); }, [](const Stage::FlightClock& C) { return C.IsFollowing(); })]
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 0)
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
					[
						Args._Button(LOCTEXT("Dune", "Play Dune"), [this]
						{
							if (Worms.IsValid()) Worms->IsOn() ? Worms->Stop() : Worms->Play();
							OnUse.ExecuteIfBound();
						}, [this] { return Worms.IsValid() && Worms->IsOn(); })
					]
					+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(12, 0, 0, 0)[SNew(STextBlock).Font(Font(12)).Text(LOCTEXT("DuneWhat", "Sandworms on the plain"))]
				]
			]
		]
	];
}

#undef LOCTEXT_NAMESPACE
