#include "LivePanel.h"

#include "Brushes/SlateNoResource.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "HAL/PlatformTime.h"
#include "StageShow.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/Notifications/SProgressBar.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "LivePanel"

static FSlateFontInfo LiveFont(int32 Size, const char* Weight = "Regular") { return FCoreStyle::GetDefaultFontStyle(Weight, Size); }
static TSharedRef<SWidget> LiveTitle(const FText& Words) { return SNew(STextBlock).Font(LiveFont(13, "Bold")).Text(Words); }

void SLivePanel::Construct(const FArguments& Args, AStageShow* InShow)
{
	Show = InShow;
	Panel = FSlateRoundedBoxBrush(FLinearColor(.01f, .01f, .015f, .72f), 10.f);
	Dot = FSlateRoundedBoxBrush(FLinearColor::White, 5.f);
	Meter.SetBackgroundImage(FSlateRoundedBoxBrush(FLinearColor(.05f, .05f, .06f), 3.f)).SetFillImage(FSlateRoundedBoxBrush(FLinearColor::White, 3.f)).SetMarqueeImage(FSlateNoResource());
	Field = FCoreStyle::Get().GetWidgetStyle<FEditableTextBoxStyle>("NormalEditableTextBox");
	if (!InShow || !InShow->Look().IsThere()) return; // the window says why

	const auto Button = [this, &Args](const FText& Words, Stage::Press What, TFunction<double()> Value, TFunction<bool()> Lit)
	{
		return Args._Button(Words, [this, What, Value = MoveTemp(Value), Use = Args._OnUse]
		{
			if (Show.IsValid()) Show->Press(What, Value());
			Use.ExecuteIfBound();
		}, MoveTemp(Lit));
	};
	const auto Same = [](double Value) { return [Value] { return Value; }; };
	const auto Never = [] { return false; };
	const FLivePlan& Plan = InShow->Look().Live();
	/** Dims buttons that can do nothing while light data has the lights. */
	const auto Free = [this](const TSharedRef<SWidget>& Its) { return SNew(SBox).IsEnabled_Lambda([this] { return Show.IsValid() && !Show->Incoming().IsSending(); })[Its]; };

	TArray<TSharedRef<SWidget>> Sources, Hearing, Tempo, Levels, Moods, Moves, Accents, Moments;
	const TPair<FText, Stage::SoundFrom> Places[] = {{LOCTEXT("Computer", "This computer"), Stage::SoundFrom::Computer}, {LOCTEXT("Microphone", "Microphone"), Stage::SoundFrom::Microphone}, {LOCTEXT("TestBeat", "Test beat, silent"), Stage::SoundFrom::TestBeat}};
	for (const TPair<FText, Stage::SoundFrom>& Place : Places)
		Sources.Add(Args._Button(Place.Key, [this, From = Place.Value, Use = Args._OnUse]
		{
			if (Show.IsValid()) Show->Listen(Source() == From ? Stage::SoundFrom::Nothing : From); // a second press ends it
			Use.ExecuteIfBound();
		}, [this, From = Place.Value] { return Source() == From; }));
	const auto Picks = [this] { return Source() != Stage::SoundFrom::Nothing && Show->HeardNow().Follows > 0; };
	Hearing.Add(Button(LOCTEXT("Follow", "The music picks the level"), Stage::Press::Follow, [Picks] { return Picks() ? 0. : 1.; }, Picks));
	Hearing.Add(Args._Button(LOCTEXT("Debug", "Debug view (X)"), [this, Use = Args._OnUse]
	{
		if (Show.IsValid()) Show->bDebugs = !Show->bDebugs;
		Use.ExecuteIfBound();
	}, [this] { return Show.IsValid() && Show->bDebugs; }));
	Tempo.Add(Button(LOCTEXT("Tap", "Tap (J)"), Stage::Press::Tap, Same(1), Never));
	Tempo.Add(SNew(SBox).WidthOverride(74)
		[
			SAssignNew(Typed, SEditableTextBox).Style(&Field).Font(LiveFont(13, "Bold")).SelectAllTextWhenFocused(true)
			.Text_Lambda([this] { return FText::FromString(FString::Printf(TEXT("%.1f"), Now().Bpm)); })
			.OnTextCommitted_Lambda([this, Use = Args._OnUse, Done = Args._OnTyped](const FText& Text, ETextCommit::Type How)
			{
				const double Beats = FCString::Atod(*Text.ToString().Replace(TEXT(","), TEXT(".")));
				const double Clock = FPlatformTime::Seconds();
				const bool bAgain = FMath::Abs(Beats - Entered) < .06 && Clock - EnteredAt < 1; // Now() knows of it only some frames later
				if (!bAgain && How != ETextCommit::OnCleared && Beats > 0 && FMath::Abs(Beats - Now().Bpm) > .06 && Show.IsValid())
				{
					Entered = Beats;
					EnteredAt = Clock;
					Show->Press(Stage::Press::Bpm, Beats);
				}
				if (How == ETextCommit::OnUserMovedFocus) return;
				Use.ExecuteIfBound();
				Done.ExecuteIfBound();
			})
		]);
	Tempo.Add(SNew(SBox).VAlign(VAlign_Center).HeightOverride(34)[SNew(STextBlock).Font(LiveFont(12)).Text(LOCTEXT("Beats", "beats a minute"))]);
	Tempo.Add(Button(LOCTEXT("Half", "\u00f7 2"), Stage::Press::Times, Same(.5), Never));
	Tempo.Add(Button(LOCTEXT("Double", "\u00d7 2"), Stage::Press::Times, Same(2), Never));

	const TSharedRef<SHorizontalBox> Bar = SNew(SHorizontalBox);
	for (int32 I = 0; I < 4; I++)
		Bar->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 7, 0)
		[
			SNew(SBox).WidthOverride(10).HeightOverride(10)
			[
				SNew(SImage).Image(&Dot).ColorAndOpacity_Lambda([this, I] { return FSlateColor(Now().On > 0 && int32(Now().Beat) == I ? FLinearColor(1, .73f, .01f) : FLinearColor(.2f, .2f, .22f)); })
			]
		];

	const TSharedRef<SVerticalBox> Looks = SNew(SVerticalBox);
	for (int32 L = 0; L < Plan.Levels.Num(); L++)
	{
		Levels.Add(Button(Plan.Levels[L].Name, Stage::Press::Level, Same(L), [this, L] { return Shines(L, -1); }));
		TArray<TSharedRef<SWidget>> Its;
		for (int32 I = 0; I < Plan.Levels[L].Looks.Num(); I++)
			Its.Add(Button(Plan.Levels[L].Looks[I], Stage::Press::Look, Same(I), [this, L, I] { return Shines(L, -1) && int32(Now().Look) == I; }));
		Looks->AddSlot().AutoHeight()[SNew(SBox).Visibility_Lambda([this, L] { return int32(Now().Level) == L ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[Row(Its)]];
	}
	for (int32 I = 0; I < Plan.Moods.Num(); I++) Moods.Add(Button(Plan.Moods[I].Name, Stage::Press::Mood, Same(I), [this, I] { return Now().On > 0 && Now().Safe <= 0 && int32(Now().Mood) == I; }));
	const TSharedRef<SHorizontalBox> Shown = SNew(SHorizontalBox); // the three colours of the stage now
	for (int32 I = 0; I < 3; I++)
		Shown->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(I ? 4 : 10, 0, 0, 0)
		[
			SNew(SBox).WidthOverride(14).HeightOverride(14)
			[
				SNew(SImage).Image(&Dot).Visibility_Lambda([this] { return Now().On > 0 ? EVisibility::HitTestInvisible : EVisibility::Hidden; }).ColorAndOpacity_Lambda([this, I]
				{
					const Stage::LiveNow Its = Now();
					return FSlateColor(FLinearColor::FromSRGBColor(FLinearColor(Its.Colours[I][0], Its.Colours[I][1], Its.Colours[I][2]).ToFColor(false)));
				})
			]
		];
	Moves.Add(Button(LOCTEXT("Build", "Build (U)"), Stage::Press::Build, [this] { return Now().Building > 0 ? 0. : 1.; }, [this] { return Now().Building > 0; }));
	Moves.Add(Button(LOCTEXT("Drop", "Drop (I)"), Stage::Press::Drop, Same(1), Never));
	Moves.Add(SNew(SBox).VAlign(VAlign_Center).HeightOverride(34)[SNew(STextBlock).Font(LiveFont(12)).ColorAndOpacity(FLinearColor(1, .8f, .4f)).Text_Lambda([this]
	{
		const Stage::LiveNow N = Now();
		return N.Building <= 0 ? FText() : N.Build >= 1 ? LOCTEXT("Waits", "Waits for the drop") : FText::Format(LOCTEXT("Gathers", "The light gathers: {0}%"), FText::AsNumber(FMath::RoundToInt(N.Build * 100)));
	})]);
	for (int32 I = 0; I < Plan.Accents.Num(); I++) Accents.Add(Button(Plan.Accents[I].Name, Stage::Press::Accent, Same(I), Never));
	for (int32 I = 0; I < Plan.Moments.Num(); I++) Moments.Add(Button(Plan.Moments[I].Name, Stage::Press::Moment, Same(I), [this, I] { return Shines(-1, I); }));
	Moments.Add(Button(LOCTEXT("Safe", "Safe light"), Stage::Press::Safe, [this] { return Now().Safe > 0 ? 0. : 1.; }, [this] { return Now().On > 0 && Now().Safe > 0; }));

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
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(LiveFont(22, "Bold")).Text(LOCTEXT("Title", "Play live"))]
					+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(14, 0, 0, 0)[Bar]
					+ SHorizontalBox::Slot().AutoWidth()
					[
						Free(Args._Button(LOCTEXT("On", "On"), [this, Use = Args._OnUse]
						{
							if (Show.IsValid() && Show->IsPlayedLive()) Show->PlayLive(false);
							else if (Show.IsValid()) Show->Press(Stage::Press::Level, FMath::Min(1, Show->Look().Live().Levels.Num() - 1)); // as on the page
							Use.ExecuteIfBound();
						}, [this] { return Show.IsValid() && Show->IsPlayedLive(); }))
					]
				]
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SBox).Padding(FMargin(0, 8, 0, 0)).Visibility_Lambda([this] { return !Show.IsValid() || Show->WhyNotLive().IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
					[
						SNew(STextBlock).Font(LiveFont(13, "Bold")).AutoWrapText(true).ColorAndOpacity(FLinearColor(1, .8f, .4f)).Text_Lambda([this] { return Show.IsValid() ? Show->WhyNotLive() : FText(); })
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 8)[LiveTitle(LOCTEXT("Listen", "Listen to music"))]
				+ SVerticalBox::Slot().AutoHeight()[Free(Row(Sources))]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 2)
				[
					SNew(SBox).HeightOverride(6)
					[
						SNew(SProgressBar).Style(&Meter).BorderPadding(FVector2D::ZeroVector).FillColorAndOpacity(FLinearColor(1, .25f, .025f))
						.Percent_Lambda([this]() -> TOptional<float> { return Arriving(); })
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 6)
				[
					SNew(STextBlock).Font(LiveFont(11)).AutoWrapText(true)
					.ColorAndOpacity_Lambda([this]
					{
						bool bWrong = false;
						if (Show.IsValid()) Show->SoundSays(bWrong);
						return FSlateColor(bWrong ? FLinearColor(1, .8f, .4f) : FLinearColor(.75f, .75f, .78f));
					})
					.Text_Lambda([this]
					{
						bool bWrong = false;
						return Show.IsValid() ? Show->SoundSays(bWrong) : FText();
					})
				]
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)
				[
					Free(Args._Button(LOCTEXT("Link", "Ableton Link"), [this, Use = Args._OnUse]
					{
						if (Show.IsValid()) Show->UseLink(!Show->UsesLink());
						Use.ExecuteIfBound();
					}, [this] { return Show.IsValid() && Show->UsesLink(); }))
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 6)
				[
					SNew(STextBlock).Font(LiveFont(11)).AutoWrapText(true)
					.ColorAndOpacity_Lambda([this]
					{
						bool bWrong = false;
						if (Show.IsValid()) Show->LinkSays(bWrong);
						return FSlateColor(bWrong ? FLinearColor(1, .8f, .4f) : FLinearColor(.75f, .75f, .78f));
					})
					.Text_Lambda([this]
					{
						bool bWrong = false;
						return Show.IsValid() ? Show->LinkSays(bWrong) : FText();
					})
				]
				+ SVerticalBox::Slot().AutoHeight()[Row(Hearing)]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 14, 0, 4)[Row(Tempo)]
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(STextBlock).Font(LiveFont(11)).ColorAndOpacity(FLinearColor(.75f, .75f, .78f)).AutoWrapText(true).Text_Lambda([this]
					{
						if (Show.IsValid() && Show->IsLinked()) return LOCTEXT("Linked", "Ableton Link sets the tempo. One tap says where the bar begins.");
						const int32 Taps = int32(Now().Taps);
						return Taps > 0 && Taps < 3 ? FText::Format(LOCTEXT("More", "Go on tapping: {0} more."), FText::AsNumber(3 - Taps))
							: Now().Known > 0 ? LOCTEXT("Known", "One tap sets where the bar begins. Three or more set the speed.") : LOCTEXT("Unknown", "Tap along with the music, or type its speed. Until then it runs at 120.");
					})
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 8)[LiveTitle(LOCTEXT("Level", "Level"))]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)[Free(Row(Levels))]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)[Free(Looks)]
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)[Button(LOCTEXT("Auto", "Change the look by itself"), Stage::Press::Auto, [this] { return Now().Auto > 0 ? 0. : 1.; }, [this] { return Now().Auto > 0; })]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 8)
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth()[LiveTitle(LOCTEXT("Colours", "Colours"))]
					+ SHorizontalBox::Slot().AutoWidth()[Shown]
				]
				+ SVerticalBox::Slot().AutoHeight()[Free(Row(Moods))]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 0)[Free(Row(Moves))]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 8)[LiveTitle(LOCTEXT("Accents", "Accents"))]
				+ SVerticalBox::Slot().AutoHeight()[Free(Row(Accents))]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 8)[LiveTitle(LOCTEXT("Moments", "Moments"))]
				+ SVerticalBox::Slot().AutoHeight()[Free(Row(Moments))]
			]
		]
	];
}

TSharedRef<SWidget> SLivePanel::Row(const TArray<TSharedRef<SWidget>>& All) const
{
	const TSharedRef<SWrapBox> Out = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
	for (const TSharedRef<SWidget>& One : All) Out->AddSlot()[One];
	return Out;
}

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
