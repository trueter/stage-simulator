#include "LightsPanel.h"

#include "LaserPanel.h"
#include "LivePanel.h"
#include "LooksPanel.h"
#include "StageDrums.h"
#include "StageLaser.h"
#include "StageShow.h"
#include "StageStyle.h"
#include "StageTent.h"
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
		if ((InShow && InShow->HasLive()) || (Runner(I) != Runner::Live && Runner(I) != Runner::Autopilot)) Who.Add({FText::FromString(Stage::RunnerNames[I]), [this, I] { if (Show.IsValid()) Show->Run(Runner(I)); }, [this, I] { return Runs(I); }, nullptr, FText()});
	const auto PlaysLive = [this] { return Runs(int32(Runner::Live)) || Runs(int32(Runner::Autopilot)); };

	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Who", "Who runs the lights"))]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)[SAssignNew(WhoRow, SBox)[Ui.Group(Who)]]
		+ SVerticalBox::Slot().AutoHeight()[DrumRow(Args)]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When(PlaysLive, SAssignNew(Live, SLivePanel, InShow).Ui(Ui).Laser(Args._Laser))]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When([this] { return Runs(int32(Runner::Demo)); }, Demo(Args))]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When([this] { return Runs(int32(Runner::MadMapper)); }, MadMapper(Args))]
		+ SVerticalBox::Slot().AutoHeight()
		[
			FStageUi::When([this] { return !Runs(int32(Runner::MadMapper)); }, SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Together", "All together"))]
				+ SVerticalBox::Slot().AutoHeight()[SNew(SLooksPanel, InShow).Ui(Ui).Piece(SLooksPanel::EPiece::Bright)])
		]
	];
}

/** The drums of a stage that has some. They answer whatever program runs. */
TSharedRef<SWidget> SLightsPanel::DrumRow(const FArguments& Args)
{
	Drums = Args._Drums;
	if (!Drums.IsValid() || Drums->Num() == 0) return SNullWidget::NullWidget;
	TArray<FStageUi::FChoice> Each;
	for (int32 I = 0; I < Drums->Num(); I++) Each.Add({FText::AsNumber(I + 1), [this, I] { if (Drums.IsValid()) Drums->Hit(I); }, [] { return false; }, nullptr, FText()});
	return FStageUi::When([this] { return Runs(int32(Runner::Demo)); }, SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Drums", "Drums"))]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Group(Each)]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[FStageUi::Words(FText::Format(LOCTEXT("DrumWords", "Every beat sends light through the trees. The keys 1 to {0} play them too, or a click on a drum."), Drums->Num()))]);
}

TSharedRef<SWidget> SLightsPanel::Demo(const FArguments& Args)
{
	const bool bLaser = Args._Laser && Args._Laser->IsThere(), bTent = Args._Tent && Args._Tent->IsThere();
	const TSharedRef<SVerticalBox> OfHome = SNew(SVerticalBox); // what a stage under Fun does not have
	if (bTent) OfHome->AddSlot().AutoHeight()[SNew(STentPanel, Args._Tent).Ui(Ui)];
	if (bLaser)
	{
		OfHome->AddSlot().AutoHeight()[FStageUi::Heading(LOCTEXT("Laser", "Laser"))];
		OfHome->AddSlot().AutoHeight()[SAssignNew(Laser, SLaserPanel, Args._Laser).Ui(Ui)];
	}
	const bool bPatterns = Show.IsValid() && (Show->Look().Has(ELightPlace::Spirals) || Show->Look().Has(ELightPlace::Poles) || Show->Look().Has(ELightPlace::Logo));
	const FText Has = bLaser ? LOCTEXT("FineHas", "Speed, laser, patterns") : bPatterns ? LOCTEXT("FineAway", "Speed, patterns") : LOCTEXT("FineSpeed", "Speed");
	const TSharedRef<SWidget> Fine = SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[SNew(SLooksPanel, Show.Get()).Ui(Ui).Piece(SLooksPanel::EPiece::Speed)]
		+ SVerticalBox::Slot().AutoHeight()[OfHome]
		+ SVerticalBox::Slot().AutoHeight()[SNew(SLooksPanel, Show.Get()).Ui(Ui).Piece(SLooksPanel::EPiece::Patterns)];
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Programs", "Programs"))]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Words(TAttribute<FText>::CreateLambda([this] { return Show.IsValid() ? Show->LookNote() : FText(); }), FSlateColor(StageStyle::Wait))]
		+ SVerticalBox::Slot().AutoHeight()[Args._Programs ? Args._Programs.ToSharedRef() : SNullWidget::NullWidget]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 0)[Ui.Fold(LOCTEXT("Fine", "Fine-tune"), [Has] { return Has; }, Fine, bFine)];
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

bool SLightsPanel::IsHolding() const { return Live && Live->IsHolding(); }

void SLightsPanel::LetGo()
{
	if (Live) Live->LetGo();
}

TSharedPtr<SWidget> SLightsPanel::OpenLaser()
{
	if (Runs(int32(Runner::Live))) return Live->LaserPart();
	if (!Runs(int32(Runner::Demo))) return nullptr;
	if (Laser) *bFine = true;
	return Laser;
}

#undef LOCTEXT_NAMESPACE
