#include "LivePanel.h"

#include "Brushes/SlateNoResource.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/PlatformTime.h"
#include "LaserPanel.h"
#include "StageShow.h"
#include "StageStyle.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Notifications/SProgressBar.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "LivePanel"

void SLivePanel::Construct(const FArguments& Args, AStageShow* InShow)
{
	Show = InShow;
	Ui = Args._Ui;
	Dot = FSlateRoundedBoxBrush(FLinearColor::White, 5.f);
	Meter.SetBackgroundImage(FSlateRoundedBoxBrush(StageStyle::Deep, 3.f)).SetFillImage(FSlateRoundedBoxBrush(FLinearColor::White, 3.f)).SetMarqueeImage(FSlateNoResource());
	Field = StageStyle::Field();
	if (!InShow || InShow->Look().Live().Levels.IsEmpty()) return; // the window says why, or this stage has no live show

	const FLivePlan& Plan = InShow->Look().Live();
	const auto ByHand = [this] { return !IsAutopilot(); };

	TArray<FStageUi::FChoice> Levels, Moods, Moments;
	for (int32 L = 0; L < Plan.Levels.Num(); L++) Levels.Add({Plan.Levels[L].Name, [this, L] { Give(Stage::Press::Level, L); }, [this, L] { return Shines(L, -1); }, nullptr, Plan.Levels[L].About});
	for (int32 I = 0; I < Plan.Moods.Num(); I++) Moods.Add({Plan.Moods[I].Name, [this, I] { Give(Stage::Press::Mood, I); }, [this, I] { return Now().On > 0 && Now().Safe <= 0 && int32(Now().Mood) == I; }, nullptr, TAttribute<FText>::CreateLambda([this, I] { return Show.IsValid() ? Show->Look().Themes()[Show->Look().Theme()].Moods[I] : FText(); })});
	for (int32 I = 0; I < Plan.Moments.Num(); I++) Moments.Add({Plan.Moments[I].Name, [this, I] { Give(Stage::Press::Moment, I); }, [this, I] { return Shines(-1, I); }, nullptr, Plan.Moments[I].About});
	const TSharedRef<SWidget> Hands = Ui.Row({
		Ui.Hold(LOCTEXT("Blackout", "Blackout"), [this](bool bIt) { Hold(bIt); }, TEXT("dark"), [this] { return Now().On > 0 && Now().Dark > 0; }, LOCTEXT("BlackoutTip", "Dark while you hold it. The show goes on underneath")),
		Ui.Act(LOCTEXT("Safe", "Safe light"), [this] { Give(Stage::Press::Safe, Now().Safe > 0 ? 0 : 1); }, TEXT("safe"), [this] { return Now().On > 0 && Now().Safe > 0; }, LOCTEXT("SafeTip", "Steady light to walk and work by, and nothing else (Shift 0)"))});

	static const TMap<FString, const TCHAR*> Pictures = {{TEXT("Pulse"), TEXT("pulse")}, {TEXT("Star"), TEXT("star")}, {TEXT("Sign"), TEXT("sign")}, {TEXT("Flowers"), TEXT("flower")}}; // as on the page
	TArray<TSharedRef<SWidget>> Accents[2]; // in Live beside the blackout, in Autopilot with build and drop
	for (int32 I = 0; I < 2 * Plan.Accents.Num(); I++)
	{
		const int32 Number = I % Plan.Accents.Num();
		const TCHAR* const* const Its = Pictures.Find(Plan.Accents[Number].Name.ToString());
		Accents[I / Plan.Accents.Num()].Add(Ui.Act(Plan.Accents[Number].Name, [this, Number] { Give(Stage::Press::Accent, Number); }, Its ? *Its : TEXT("star"), nullptr, Plan.Accents[Number].About));
	}
	const TSharedRef<SWidget> Moves = Ui.Row({
		Ui.Act(TAttribute<FText>::CreateLambda([this]
		{
			const Stage::LiveNow N = Now();
			return N.Building <= 0 ? LOCTEXT("Build", "Build") : N.Build >= 1 ? LOCTEXT("Waits", "Waits for the drop") : FText::Format(LOCTEXT("Gathers", "Build: {0}%"), FText::AsNumber(FMath::RoundToInt(N.Build * 100)));
		}), [this] { Give(Stage::Press::Build, Now().Building > 0 ? 0 : 1); }, TEXT("build"), [this] { return Now().Building > 0; }, LOCTEXT("BuildTip", "The light gathers and waits for the drop. Press again to call it off (U)")),
		Ui.Act(LOCTEXT("Drop", "Drop"), [this] { Give(Stage::Press::Drop); }, TEXT("drop"), nullptr, LOCTEXT("DropTip", "Lets go: all lights at once (I)"))});

	const TSharedRef<SHorizontalBox> Shown = SNew(SHorizontalBox); // the three colours of the stage now
	for (int32 I = 0; I < 3; I++)
		Shown->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(4, 7, 0, 0)
		[
			SNew(SBox).WidthOverride(12).HeightOverride(12)
			[
				SNew(SImage).Image(&Dot).Visibility_Lambda([this] { return Now().On > 0 ? EVisibility::HitTestInvisible : EVisibility::Hidden; }).ColorAndOpacity_Lambda([this, I]
				{
					const Stage::LiveNow Its = Now();
					return FSlateColor(FLinearColor::FromSRGBColor(FLinearColor(Its.Colours[I][0], Its.Colours[I][1], Its.Colours[I][2]).ToFColor(false)));
				})
			]
		];

	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When([this] { return IsAutopilot(); }, Hearing())]
		+ SVerticalBox::Slot().AutoHeight()
		[
			FStageUi::When(ByHand, SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Hands", "Blackout, accents, safe light"))]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)[Hands]
				+ SVerticalBox::Slot().AutoHeight()[Ui.Row(Accents[0])]
				+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Level", "Level"))]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 4)[Ui.Group(Levels)]
				+ SVerticalBox::Slot().AutoHeight()
				[
					Ui.Drop(LOCTEXT("Look", "Look"), [this]
					{
						const int32 Level = int32(Now().Level);
						return Show.IsValid() && Show->Look().Live().Levels.IsValidIndex(Level) ? Show->Look().Live().Levels[Level].Looks : TArray<FText>();
					}, [this] { return Shines(-1, -1) ? int32(Now().Look) : INDEX_NONE; }, [this](int32 I) { Give(Stage::Press::Look, I); })
				])
		]
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1)[FStageUi::Heading(LOCTEXT("Colours", "Colours"))]
			+ SHorizontalBox::Slot().AutoWidth()[Shown]
		]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Group(Moods)]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When(ByHand, Beat())]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When(ByHand, FStageUi::Heading(LOCTEXT("ByHand", "Build and drop")))]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::When([this] { return IsAutopilot(); }, FStageUi::Heading(LOCTEXT("Moves", "Build, drop and accents")))]
		+ SVerticalBox::Slot().AutoHeight()[Moves]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[FStageUi::When([this] { return IsAutopilot(); }, Ui.Row(Accents[1]))]
		+ SVerticalBox::Slot().AutoHeight()
		[
			FStageUi::When(ByHand, SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Moments", "Moments"))]
				+ SVerticalBox::Slot().AutoHeight()[Ui.Group(Moments)]
				+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Laser", "Laser"))]
				+ SVerticalBox::Slot().AutoHeight()[SAssignNew(Laser, SLaserPanel, Args._Laser).Ui(Ui)])
		]
	];
}

/** The four beats of the bar. */
TSharedRef<SWidget> SLivePanel::Dots() const
{
	const TSharedRef<SHorizontalBox> Out = SNew(SHorizontalBox);
	for (int32 I = 0; I < 4; I++)
		Out->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 5, 0)
		[
			SNew(SBox).WidthOverride(8).HeightOverride(8)[SNew(SImage).Image(&Dot).ColorAndOpacity_Lambda([this, I] { return FSlateColor(Now().On > 0 && int32(Now().Beat) == I ? StageStyle::On : StageStyle::Line); })]
		];
	return Out;
}

/** What the autopilot listens to, and what it makes of it. */
TSharedRef<SWidget> SLivePanel::Hearing()
{
	TArray<FStageUi::FChoice> Sources;
	const auto Add = [this, &Sources](const FText& Name, const TCHAR* Picture, Stage::SoundFrom From)
	{
		Sources.Add({Name, [this, From] { if (Show.IsValid()) Show->Listen(Source() == From ? Stage::SoundFrom::Nothing : From); }, [this, From] { return Source() == From; }, Picture, FText()}); // a second press ends it
	};
	Add(LOCTEXT("Computer", "Computer"), TEXT("computer"), Stage::SoundFrom::Computer);
	Add(LOCTEXT("Microphone", "Microphone"), TEXT("mic"), Stage::SoundFrom::Microphone);
	Add(LOCTEXT("TestBeat", "Test beat"), TEXT("test"), Stage::SoundFrom::TestBeat);
	/** A line that turns yellow when something is wrong. */
	const auto Says = [this](FText (AStageShow::*Of)(bool&) const)
	{
		return FStageUi::Words(TAttribute<FText>::CreateLambda([this, Of]
		{
			bool bWrong = false;
			return Show.IsValid() ? (Show.Get()->*Of)(bWrong) : FText();
		}), TAttribute<FSlateColor>::CreateLambda([this, Of]
		{
			bool bWrong = false;
			if (Show.IsValid()) (Show.Get()->*Of)(bWrong);
			return FSlateColor(bWrong ? StageStyle::Wait : StageStyle::Soft);
		}));
	};
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Listen", "Listen to"))]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Group(Sources)]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 7, 0, 5)
		[
			SNew(SBox).HeightOverride(5)
			[
				SNew(SProgressBar).Style(&Meter).BorderPadding(FVector2D::ZeroVector).FillColorAndOpacity(StageStyle::On).Percent_Lambda([this]() -> TOptional<float> { return Arriving(); })
			]
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 4)[Says(&AStageShow::SoundSays)]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Switch(LOCTEXT("Link", "Exact beat from Ableton Link"), [this] { return Show.IsValid() && Show->UsesLink(); }, [this](bool bIt) { if (Show.IsValid()) Show->UseLink(bIt); }, TEXT("link"))]
		+ SVerticalBox::Slot().AutoHeight()[Says(&AStageShow::LinkSays)]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 0)
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 10, 0)
			[
				SNew(STextBlock).Font(StageStyle::Font(16, true)).ColorAndOpacity(StageStyle::Ink).Text_Lambda([this]
				{
					if (!Show.IsValid()) return FText();
					const FLivePlan& Plan = Show->Look().Live();
					const Stage::LiveNow N = Now();
					const int32 Level = int32(N.Level), Moment = int32(N.Moment);
					return N.Safe > 0 ? LOCTEXT("SafeNow", "Safe light") : Plan.Moments.IsValidIndex(Moment) ? Plan.Moments[Moment].Name : Plan.Levels.IsValidIndex(Level) ? Plan.Levels[Level].Name : FText();
				})
			]
			+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)[Dots()]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
			[
				SNew(STextBlock).Font(StageStyle::Font(11)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([this]
				{
					const int32 Bars = int32(Now().Since / 4);
					return FText::Format(Now().Building > 0 ? LOCTEXT("ForUp", "for {0} {0}|plural(one=bar,other=bars), building up") : LOCTEXT("For", "for {0} {0}|plural(one=bar,other=bars)"), Bars);
				})
			]
		];
}

/** Tap, and behind a press on its name the tempo by hand. */
TSharedRef<SWidget> SLivePanel::Beat()
{
	const TSharedRef<SWidget> Tempo = SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1)
			[
				SNew(SBox)
				[
					SAssignNew(Typed, SEditableTextBox).Style(&Field).Font(StageStyle::Font(12, true)).SelectAllTextWhenFocused(true).ToolTip(FStageUi::Hint(LOCTEXT("Beats", "Beats a minute")))
					.Text_Lambda([this] { return FText::FromString(FString::Printf(TEXT("%.1f"), Now().Bpm)); })
					.OnTextCommitted_Lambda([this](const FText& Text, ETextCommit::Type How)
					{
						const double Beats = FCString::Atod(*Text.ToString().Replace(TEXT(","), TEXT(".")));
						const double Clock = FPlatformTime::Seconds();
						const bool bAgain = FMath::Abs(Beats - Entered) < .06 && Clock - EnteredAt < 1; // Now() knows of it only some frames later
						if (!bAgain && How != ETextCommit::OnCleared && Beats > 0 && FMath::Abs(Beats - Now().Bpm) > .06)
						{
							Entered = Beats;
							EnteredAt = Clock;
							Give(Stage::Press::Bpm, Beats);
						}
						if (How == ETextCommit::OnUserMovedFocus) return;
						if (Ui.OnUse) Ui.OnUse();
						if (const TSharedPtr<SWidget> Home = Ui.Home.Pin()) FSlateApplication::Get().SetKeyboardFocus(Home);
					})
				]
			]
			+ SHorizontalBox::Slot().AutoWidth().Padding(6, 0, 0, 0)[Ui.Act(LOCTEXT("Half", "\u00f72"), [this] { Give(Stage::Press::Times, .5); }, nullptr, nullptr, LOCTEXT("HalfTip", "Half as fast"))]
			+ SHorizontalBox::Slot().AutoWidth().Padding(6, 0, 0, 0)[Ui.Act(LOCTEXT("Double", "\u00d72"), [this] { Give(Stage::Press::Times, 2); }, nullptr, nullptr, LOCTEXT("DoubleTip", "Twice as fast"))]
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)
		[
			FStageUi::Words(TAttribute<FText>::CreateLambda([this]
			{
				const int32 Taps = int32(Now().Taps);
				return Taps > 0 && Taps < 3 ? FText::Format(LOCTEXT("More", "Go on tapping: {0} more."), FText::AsNumber(3 - Taps))
					: Now().Known > 0 ? LOCTEXT("Known", "One tap sets where the bar begins. Three or more set the speed.") : LOCTEXT("Unknown", "Tap along with the music, or type its speed. Until then it runs at 120.");
			}))
		];
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Beat", "Beat"))]
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1)[Ui.Act(LOCTEXT("Tap", "Tap"), [this] { Give(Stage::Press::Tap); }, TEXT("tap"), nullptr, LOCTEXT("TapTip", "On the beat of the music (J)"))]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(10, 0, 5, 0)[Dots()]
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 0)
		[
			Ui.Fold(LOCTEXT("ByHandTempo", "Tempo by hand"), [this] { return FText::Format(LOCTEXT("AMinute", "{0} a minute"), FText::FromString(FString::Printf(TEXT("%.1f"), Now().Bpm).Replace(TEXT(".0"), TEXT("")))); }, Tempo)
		];
}

void SLivePanel::Hold(bool bIt)
{
	if (bIt == bHolds) return;
	bHolds = bIt;
	Give(Stage::Press::Blackout, bIt ? 1 : 0);
}

void SLivePanel::Give(Stage::Press What, double Value)
{
	if (Show.IsValid()) Show->Press(What, Value);
}

bool SLivePanel::IsAutopilot() const { return Show.IsValid() && Show->Runs().Now() == Stage::Runner::Autopilot; }

bool SLivePanel::IsTyping() const { return Typed && Typed->HasKeyboardFocus(); }

Stage::LiveNow SLivePanel::Now() const { return Show.IsValid() ? Show->PlayNow() : Stage::LiveNow(); }

Stage::SoundFrom SLivePanel::Source() const { return Show.IsValid() ? Show->ListensTo() : Stage::SoundFrom::Nothing; }

float SLivePanel::Arriving() const
{
	if (Source() == Stage::SoundFrom::Nothing || Show->HeardNow().Arrives <= 0) return 0;
	return FMath::Clamp(1 + Show->HeardNow().Loud / 60, 0.f, 1.f);
}

bool SLivePanel::Shines(int32 Level, int32 Moment) const
{
	const Stage::LiveNow N = Now();
	return N.On > 0 && N.Safe <= 0 && int32(N.Moment) == Moment && (Level < 0 || int32(N.Level) == Level);
}

#undef LOCTEXT_NAMESPACE
