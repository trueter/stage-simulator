#include "LightsPanel.h"

#include "FlightPanel.h"
#include "LaserPanel.h"
#include "LivePanel.h"
#include "LooksPanel.h"
#include "StageShow.h"
#include "StageStyle.h"
#include "TentPanel.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SNullWidget.h"

#define LOCTEXT_NAMESPACE "LightsPanel"

using Stage::Runner;

void SLightsPanel::Construct(const FArguments& Args, AStageShow* InShow)
{
	Show = InShow;
	Ui = Args._Ui;
	TArray<FStageUi::FChoice> Who;
	for (int32 I = 0; I < Stage::Runners; I++)
		Who.Add({FText::FromString(Stage::RunnerNames[I]), [this, I] { if (Show.IsValid()) Show->Run(Runner(I)); }, [this, I] { return Runs(I); }, nullptr, FText()});
	const auto PlaysLive = [this] { return Runs(int32(Runner::Live)) || Runs(int32(Runner::Autopilot)); };

	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Who", "Who runs the lights"))]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)[SAssignNew(WhoRow, SBox)[Ui.Group(Who)]]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When(PlaysLive, SAssignNew(Live, SLivePanel, InShow).Ui(Ui))]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When([this] { return Runs(int32(Runner::Demo)); }, Demo(Args))]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When([this] { return Runs(int32(Runner::MadMapper)); }, MadMapper(Args))]
		+ SVerticalBox::Slot().AutoHeight()
		[
			FStageUi::When([this] { return !Runs(int32(Runner::MadMapper)); }, SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Together", "All together"))]
				+ SVerticalBox::Slot().AutoHeight()[SNew(SLooksPanel, InShow).Ui(Ui)]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[FStageUi::Words(LOCTEXT("Limit", "No part of the stage flashes more often than this. Flashes that come faster can cause seizures. The laser, the fires and light data from outside are not limited."))])
		]
	];
}

TSharedRef<SWidget> SLightsPanel::Demo(const FArguments& Args)
{
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Flight", "Demo flight"))]
		+ SVerticalBox::Slot().AutoHeight()[SNew(SFlightPanel, Args._Flight, Args._Worms).Ui(Ui)]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Programs", "Programs"))]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Words(TAttribute<FText>::CreateLambda([this] { return Show.IsValid() ? Show->LookNote() : FText(); }), FSlateColor(StageStyle::Wait))]
		+ SVerticalBox::Slot().AutoHeight()[Args._Programs ? Args._Programs.ToSharedRef() : SNullWidget::NullWidget]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 0)[SNew(SLooksPanel, Show.Get()).Ui(Ui).Piece(SLooksPanel::EPiece::Speed)]
		+ SVerticalBox::Slot().AutoHeight()[SNew(STentPanel, Args._Tent).Ui(Ui)]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Laser", "Laser"))]
		+ SVerticalBox::Slot().AutoHeight()[SAssignNew(Laser, SLaserPanel, Args._Laser).Ui(Ui)]
		+ SVerticalBox::Slot().AutoHeight()[SNew(SLooksPanel, Show.Get()).Ui(Ui).Piece(SLooksPanel::EPiece::Patterns)];
}

TSharedRef<SWidget> SLightsPanel::MadMapper(const FArguments& Args)
{
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()
		[
			FStageUi::Words(TAttribute<FText>::CreateLambda([this] { return Show.IsValid() ? Show->DataWords() : FText(); }),
				TAttribute<FSlateColor>::CreateLambda([this] { return FSlateColor(Show.IsValid() && Show->Incoming().IsSending() ? StageStyle::Good : StageStyle::Soft); }))
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 8)[FStageUi::Words(LOCTEXT("Decides", "Light data from MadMapper or a lighting desk decides everything here, so there are no levels, colours or programs. The laser and the tent video are not part of it and stay off meanwhile."))]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Switch(LOCTEXT("Takes", "Take over when data arrives"), [this] { return Show.IsValid() && Show->Runs().MayTake(); }, [this](bool bIt) { if (Show.IsValid()) Show->LetTake(bIt); }, TEXT("get"))]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[Ui.Act(LOCTEXT("Look", "Look at the data"), [Go = Args._OnData] { Go.ExecuteIfBound(); }, TEXT("dmx"))];
}

bool SLightsPanel::Runs(int32 Who) const { return Show.IsValid() && int32(Show->Runs().Now()) == Who; }

bool SLightsPanel::IsTyping() const { return Live && Live->IsTyping(); }

#undef LOCTEXT_NAMESPACE
