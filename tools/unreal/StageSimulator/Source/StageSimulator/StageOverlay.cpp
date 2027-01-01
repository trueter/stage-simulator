#include "StageOverlay.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "InputCoreTypes.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "DynamicRHI.h"
#include "Engine/Texture2D.h"
#include "CoreGlobals.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"
#include "LedLight.h"
#include "ProcessorTime.h"
#include "FixturesPanel.h"
#include "FlightPanel.h"
#include "HearsView.h"
#include "InputView.h"
#include "LastPicked.h"
#include "LightsPanel.h"
#include "LooksPanel.h"
#include "Sharp.h"
#include "StageCamera.h"
#include "StageCheck.h"
#include "StageData.h"
#include "StageDrums.h"
#include "StageFire.h"
#include "StageFlight.h"
#include "StageLyrics.h"
#include "StageGuide.h"
#include "StageMarks.h"
#include "StageOpening.h"
#include "StagePlace.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageStart.h"
#include "StageStar.h"
#include "StageStyle.h"
#include "StageUpdate.h"
#include "StageUsage.h"
#include "StageWorms.h"
#include "WindowSight.h"
#include "TimePanel.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SGridPanel.h"
#include "Widgets/Layout/SScaleBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SNullWidget.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "StageOverlay"

static constexpr double HideAfter = 4; // seconds without a hand on the mouse
static constexpr float LowGap = 8, ListWide = 660; // units of the window: below the bars at the bottom, and the list of views
static constexpr double TapsWithin = 6, LightWithin = 26; // units of the window: how far a tap may slip, and how far from a light it may be, as on the page

void ToggleFullScreen()
{
	UGameUserSettings* Settings = GEngine ? GEngine->GetGameUserSettings() : nullptr;
	if (!Settings) return;
	const bool bWindow = Settings->GetFullscreenMode() == EWindowMode::Windowed;
	Settings->SetFullscreenMode(bWindow ? EWindowMode::WindowedFullscreen : EWindowMode::Windowed);
	Settings->SetScreenResolution(bWindow ? Settings->GetDesktopResolution() : Stage::PixelsOf(FIntPoint(1600, 900)));
	Settings->ApplyResolutionSettings(false);
	Settings->SaveSettings();
}


void SStageOverlay::Construct(const FArguments& Args, const FStageData& InData, AStageCamera* InCamera, AStageShow* InShow, AStageSky* InSky, const FString& InProblem)
{
	SetForegroundColor(StageStyle::Ink); // letters without a colour of their own
	Data = &InData;
	Camera = InCamera;
	Show = InShow;
	Sky = InSky;
	Flight = Args._Flight;
	Worms = Args._Worms;
	Fire = Args._Fire;
	Lyrics = Args._Lyrics;
	Opening = Args._Opening;
	Drums = Args._Drums;
	Update = Args._Update;
	Usage = Args._Usage;
	Problem = InProblem;
	Cover = Stage::StartPicture() ? 1 : 0;
	bSpeed = FParse::Param(FCommandLine::Get(), TEXT("StageSpeed"));
	bHelp = false;
	ViewName = Data->Views.IsEmpty() ? FString() : Data->Views[0].Name;
	const FString Before = FStagePlace::IsHome() && AStageOpening::ComesAtStart() && AStageOpening::IsFirst() ? FString() : FLastPicked::Read(FLastPicked::View); // the first opening ends in the first view
	for (const TArray<FStageView>* Some : {&Data->Views, &Data->MoreViews})
		for (const FStageView& View : *Some)
			if (View.Name == Before && Camera.IsValid())
			{
				Camera->GoTo(View, true);
				ViewName = View.Name;
				if (FString Hour; !FParse::Value(FCommandLine::Get(), TEXT("StageHour="), Hour)) TakeHour(View, true);
			}
	PicksAtStart = Show.IsValid() ? Show->Picks() : 0;
	if (FParse::Param(FCommandLine::Get(), TEXT("StageLog"))) DropLog.Start();
	bPanel = !(FParse::Param(FCommandLine::Get(), TEXT("StageTest")) || FParse::Param(FCommandLine::Get(), TEXT("StageDay"))) || FParse::Param(FCommandLine::Get(), TEXT("StageDemoList"));
	Panel = StageStyle::Panel();
	Asks = StageStyle::Asks();
	Dot = FSlateRoundedBoxBrush(FLinearColor::White, 4.f);
	Look = StageStyle::Quiet();
	Plain = StageStyle::Quiet();

	FLastPicked::Read(FLastPicked::ViewStars).ParseIntoArray(Stars[int32(EShelf::Views)], TEXT("|"));
	FLastPicked::Read(FLastPicked::DemoStars).ParseIntoArray(Stars[int32(EShelf::Demos)], TEXT("|"));
	Frame.OnUse = [this] { Awake(); };
	Ui.OnUse = [this] { Awake(); GoOn(); };
	Frame.Home = Ui.Home = AsShared();
	PauseCheck();
	SAssignNew(ViewList, SVerticalBox);
	SAssignNew(DemoList, SVerticalBox);
	FillViews();
	const auto Lift = [this] { return Lifts(); };

	const TSharedRef<STextBlock> Version = SNew(STextBlock).Font(StageStyle::Font(11)).ColorAndOpacity(StageStyle::On)
		.ShadowOffset(FVector2D(1, 1)).ShadowColorAndOpacity(FLinearColor(0, 0, 0, .9f))
		.Text(FText::FromString((FStageData::Version().Contains(TEXT(".")) ? TEXT("v") : TEXT("")) + FStageData::Version())) // a build without a release has only the short name of its commit
		.Visibility_Lambda([this] { return bHelp ? EVisibility::HitTestInvisible : EVisibility::Collapsed; });

	ChildSlot
	[
		SNew(SOverlay).Visibility(EVisibility::SelfHitTestInvisible)
		+ SOverlay::Slot()
		[
			SNew(SScaleBox).Stretch(EStretch::ScaleToFill).Visibility_Lambda([this] { return bPaused && Still ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
			[
				SNew(SImage).Image(&StillBrush)
			]
		]
		+ SOverlay::Slot()
		[
			SNew(SStageMarks, Data->Marker, InCamera, InSky).Clear_Lambda([this] { return Clear; })
			.Light_Lambda([this]() -> const TArray<FVector>* { const int32 Its = Show.IsValid() && !bBare ? Show->Check().Light() : -1; return Data->Along.IsValidIndex(Its) ? &Data->Along[Its] : nullptr; })
			.Runs_Lambda([this] { return Show.IsValid() && Show->Check().IsOn() && Show->Check().IsChasing(); }).Lift_Lambda(Lift)
		]
		+ SOverlay::Slot()
		[
			SNew(SScaleBox).Stretch(EStretch::ScaleToFill).Visibility_Lambda([this] { return Cover > 0 ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
			[
				SNew(SImage).Image_Lambda([] { return Stage::StartPicture(); }).ColorAndOpacity_Lambda([this] { return FSlateColor(FLinearColor(1, 1, 1, Cover)); })
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
		[
			SNew(SBorder).BorderImage(&Panel).Padding(FMargin(28, 22)).Visibility_Lambda([this] { return bPaused && Still && !bHelp && !bBare ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(18, true)).Text(LOCTEXT("Paused", "Scene paused to save resources"))]
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 8, 0, 0)[SNew(STextBlock).Font(StageStyle::Font(13)).Text(LOCTEXT("GoOn", "Press P to go on"))]
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Top).Padding(20)
		[
			SAssignNew(Notes, SVerticalBox).Visibility(EVisibility::SelfHitTestInvisible)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)[StateLine()]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 8, 0, 0)
			[
				FStageUi::When([this] { return Mode == Stage::Mode::Dmx && bIncoming; }, SNew(SInputView, InData, InShow).OnChoose_Lambda([this](int32 Number) { ChooseLight(Number); }))
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 8, 0, 0) // not at the bottom, where the box about agents is
			[
				SNew(SBorder).BorderImage(&Panel).Padding(FMargin(14, 9)).Visibility_Lambda([this] { return DropLog.IsOn() || LogShown > 0 ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
				[
					SNew(STextBlock).Font(StageStyle::Font(12)).WrapTextAt(1000).ColorAndOpacity_Lambda([this] { return FSlateColor(DropLog.IsOn() ? StageStyle::Stop : StageStyle::Ink); })
					.Text_Lambda([this]
					{
						return DropLog.IsOn() ? FText::Format(LOCTEXT("Logging", "Logging slow frames: {0} so far"), FText::AsNumber(DropLog.Drops()))
							: FText::Format(LOCTEXT("Logged", "{0} slow frames are in {1}"), FText::AsNumber(DropLog.Drops()), FText::FromString(DropLog.File()));
					})
				]
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 8, 0, 0)
			[
				SNew(SBorder).BorderImage(&Panel).Padding(FMargin(14, 9)).Visibility_Lambda([this] { return DevHint.IsShown() ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
				[
					SNew(STextBlock).Font(StageStyle::Font(12)).Text(LOCTEXT("DevHint", "This key belongs to developer mode. Turn it on at the bottom of the help (H), or with Control and D"))
				]
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 8, 0, 0)[Tag()]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 8, 0, 0)
			[
				SNew(SBorder).BorderImage(&Panel).Padding(FMargin(14, 11)).Visibility_Lambda([this] { return bSpeed || IsDebugging() ? EVisibility::HitTestInvisible : EVisibility::Collapsed; }) // one place for all figures
				[
					SNew(SVerticalBox)
					+ SVerticalBox::Slot().AutoHeight()[FStageUi::When([this] { return bSpeed; }, Gauges())]
					+ SVerticalBox::Slot().AutoHeight()
					[
						SNew(SBox).Padding(TAttribute<FMargin>::CreateLambda([this] { return FMargin(0, bSpeed ? 12 : 0, 0, 0); })).Visibility_Lambda([this] { return IsDebugging() ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
						[
							SNew(SHearsView, InShow).Laser(Args._Laser)
						]
					]
				]
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Top).Padding(FStageUi::FromEdge)
		[
			SAssignNew(Corner, SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[Side(Args, InData, InShow, InSky)]
		]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
		.Padding(TAttribute<FMargin>::CreateLambda([this] // above the box about agents, as far as there is room
		{
			const float Room = float(GetTickSpaceGeometry().GetLocalSize().Y) - (HelpBox ? float(HelpBox->GetDesiredSize().Y) : 0);
			return FMargin(0, 0, 0, FMath::Clamp(AgentsTop() - Room / 2, 0.f, FMath::Max(0.f, Room / 2))); // Slate moves what is centred by the whole padding, not by half of it
		}))
		[SAssignNew(HelpBox, SBox).Visibility(EVisibility::SelfHitTestInvisible)[Help()]]
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(6, 0, 0, 2)[Version] // at the very edge, in the strip below the views, where nothing else is
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(TAttribute<FMargin>::CreateLambda([this] { const float Agents = AgentsHigh ? AgentsHigh() : 0; return FMargin(96, 20, 20, 84 + Lifts() + (Agents > 0 ? Agents + 8 : 0)); }))
		[
			SNew(SVerticalBox).Visibility(EVisibility::SelfHitTestInvisible)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)[News()]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)[UsageQuestion()]
		] // beside the compass, above the box about agents
		+ SOverlay::Slot().HAlign(HAlign_Fill).VAlign(VAlign_Bottom).Padding(20)
		[
			SAssignNew(Bar, SOverlay).Visibility(EVisibility::SelfHitTestInvisible)
			+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom)[Signs()]
			+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom)[Strip()]
			+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Bottom)
			[
				FStageUi::When([this] { return Mode == Stage::Mode::Stage; }, SNew(SVerticalBox)
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
					[
						SAssignNew(Beside, SVerticalBox).Visibility(EVisibility::SelfHitTestInvisible)
						+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, LowGap)
						[
							SNew(SBorder).BorderImage(&Panel).Padding(FMargin(FStageUi::Around)).Visibility_Lambda([this] { return Flies() && Mode == Stage::Mode::Stage ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
							[
								SNew(SBox).WidthOverride(FStageUi::Wide - 2 * FStageUi::Around)[SNew(SFlightPanel, Args._Flight).Ui(Ui)]
							]
						]
					]
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
					[
						Frame.Act(TAttribute<FText>::CreateLambda([this] { return Flies() ? LOCTEXT("Stop", "Stop the demo") : LOCTEXT("PlayDemo", "Play demo"); }), [this]
						{
							ClearView();
							if (Flight.IsValid()) Flight->Clock().IsOn() ? Flight->Stop() : Flight->Play();
						}, TEXT("play"), [this] { return Flies(); }, LOCTEXT("PlayDemoTip", "The demo flight through a whole day (Space)"))
					])
			]
		]
		+ SOverlay::Slot()[SAssignNew(Guide, SStageGuide)]
	];
	Guide->Places = {ViewsRow, ModesRow, Lights ? Lights->WhoPart() : nullptr, HelpSign};
	Guide->Seen = [this]
	{
		Stage::GuideSeen Its;
		if (Camera.IsValid())
		{
			const FStageView View = Camera->Now();
			for (int32 I = 0; I < 3; I++)
			{
				Its.Eye[I] = View.At[I] / 100;
				Its.Look[I] = View.Look[I] / 100;
			}
		}
		Its.Mode = int32(Mode);
		Its.Runner = Show.IsValid() ? int32(Show->Runs().Now()) : 0;
		return Its;
	};
	Guide->Covered = [this] { return bBare || bHelp || bViews || bPaused || bOpens || Flies() || Cover > 0 || (Guide->Now() != 2 && Show.IsValid() && Show->IsFromOutside()); }; // light data: somebody is at work
	Guide->Prepare = [this](int32 Step)
	{
		if (Step == 2) ShowTab(Stage::Tab::Lights);
		else SetMode(Stage::Mode::Stage);
	};
	Guide->Below = [this] { return double(AgentsTop()); };
	Guide->OnPress = [this]
	{
		Awake();
		return FReply::Handled().SetUserFocus(AsShared());
	};
}

/** The column on the right: the three modes, and what belongs to the one that is on. */
TSharedRef<SWidget> SStageOverlay::Side(const FArguments& Args, const FStageData& InData, AStageShow* InShow, AStageSky* InSky)
{
	static constexpr float Wide = FStageUi::Wide, Around = FStageUi::Around, Rest = 200; // units of the window. Rest: above the content, and below it for the button at the bottom right
	static const TCHAR* const TabIcons[] = {TEXT("lights"), TEXT("scene")};
	TArray<FStageUi::FChoice> Modes = FStageUi::Modes([this](Stage::Mode To) { SetMode(To); }, [this] { return Mode; });
	if (!FStagePlace::IsHome()) Modes.RemoveAt(int32(Stage::Mode::Planning)); // the measured drawing is of Why Not
	TArray<FStageUi::FChoice> Tabs;
	for (int32 I = 0; I < Stage::Tabs; I++)
		Tabs.Add({FText::FromString(Stage::TabNames[I]), [this, I]
		{
			if (bPanel && Tab == Stage::Tab(I)) bPanel = false; // the picture has all the room then
			else ShowTab(Stage::Tab(I));
		}, [this, I] { return bPanel && Tab == Stage::Tab(I); }, TabIcons[I], FText()});
	const auto In = [this](Stage::Tab Which) { return [this, Which] { return Mode == Stage::Mode::Stage && Tab == Which; }; };
	const auto Typed = [this] { FSlateApplication::Get().SetKeyboardFocus(AsShared()); };
	return SNew(SBorder).BorderImage(&Panel).Padding(FMargin(Around)).Visibility(EVisibility::SelfHitTestInvisible)
	[
		SNew(SBox).WidthOverride(Wide - 2 * Around)
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[SAssignNew(ModesRow, SBox)[Frame.Group(Modes, FStageUi::EFace::White)]]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 0)[FStageUi::When([this] { return Mode == Stage::Mode::Stage; }, Frame.Group(Tabs, FStageUi::EFace::Framed, true))]
			+ SVerticalBox::Slot().AutoHeight()
			[
				SNew(SBox).MaxDesiredHeight_Lambda([this] { return FOptionalSize(FMath::Max(120.f, float(GetTickSpaceGeometry().GetLocalSize().Y) - Rest - (Beside && Flies() && Mode == Stage::Mode::Stage ? float(Beside->GetDesiredSize().Y) : 0.f))); })
				.Visibility_Lambda([this] { return bPanel || Mode == Stage::Mode::Dmx ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				[
					SAssignNew(Content, SScrollBox).ScrollBarThickness(FVector2D(5, 5)).OnUserScrolled_Lambda([this](float) { Awake(); })
					+ SScrollBox::Slot().Padding(0, 0, 4, 2)
					[
						SNew(SVerticalBox)
						+ SVerticalBox::Slot().AutoHeight()
						[
							FStageUi::When(In(Stage::Tab::Lights), SAssignNew(Lights, SLightsPanel, InShow).Ui(Ui).Laser(Args._Laser).Tent(Args._Tent).Drums(Args._Drums).Programs(DemoList)
								.OnData_Lambda([this] { SetMode(Stage::Mode::Dmx); }))
						]
						+ SVerticalBox::Slot().AutoHeight()[FStageUi::When(In(Stage::Tab::Scene), SAssignNew(Scene, STimePanel, InSky, Args._Crowd, Args._Animals, InShow, Args._Worms).Ui(Ui))]
						+ SVerticalBox::Slot().AutoHeight()
						[
							FStageUi::When([this] { return Mode == Stage::Mode::Dmx; }, SAssignNew(Fixtures, SFixturesPanel, InData, InShow).Ui(Ui)
								.Incoming(Ui.Switch(LOCTEXT("Incoming", "Incoming data"), [this] { return bIncoming; }, [this](bool bIt) { bIncoming = bIt; }))
								.OnChoose_Lambda([this](int32 Number) { ChooseLight(Number); }).OnLook_Lambda([this] { LookAtLight(); }).OnTyped_Lambda(Typed))
						]
					]
				]
			]
		]
	];
}

/** The small buttons at the bottom left. */
TSharedRef<SWidget> SStageOverlay::Signs()
{
	const auto Gap = FMargin(0, 0, 6, 0);
	const auto Hides = [this] { return bParts || (Show.IsValid() && Show->Parts().HidesAny()) || (Fire.IsValid() && Fire->IsThere() && !(Fire->HasSky() && Fire->HasHeart())); };
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)
		[
			SAssignNew(Low, SVerticalBox).Visibility(EVisibility::SelfHitTestInvisible)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 0, 0, LowGap)
			[
				SNew(SBorder).BorderImage(&Panel).Padding(FMargin(8, 8)).Visibility_Lambda([this] { return bParts ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				[
					Parts()
				]
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 0, 0, LowGap)[Developer()]
		]
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().Padding(Gap)[Frame.Sign(TEXT("full"), LOCTEXT("Full", "Full screen (F)"), [] { ToggleFullScreen(); })]
			+ SHorizontalBox::Slot().AutoWidth().Padding(Gap)[SAssignNew(HelpSign, SBox)[Frame.Sign(TEXT("help"), LOCTEXT("Help", "Help and settings (H)"), [this] { ShowHelp(!bHelp); }, [this] { return bHelp; })]]
			+ SHorizontalBox::Slot().AutoWidth().Padding(Gap)[Frame.Sign(TEXT("pause"), LOCTEXT("Pause", "Pause to save resources (P)"), [this] { TogglePause(); }, [this] { return bPaused; })]
			+ SHorizontalBox::Slot().AutoWidth().Padding(Gap)[Frame.Sign(TEXT("eye"), LOCTEXT("Parts", "Show and hide"), [this] { Open(bParts); }, Hides)]
			+ SHorizontalBox::Slot().AutoWidth()[FStageUi::When([] { return SDevBar::IsOn(); }, Frame.Sign(TEXT("wrench"), LOCTEXT("Dev", "Developer tools"), [this] { Open(bDev); }, [this] { return bDev; }))]
		];
}

float SStageOverlay::AgentsTop() const
{
	const float Its = AgentsHigh ? AgentsHigh() : 0;
	return Its > 0 ? 84 + Lifts() + Its + 8 : 0;
}

float SStageOverlay::Lifts() const { return Low ? float(Low->GetDesiredSize().Y) : 0; }

/** The views with a key, and which one it is. Where the digits play drums, only the name. The list of all of them opens above, without leaving the mode. */
TSharedRef<SWidget> SStageOverlay::Strip()
{
	TArray<FStageUi::FChoice> Digits;
	for (int32 I = 0; Data->bDigits && I < Data->Views.Num(); I++) Digits.Add({FText::AsNumber(I + 1), [this, I] { Go(I); }, [this, I] { return ViewName == Data->Views[I].Name; }, nullptr, FText::FromString(Data->Views[I].Name)});
	const TSharedRef<SWidget> Row = SNew(SBorder).BorderImage(&Panel).Padding(FMargin(4, 3)).Visibility(EVisibility::SelfHitTestInvisible)
	[
		SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth()[Digits.IsEmpty() ? SNullWidget::NullWidget : Frame.Group(Digits)]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(12, 0)[SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Ink).Text_Lambda([this] { return FText::FromString(ViewName); })]
		+ SHorizontalBox::Slot().AutoWidth()[Frame.Act(LOCTEXT("AllViews", "All views"), [this] { Open(bViews); }, nullptr, [this] { return bViews; })]
		+ SHorizontalBox::Slot().AutoWidth()[FStagePlace::IsHome() ? SNullWidget::NullWidget : Frame.Act(LOCTEXT("Home", "Back to Why Not"), [] { FStagePlace::Go(nullptr); })]
	];
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
		[
			SAssignNew(Above, SVerticalBox).Visibility(EVisibility::SelfHitTestInvisible)
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, LowGap)
			[
				SNew(SBorder).BorderImage(&Panel).Padding(FMargin(10, 10, 4, 7)).Visibility_Lambda([this] { return bViews ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				[
					SNew(SBox).WidthOverride(ListWide)[ViewList.ToSharedRef()]
				]
			]
		]
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SAssignNew(ViewsRow, SBox)[Row]];
}

/** Who runs the lights, always. A yellow edge: it waits for a person. */
TSharedRef<SWidget> SStageOverlay::StateLine()
{
	const auto Wrap = [this] { return FMath::Clamp(float(GetTickSpaceGeometry().GetLocalSize().X) - 600, 200.f, 560.f); }; // it ends before the panel begins
	return SAssignNew(Note, SBorder).BorderImage_Lambda([this]() -> const FSlateBrush* { return StateNow.bWaits ? &Asks : &Panel; }).Padding(FMargin(12, 8)).Visibility_Lambda([this] { return StateNow.Text.IsEmpty() ? EVisibility::Collapsed : EVisibility::SelfHitTestInvisible; })
	[
		SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Top).Padding(0, 5, 9, 0)
		[
			SNew(SBox).WidthOverride(8).HeightOverride(8).Visibility(EVisibility::HitTestInvisible)[SNew(SImage).Image(&Dot).ColorAndOpacity_Lambda([this] { return FSlateColor(StateNow.bWaits ? StageStyle::Wait : StageStyle::Good); })]
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[SNew(STextBlock).Visibility(EVisibility::HitTestInvisible).Font(StageStyle::Font(12, true)).WrapTextAt_Lambda(Wrap).ColorAndOpacity(StageStyle::Ink).Text_Lambda([this] { return StateNow.Text; })]
			+ SVerticalBox::Slot().AutoHeight()
			[
				SNew(STextBlock).Font(StageStyle::Font(11)).WrapTextAt_Lambda(Wrap).ColorAndOpacity(StageStyle::Soft).Text_Lambda([this] { return StateNow.More; })
				.Visibility_Lambda([this] { return StateNow.More.IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
			]
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
		[
			SNew(SBox).Padding(FMargin(14, 0, 0, 0)).Visibility_Lambda([this] { return StateNow.bTook ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
			[
				Frame.Act(LOCTEXT("TakeBack", "Take back"), [this] { if (Show.IsValid()) Show->TakeBack(); Asked = 1; })
			]
		]
	];
}

/** Figures of the machine, not to be mistaken for something to press. */
TSharedRef<SWidget> SStageOverlay::Gauges()
{
	return SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth()[Gauge(0, LOCTEXT("Fps", "frames a second"))]
		+ SHorizontalBox::Slot().AutoWidth().Padding(18, 0)[Gauge(1, LOCTEXT("Cpu", "CPU"))]
		+ SHorizontalBox::Slot().AutoWidth()[Gauge(2, LOCTEXT("Gpu", "GPU"))]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Bottom).Padding(18, 0, 0, 2)[SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([this] { return Drawing; })];
}

TSharedRef<SWidget> SStageOverlay::Gauge(int32 Figure, const FText& Name)
{
	return SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Bottom)[SNew(STextBlock).Font(StageStyle::Font(16, true)).ColorAndOpacity(StageStyle::Ink).Text_Lambda([this, Figure] { return Figures[Figure]; })]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Bottom).Padding(5, 0, 0, 2)[SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity(StageStyle::Soft).Text(Name)];
}

SStageOverlay::~SStageOverlay() { UGameViewportClient::OnScreenshotCaptured().Remove(Captured); }

void SStageOverlay::Open(bool& bBar)
{
	const bool bOpen = !bBar;
	bParts = bDev = bViews = false;
	bBar = bOpen;
	bSort |= bViews;
	if (bOpen)
	{
		SetBare(false);
		bHelp = false; // it would lie over the bar
	}
	Awake();
}

void SStageOverlay::ShowHelp(bool bIt)
{
	FStageUi::CloseList(); // one of its own would stay open unseen
	bHelp = bIt;
	if (!bHelp) return;
	SetBare(false);
	bViews = false;
	Awake();
}

// ---- Modes and tabs ----
void SStageOverlay::SetMode(Stage::Mode To)
{
	FStageUi::CloseList();
	SetBare(false);
	Awake();
	if (To != Mode && Lights) Lights->LetGo();
	if (To == Stage::Mode::Planning) // this overlay is not there meanwhile
	{
		Guide->SawPlan();
		if (OnPlan) OnPlan();
		return;
	}
	if (To == Mode) return;
	Mode = To;
	PauseCheck();
	bHelp = bViews = false;
	Content->ScrollToStart();
	if (Fixtures && Mode == Stage::Mode::Dmx) Fixtures->Follow();
}

void SStageOverlay::ShowTab(Stage::Tab To)
{
	SetMode(Stage::Mode::Stage);
	bSortDemos |= To == Stage::Tab::Lights;
	Tab = To;
	bPanel = true;
	bHelp = false; // it would lie over the panel
	Content->ScrollToStart();
	Awake();
}

void SStageOverlay::SetBare(bool bIt)
{
	if (bIt == bBare) return;
	bBare = bIt;
	if (bBare) bHelp = bViews = false;
	else Awake();
}

void SStageOverlay::PauseCheck()
{
	if (Show.IsValid()) Show->Check().Pause(Mode != Stage::Mode::Dmx);
}

bool SStageOverlay::IsDebugging() const { return Mode == Stage::Mode::Stage && Show.IsValid() && Show->bDebugs && Show->Runs().Now() == Stage::Runner::Autopilot; }

bool SStageOverlay::Flies() const { return Flight.IsValid() && Flight->Clock().IsOn(); }

// ---- Favourites ----
TSharedRef<SWidget> SStageOverlay::Starred(EShelf Shelf, const FString& Name, const TSharedRef<SWidget>& Its)
{
	const TSharedRef<SHorizontalBox> Row = SNew(SHorizontalBox);
	const TWeakPtr<SWidget> Around = Row;
	Row->AddSlot().FillWidth(1)[Its];
	Row->AddSlot().AutoWidth()
		[
			SNew(SButton).ButtonStyle(&Look).ContentPadding(FMargin(3, 6)).VAlign(VAlign_Center).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.ToolTip(FStageUi::Hint(FText::Format(LOCTEXT("Star", "Favourite: {0}"), FText::FromString(Name))))
			.OnClicked_Lambda([this, Shelf, Name] { Awake(); Star(Shelf, Name, !IsStarred(Shelf, Name)); return FReply::Handled().SetUserFocus(AsShared()); })
			[
				SNew(SStageStar).Lit_Lambda([this, Shelf, Name] { return IsStarred(Shelf, Name); }).Shows_Lambda([Around] { const TSharedPtr<SWidget> Of = Around.Pin(); return Of && Of->IsHovered(); })
			]
		];
	return Row;
}

void SStageOverlay::Star(EShelf Shelf, const FString& Name, bool bIt)
{
	TArray<FString>& All = Stars[int32(Shelf)];
	if (bIt) All.AddUnique(Name);
	else All.Remove(Name);
	FLastPicked::Keep(Shelf == EShelf::Views ? FLastPicked::ViewStars : FLastPicked::DemoStars, FString::Join(All, TEXT("|")));
}

TSharedRef<SWidget> SStageOverlay::Line(const FText& Name, TFunction<void()> Press, TFunction<bool()> Lit)
{
	return SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SButton).ButtonStyle(&Look).ContentPadding(FMargin(6, 6)).HAlign(HAlign_Left).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.OnClicked_Lambda([this, Press = MoveTemp(Press)] { Press(); return Ui.Done(); })
			[
				SNew(STextBlock).Font(StageStyle::Font(12)).Text(Name).OverflowPolicy(ETextOverflowPolicy::Ellipsis).ColorAndOpacity_Lambda([Lit] { return FSlateColor(Lit() ? StageStyle::On : StageStyle::Ink); })
			]
		]
		+ SOverlay::Slot()[SNew(SStageLitFrame).Visibility_Lambda([Lit] { return Lit() ? EVisibility::HitTestInvisible : EVisibility::Hidden; })]; // over the button, so that nothing moves when it lights up
}

/** In columns, row by row. */
void SStageOverlay::Shelve(SVerticalBox& Into, const TArray<TSharedRef<SWidget>>& All, int32 Columns)
{
	Into.ClearChildren();
	for (int32 I = 0; I < All.Num(); I += Columns)
	{
		const TSharedRef<SHorizontalBox> Row = SNew(SHorizontalBox);
		for (int32 K = 0; K < Columns; K++) Row->AddSlot().FillWidth(1).Padding(K ? 6.f : 0.f, 0, 0, 0)[I + K < All.Num() ? All[I + K] : SNullWidget::NullWidget];
		Into.AddSlot().AutoHeight().Padding(0, 0, 0, 3)[Row];
	}
}

void SStageOverlay::FillViews()
{
	const int32 Keys = Data->Views.Num(), Count = Keys + Data->MoreViews.Num();
	TArray<TSharedRef<SWidget>> All;
	for (const bool bStars : {true, false})
		for (int32 I = 0; I < Count; I++)
		{
			const FStageView* View = I < Keys ? &Data->Views[I] : &Data->MoreViews[I - Keys];
			if (IsStarred(EShelf::Views, View->Name) != bStars) continue;
			const FText Name = FText::FromString(View->Name), Words = I < Keys && Data->bDigits ? FText::Format(LOCTEXT("View", "{0}  {1}"), FText::AsNumber(I + 1), Name) : Name;
			All.Add(Starred(EShelf::Views, View->Name, Line(Words, [this, View] { LookFrom(*View); }, [this, View] { return ViewName == View->Name; })));
		}
	Shelve(*ViewList, All, 3); // with four, "Runners' mountain" does not fit
}

void SStageOverlay::FillDemos()
{
	if (!Show.IsValid()) return;
	const TArray<FText>& Names = Show->Demos();
	TArray<TSharedRef<SWidget>> All;
	for (const bool bStars : {true, false})
		for (int32 I = 0; I < Names.Num(); I++)
		{
			const FString Name = Names[I].ToString();
			if (IsStarred(EShelf::Demos, Name) == bStars) All.Add(Starred(EShelf::Demos, Name, Line(Names[I], [this, I] { PlayDemo(I); }, [this, I] { return Show.IsValid() && Show->Picked() == I; })));
		}
	Shelve(*DemoList, All, 2);
}

// ---- Light demos ----
void SStageOverlay::ListDemos()
{
	if (DemoList->NumSlots() || !Show.IsValid()) return;
	const TArray<FText>& Names = Show->Demos();
	if (Names.IsEmpty()) return;
	FString Given;
	const FString Before = FParse::Value(FCommandLine::Get(), TEXT("StageDemo="), Given) ? FString() : FLastPicked::Read(FLastPicked::Demo); // here, because the names were not there before
	const int32 Last = Names.IndexOfByPredicate([&Before](const FText& Name) { return Name.ToString() == Before; });
	if (Last >= 0 && Show->Picks() == PicksAtStart) Show->Pick(Last);
	FillDemos();
}

void SStageOverlay::StepDemo(int32 By)
{
	const int32 Count = Show.IsValid() ? Show->Demos().Num() : 0;
	if (Count) PlayDemo((FMath::Max(Show->Picked(), 0) + By + Count) % Count);
}

void SStageOverlay::PlayDemo(int32 Demo)
{
	GoOn();
	if (!Show.IsValid()) return;
	Show->Pick(Demo);
	if (Show->Demos().IsValidIndex(Demo)) FLastPicked::Keep(FLastPicked::Demo, Show->Demos()[Demo].ToString());
}

// ---- Time of day ----
void SStageOverlay::ChangeTime(double Hours)
{
	Awake();
	GoOn();
	if (Hours != 0 && Sky.IsValid()) Sky->SetHour(Sky->Hour() + Hours);
}

// ---- The opening ----
void SStageOverlay::WaitForOpening()
{
	bGuideAfter = Guide->IsOn() || SStageGuide::IsNew();
	Guide->End(false);
}

void SStageOverlay::Greet()
{
	if (!SStageGuide::IsNew() || FParse::Param(FCommandLine::Get(), TEXT("StageResume"))) return; // nobody is there after an agent has restarted the app
	if (Opening.IsValid() && Opening->IsOn()) WaitForOpening();
	else Guide->Go(0);
}

void SStageOverlay::ShowGuide(int32 Step)
{
	ClearView();
	if (Flight.IsValid() && Flight->Clock().IsOn()) Flight->Stop();
	Guide->Go(Step);
}

void SStageOverlay::WatchOpening()
{
	const bool bNow = Opening.IsValid() && Opening->IsOn();
	if (bNow != bOpens)
	{
		bOpens = bNow;
		if (bOpens)
		{
			if (Opening->Arrives() && !Data->Views.IsEmpty()) ViewName = Data->Views[0].Name;
		}
		else
		{
			Awake();
			if (bGuideAfter && Opening.IsValid() && Opening->HasSettled()) Guide->Go(0);
			bGuideAfter = false;
		}
	}
	if (bOpens) Idle = HideAfter + .5;
}

void SStageOverlay::Uncover(float Seconds)
{
	static constexpr int32 FirstFrames = 5;   // they take longest
	static constexpr double LongestWait = 10; // seconds. Whatever is wrong shows then
	static constexpr float FadesIn = .6f;     // seconds
	if (There < 0)
	{
		Drawn++;
		Waited += Seconds;
		const bool bLit = !Show.IsValid() || !Problem.IsEmpty() || Show->Picked() < 0 || Show->IsDrawn() || Show->IsFromOutside();
		if ((!bLit || Drawn <= FirstFrames) && Waited < LongestWait) return;
		There = FPlatformTime::Seconds() - GStartTime;
	}
	if (Cover > 0) Cover = FMath::Max(0.f, Cover - FMath::Min(Seconds, .1f) / FadesIn);
	else if (Stage::StartPicture()) Stage::LetGoOfStartPicture(); // a frame later, when nothing draws it any more
}

bool SStageOverlay::SkipOpening()
{
	if (!Opening.IsValid() || !Opening->IsOn()) return false;
	Opening->End();
	SkippedAt = FPlatformTime::Seconds();
	return true;
}

// ---- Demo flight ----
void SStageOverlay::ClearView()
{
	Awake();
	GoOn();
	bHelp = bViews = false;
}

// ---- Pause ----
void SStageOverlay::TogglePause()
{
	UGameViewportClient* View = GEngine->GameViewport;
	if (!View) return;
	if (bPaused)
	{
		bPaused = false;
		View->bDisableWorldRendering = false;
		if (Show.IsValid()) Show->Pause(false);
		return;
	}
	if (Captured.IsValid()) return; // the picture is on its way
	Captured = UGameViewportClient::OnScreenshotCaptured().AddSP(this, &SStageOverlay::Freeze);
	FScreenshotRequest::RequestScreenshot(false);
}

/** Keeps the last picture in grey and stops drawing the world. */
void SStageOverlay::Freeze(int32 Width, int32 Height, const TArray<FColor>& Picture)
{
	UGameViewportClient::OnScreenshotCaptured().Remove(Captured);
	Captured.Reset();
	if (Picture.Num() != Width * Height || !Picture.Num()) return;
	TArray64<uint8> Grey;
	Grey.SetNumUninitialized(Picture.Num() * 4);
	for (int32 I = 0; I < Picture.Num(); I++)
	{
		const FColor& P = Picture[I];
		Grey[I * 4] = Grey[I * 4 + 1] = Grey[I * 4 + 2] = uint8((P.R * 54 + P.G * 183 + P.B * 19) >> 8);
		Grey[I * 4 + 3] = 255;
	}
	Still.Reset(UTexture2D::CreateTransient(Width, Height, PF_B8G8R8A8, NAME_None, Grey));
	Still->SRGB = true;
	Still->UpdateResource();
	StillBrush.SetResourceObject(Still.Get());
	StillBrush.ImageSize = FVector2D(Width, Height);
	StillBrush.DrawAs = ESlateBrushDrawType::Image;
	bPaused = true;
	bHelp = false; // it would cover the message
	if (Show.IsValid()) Show->Pause(true);
	if (Camera.IsValid()) Camera->Walk = FVector::ZeroVector;
	GEngine->GameViewport->bDisableWorldRendering = true;
}

// ---- Show and hide ----
TSharedRef<SWidget> SStageOverlay::Check(const FText& Words, const TArray<FHideable>& Its, bool bHead)
{
	const auto State = [Its]
	{
		int32 Shown = 0;
		for (const FHideable& One : Its) Shown += One.Is();
		return Shown == Its.Num() ? ECheckBoxState::Checked : Shown ? ECheckBoxState::Undetermined : ECheckBoxState::Unchecked;
	};
	const auto Can = [Its] { return Its.ContainsByPredicate([](const FHideable& One) { return !One.Gone || !One.Gone(); }); };
	return SNew(SButton).ButtonStyle(&Plain).ContentPadding(FMargin(7, 6)).HAlign(HAlign_Left).IsFocusable(false).Cursor(EMouseCursor::Hand).IsEnabled_Lambda(Can)
		.OnClicked_Lambda([this, Its, State]
		{
			Awake();
			GoOn();
			const bool bShow = State() != ECheckBoxState::Checked;
			for (const FHideable& One : Its)
				if (One.Is() != bShow) One.Show(bShow);
			return FReply::Handled().SetUserFocus(AsShared());
		})
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 7, 0)[SNew(SStageCheck).State_Lambda(State)]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
			[
				SNew(STextBlock).Font(StageStyle::Font(12, bHead)).Text(Words).ColorAndOpacity_Lambda([State] { return FSlateColor(State() == ECheckBoxState::Unchecked ? StageStyle::Soft : StageStyle::Ink); })
			]
		];
}

TSharedRef<SWidget> SStageOverlay::CheckGroup(const FString& Name, const TArray<FHideable>& Its)
{
	const int32 Rows = Its.Num() > 3 ? (Its.Num() + 1) / 2 : Its.Num(); // a long group has two columns, so that the bar stays low
	const TSharedRef<SGridPanel> Below = SNew(SGridPanel);
	for (int32 I = 0; I < Its.Num(); I++) Below->AddSlot(I / Rows, I % Rows)[Check(FText::FromString(Its[I].Name), {Its[I]})];
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)[Check(FText::FromString(Name), Its, true)]
		+ SVerticalBox::Slot().AutoHeight().Padding(16, 0, 0, 0)[Below];
}

TSharedRef<SWidget> SStageOverlay::Parts()
{
	const TSharedRef<SHorizontalBox> Row = SNew(SHorizontalBox);
	const auto Add = [this, &Row](const FString& Group, const TArray<FHideable>& Some)
	{
		if (!Some.IsEmpty()) Row->AddSlot().AutoWidth().Padding(0, 0, 10, 0)[CheckGroup(Group, Some)];
	};
	FString Name;
	TArray<FHideable> Its;
	for (int32 I = 0; Show.IsValid() && I < Show->Parts().Num(); I++) // the parts of a group follow each other
	{
		if (Show->Parts().Group(I) != Name)
		{
			Add(Name, Its);
			Its.Reset();
			Name = Show->Parts().Group(I);
		}
		Its.Add({Show->Parts().Name(I), [this, I] { return Show.IsValid() && !Show->Parts().IsHidden(I); }, [this, I](bool bIt) { if (Show.IsValid()) Show->Parts().Hide(I, !bIt); }, [this, I] { return Show.IsValid() && Show->Parts().IsGone(I); }});
	}
	Add(Name, Its);
	if (Fire.IsValid() && Fire->IsThere())
		Add(LOCTEXT("Fire", "Fire").ToString(), {
			{LOCTEXT("FireSky", "Symbols in the sky").ToString(), [this] { return Fire.IsValid() && Fire->HasSky(); }, [this](bool bIt) { if (Fire.IsValid()) Fire->ShowSky(bIt); }},
			{LOCTEXT("FireHeart", "Heart on the playa").ToString(), [this] { return Fire.IsValid() && Fire->HasHeart(); }, [this](bool bIt) { if (Fire.IsValid()) Fire->ShowHeart(bIt); }}});
	return Row;
}

// ---- Developer mode ----
void SStageOverlay::BeDeveloper(bool bIt)
{
	SDevBar::Turn(bIt);
	Awake();
	if (bIt) return;
	bDev = bSpeed = false; // nothing of it stays on the picture. A log goes on, because somebody may need it
	if (Show.IsValid())
	{
		Show->bDebugs = false;
		Show->UseSaved(false);
	}
	if (Lyrics.IsValid()) Lyrics->Turn(false);
}

void SStageOverlay::StartOver()
{
	BeDeveloper(false);
	for (int32 I = 0; Show.IsValid() && I < Show->Parts().Num(); I++) Show->Parts().Hide(I, false);
	if (Fire.IsValid() && Fire->IsThere())
	{
		Fire->ShowSky(true);
		Fire->ShowHeart(true);
	}
	if (Show.IsValid()) Show->Look().Wear(0);
	for (TArray<FString>& Some : Stars) Some.Reset();
	bSort = bSortDemos = true;
	ClearView();
	bParts = bViews = false;
	ShowTab(Stage::Tab::Lights);
	if (Show.IsValid() && !Show->Demos().IsEmpty()) Show->Pick(FMath::Min(1, Show->Demos().Num() - 1)); // as AStageShow begins
	SStageGuide::Rest(false);
	FStagePlace::Open(false);
	FLastPicked::Forget(); // last, because all this has been written down as if a hand had done it
	if (!FStagePlace::IsHome())
	{
		FStagePlace::Go(nullptr); // the first time begins at Why Not, with the arrival
		return;
	}
	if (Opening.IsValid()) Opening->Play(true);
	Greet();
}

TSharedRef<SWidget> SStageOverlay::Developer()
{
	TArray<SDevBar::FSwitch> Switches = {
		{LOCTEXT("DevDebug", "Debug view, in Autopilot (X)"), [this] { return Show.IsValid() && Show->bDebugs; }, [this](bool bIt) { if (Show.IsValid()) Show->bDebugs = bIt; }},
		{LOCTEXT("DevSpeed", "Speed"), [this] { return bSpeed; }, [this](bool bIt) { bSpeed = bIt; }},
		{LOCTEXT("DevLog", "Log of slow frames"), [this] { return DropLog.IsOn(); }, [this](bool) { ToggleLog(); }},
		{LOCTEXT("DevAgents", "Agents may control the app"), [this] { return HasAgents && HasAgents(); }, [this](bool) { if (OnControl) OnControl(); }},
		{LOCTEXT("DevShader", "One shader for all LEDs"), [] { return FLedLight::IsOn(); }, [](bool bIt) { FLedLight::TurnOn(bIt); }}};
	if (AStageLyrics::IsHere()) Switches.Add({LOCTEXT("DevLyrics", "Lyrics from Spotify in the sky"), [this] { return Lyrics.IsValid() && Lyrics->IsOn(); }, [this](bool bIt) { if (Lyrics.IsValid()) Lyrics->Turn(bIt); }});
	if (AStageLyrics::IsHere()) Switches.Add({LOCTEXT("DevSaved", "Chapters from rekordbox for songs in Spotify"), [this] { return Show.IsValid() && Show->UsesSaved(); }, [this](bool bIt) { if (Show.IsValid()) Show->UseSaved(bIt); }});
	TArray<SDevBar::FAct> Acts;
	if (FStagePlace::IsHome()) // they are about Why Not
		Acts = {
			{LOCTEXT("DevArrive", "Play the arrival"), [this] { PlayOpening(true); }},
			{LOCTEXT("DevLights", "Play the lights coming on"), [this] { PlayOpening(false); }}};
	return SNew(SDevBar).Visibility_Lambda([this] { return bDev && SDevBar::IsOn() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
		.Button_Lambda([this](const TAttribute<FText>& Words, TFunction<void()> Press, TFunction<bool()> Lit) { return Frame.Act(Words, MoveTemp(Press), nullptr, MoveTemp(Lit)); })
		.Check_Lambda([this](const SDevBar::FSwitch& One) { return Check(One.Name, {FHideable{One.Name.ToString(), One.Is, One.Turn}}); })
		.Switches(MoveTemp(Switches))
		.Says_Lambda([this]
		{
			const FText Sung = Lyrics.IsValid() && Lyrics->IsOn() ? FText::Format(LOCTEXT("LyricsNow", "Lyrics: {0}"), FText::FromString(Lyrics->State())) : FText();
			const FText Led = Show.IsValid() && Show->UsesSaved() ? FText::Format(LOCTEXT("SavedNow", "Chapters: {0}"), FText::FromString(Show->SavedState())) : FText();
			return Sung.IsEmpty() ? Led : Led.IsEmpty() ? Sung : FText::Format(LOCTEXT("BothNow", "{0}\n{1}"), Sung, Led);
		})
		.Acts(MoveTemp(Acts))
		.OnForget_Lambda([this] { StartOver(); });
}

void SStageOverlay::PlayOpening(bool bArrive)
{
	ClearView();
	if (!Opening.IsValid()) return;
	const FString Wrong = Opening->Play(bArrive);
	if (!Wrong.IsEmpty()) UE_LOG(LogTemp, Display, TEXT("The opening does not play: %s"), *Wrong);
}

TSharedRef<SWidget> SStageOverlay::News()
{
	return SAssignNew(NewsBox, SBorder).BorderImage(&Panel).Padding(FMargin(14, 9))
		.Visibility_Lambda([this] { return Update && Update->IsToSay() && Clear > 0 ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 14, 0)
			[
				SNew(STextBlock).Font(StageStyle::Font(12, true)).ColorAndOpacity(StageStyle::On)
				.Text_Lambda([this] { return FText::Format(LOCTEXT("Newer", "{0} is available"), FText::FromString(Update ? Update->Newer() : FString())); })
			]
			+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Frame.Act(TAttribute<FText>::CreateLambda([this] { return Update ? Update->GoWords() : FText(); }), [this] { if (Update && Update->CanReplace()) Update->Go(); else FStageUpdate::Open(FStageUpdate::File()); })]
			+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Frame.Act(LOCTEXT("WhatIsNew", "What is new"), [] { FStageUpdate::Open(FStageUpdate::Page()); })]
			+ SHorizontalBox::Slot().AutoWidth()[Frame.Act(LOCTEXT("NotNow", "Not now"), [this] { if (Update) Update->PutOff(); })]
		];
}

bool SStageOverlay::AsksUsage() const
{
	return Usage && Usage->IsToAsk() && Clear > 0 && !bHelp && !bPaused && !bOpens && !Flies() && !Guide->IsOn() && !IsShowRunning() && !(Update && Update->IsToSay());
}

TSharedRef<SWidget> SStageOverlay::UsageQuestion()
{
	return SAssignNew(UsageBox, SBorder).BorderImage(&Panel).Padding(FMargin(14, 11))
		.Visibility_Lambda([this] { return AsksUsage() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[SNew(STextBlock).Font(StageStyle::Font(13, true)).Text(LOCTEXT("UsageAsk", "May the app send usage numbers?"))]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 5, 0, 10)
			[
				SNew(STextBlock).Font(StageStyle::Font(12)).WrapTextAt(400)
				.Text(LOCTEXT("UsageWhat", "Which modes, themes and kinds of light are used, how fast the app runs, and on what kind of computer: system, memory and graphics chip. No names, songs or files. The help (H) has a switch for it."))
			]
			+ SVerticalBox::Slot().AutoHeight()
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Frame.Act(LOCTEXT("UsageYes", "Yes"), [this] { if (Usage) Usage->Say(true); })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Frame.Act(LOCTEXT("UsageNo", "No"), [this] { if (Usage) Usage->Say(false); })]
				+ SHorizontalBox::Slot().AutoWidth()[Frame.Act(LOCTEXT("UsageMore", "What is sent"), [] { FStageUpdate::Open(TEXT("https://github.com/trueter/stage-simulator/blob/main/docs/usage.md")); })]
			]
		];
}

// ---- Fixtures ----
void SStageOverlay::ChooseLight(int32 Number)
{
	Awake();
	GoOn();
	if (!Show.IsValid()) return;
	Show->Check().Choose(Number);
	Fixtures->Follow();
}

void SStageOverlay::LookAtLight()
{
	const int32 Its = Show.IsValid() ? Show->Check().Light() : -1;
	if (!Data->Along.IsValidIndex(Its) || !Camera.IsValid()) return;
	Awake();
	GoOn();
	const TArray<FVector>& Corners = Data->Along[Its];
	FVector Middle = FVector::ZeroVector;
	for (const FVector& Place : Corners) Middle += Place / Corners.Num();
	double Away = 120; // centimetres, as on the page
	for (const FVector& Place : Corners) Away = FMath::Max(Away, FVector::Dist(Place, Middle) * 1.5);
	Camera->LookAt(Middle, Away);
}

int32 SStageOverlay::LightAt(const FGeometry& Geometry, const FVector2D& Screen) const
{
	if (!Camera.IsValid()) return -1;
	const FVector2D Window(Geometry.GetLocalSize()), Hand = FVector2D(Geometry.AbsoluteToLocal(Screen)) - Window / 2;
	int32 Best = -1;
	TArray<int32> Groups; // the part of the stage that each light belongs to
	for (const Stage::Fixture& F : Data->Fixtures) Groups.Add(Show.IsValid() ? Show->Parts().Find(UTF8_TO_TCHAR(F.Group.c_str())) : -1);
	double Shortest = LightWithin;
	for (int32 I = 0; I < Data->Along.Num(); I++)
	{
		if (Show.IsValid() && (Show->Parts().IsHidden(Groups[I]) || Show->Parts().IsGone(Groups[I]))) continue;
		const TArray<FVector>& Corners = Data->Along[I];
		for (int32 K = 0; K < FMath::Max(1, Corners.Num() - 1); K++)
		{
			FVector2D A, B;
			if (!Camera->Sees(Corners[K], A) || !Camera->Sees(Corners[FMath::Min(K + 1, Corners.Num() - 1)], B)) continue;
			A *= Window.Y;
			B *= Window.Y;
			const FVector2D Way = B - A;
			const double Part = Way.IsNearlyZero() ? 0 : FMath::Clamp(FVector2D::DotProduct(Hand - A, Way) / Way.SizeSquared(), 0., 1.);
			const double Off = FVector2D::Distance(A + Way * Part, Hand);
			if (Off >= Shortest) continue;
			Shortest = Off;
			Best = I;
		}
	}
	return Best;
}

int32 SStageOverlay::DrumAt(const FGeometry& Geometry, const FVector2D& Screen) const
{
	if (!Camera.IsValid() || !Drums.IsValid() || Drums->Num() == 0 || (Show.IsValid() && Show->Parts().IsHidden(Show->Parts().Find(TEXT("Drums")))) || Mode != Stage::Mode::Stage) return -1; // in DMX a click chooses the light on it
	const FVector2D Window(Geometry.GetLocalSize()), Hand = FVector2D(Geometry.AbsoluteToLocal(Screen)) - Window / 2;
	int32 Best = -1;
	double Nearest = 1.3; // a little beyond its edge
	for (int32 I = 0; I < Drums->Num(); I++)
	{
		const FStagePad& Pad = Data->Pads[I];
		FVector2D Middle, East, South;
		if (!Camera->Sees(Pad.At, Middle) || !Camera->Sees(Pad.At + FVector(Pad.Radius, 0, 0), East) || !Camera->Sees(Pad.At + FVector(0, Pad.Radius, 0), South)) continue;
		const FVector2D A = (East - Middle) * Window.Y, B = (South - Middle) * Window.Y, To = Hand - Middle * Window.Y; // it lies flat, so that it looks like a slanted ellipse
		const double Area = FVector2D::CrossProduct(A, B);
		const double Seen = FMath::Abs(Area) > 1 ? (FMath::Square(FVector2D::CrossProduct(To, B)) + FMath::Square(FVector2D::CrossProduct(A, To))) / FMath::Square(Area) : 1e9;
		const double Off = FMath::Min(Seen, To.SizeSquared() / FMath::Square(LightWithin / 2)); // one that is far away can still be hit
		if (Off >= Nearest) continue;
		Nearest = Off;
		Best = I;
	}
	return Best;
}

TSharedRef<SWidget> SStageOverlay::Tag()
{
	const auto Its = [this] { return Show.IsValid() ? Show->Check().Its() : nullptr; };
	return SNew(SBorder).BorderImage(&Panel).Padding(FMargin(14, 9)).Visibility_Lambda([this, Its] { return Its() && Mode != Stage::Mode::Dmx ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
	[
		SNew(SBox).MaxDesiredWidth(420)
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[SNew(STextBlock).Font(StageStyle::Font(13, true)).Text_Lambda([Its] { const Stage::Fixture* F = Its(); return F ? FText::FromString(UTF8_TO_TCHAR(F->Name.c_str())) : FText(); })]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 8)
			[
				SNew(STextBlock).Font(StageStyle::Font(12)).WrapTextAt(390).Text_Lambda([Its]
				{
					const Stage::Fixture* F = Its();
					return F ? FText::FromString(FString::Printf(TEXT("%s. Suggested address: %s."), UTF8_TO_TCHAR(F->About.c_str()), UTF8_TO_TCHAR(F->Address.c_str()))) : FText();
				})
			]
			+ SVerticalBox::Slot().AutoHeight()
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Frame.Act(LOCTEXT("CheckLight", "Check it in DMX"), [this] { SetMode(Stage::Mode::Dmx); }, TEXT("dmx"))]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)
				[
					SNew(SBox).Visibility_Lambda([this] { return Show.IsValid() && Show->Check().IsOn() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
					[
						Ui.Act(TAttribute<FText>::CreateLambda([this] { return Show.IsValid() ? Show->CheckSays() : FText(); }), [this] { if (Show.IsValid()) Show->Check().End(); }, TEXT("x"), [] { return true; })
					]
				]
				+ SHorizontalBox::Slot().AutoWidth()[Frame.Act(LOCTEXT("ClearLight", "Clear"), [this] { ChooseLight(-1); })]
			]
		]
	];
}

bool SStageOverlay::IsShowRunning() const { return Show.IsValid() && (Show->IsFromOutside() || Show->IsPlayedLive()); }

TSharedRef<SWidget> SStageOverlay::Help()
{
	const TSharedRef<SVerticalBox> Lines = SNew(SVerticalBox);
	Lines->AddSlot().AutoHeight().Padding(0, 0, 0, 14)[SNew(STextBlock).Visibility(EVisibility::HitTestInvisible).Font(StageStyle::Font(18, true)).Text(LOCTEXT("Title", "Help and settings"))];
	const TPair<FText, FText> Rows[] = {
		{LOCTEXT("Turn", "Drag"), LOCTEXT("TurnWhat", "Turn round the stage")},
		{LOCTEXT("Zoom", "Two fingers up or down, pinch, or the mouse wheel"), LOCTEXT("ZoomWhat", "Closer or further away")},
		{LOCTEXT("Move", "Shift and drag, or drag with the right button"), LOCTEXT("MoveWhat", "Move sideways, up and down")},
		{PLATFORM_MAC ? LOCTEXT("Around", "Option and drag") : LOCTEXT("AroundAlt", "Alt and drag"), LOCTEXT("AroundWhat", "Look around from where you stand")},
		{LOCTEXT("Walk", "Arrow keys or W A S D, and Q E"), LOCTEXT("WalkWhat", "Walk, and go down or up")},
		{LOCTEXT("Keys", "1 to 9"), LOCTEXT("KeysWhat", "Fly to a view. All views has more of them")},
		{LOCTEXT("Back", "0 or a double-click"), LOCTEXT("BackWhat", "Back to the first view")},
		{LOCTEXT("Screen", "F"), LOCTEXT("ScreenWhat", "Full screen and back")},
		{LOCTEXT("DemoKeys", "N and B"), LOCTEXT("DemoWhat", "Next light program, and the one before")},
		{LOCTEXT("LightsKey", "M"), LOCTEXT("LightsWhat", "Lights, and who runs them")},
		{LOCTEXT("LiveKeys", "J, U, I and X"), LOCTEXT("LiveWhat", "In Live and Autopilot: tap the beat, build, drop, debug view")},
		{LOCTEXT("LiveShiftKeys", "Shift and 1 to 4, 0, Q W E R"), LOCTEXT("LiveShiftWhat", "In Live and Autopilot: levels, safe light, accents")},
		{LOCTEXT("FlightKey", "Space"), LOCTEXT("FlightWhat", "The demo flight through a whole day. Again: it stands still, or goes on")},
		{LOCTEXT("LaserKey", "L"), LOCTEXT("LaserWhat", "The laser, in Live and Demo: patterns, colours, on and off")},
		{LOCTEXT("TimeKeys", "T, comma and full stop"), LOCTEXT("TimeWhat", "Time of day, a little earlier, a little later")},
		{PLATFORM_MAC ? LOCTEXT("ModeKeysMac", "Command and 1, 2 or 3") : LOCTEXT("ModeKeys", "Control and 1, 2 or 3"), LOCTEXT("ModeWhat", "The three modes: Stage, Planning with the measured drawing, and DMX")},
		{LOCTEXT("PauseKey", "P"), LOCTEXT("PauseWhat", "Pause the scene to save resources, and go on")},
		{LOCTEXT("DevKeys", "Control and D"), LOCTEXT("DevWhat", "Developer mode, for the keys with Control below, X and more tools")},
		{LOCTEXT("SpeedKeys", "Control and R"), LOCTEXT("SpeedWhat", "Show or hide the speed: frames a second, CPU and GPU")},
		{LOCTEXT("LogKeys", "Control and G"), LOCTEXT("LogWhat", "Start or end a log of slow frames")},
		{LOCTEXT("ControlKeys", "Control and K"), LOCTEXT("ControlWhat", "Let agents on this computer control the app, or stop that")},
		{LOCTEXT("ShaderKeys", "Control and L"), LOCTEXT("ShaderWhat", "One shader for all LEDs, or Unreal's own lights")},
		{LOCTEXT("LyricsKeys", "Control and comma or full stop"), AStageLyrics::IsHere() ? LOCTEXT("LyricsWhat", "The lyrics in the sky a quarter of a second earlier or later, for this song") : FText()},
		{LOCTEXT("BareKey", "Z"), LOCTEXT("BareWhat", "Hide everything but the picture. Z or Escape brings it back")},
		{LOCTEXT("Again", "H"), LOCTEXT("AgainWhat", "Show or hide this help and the settings")},
	};
	const bool bHome = FStagePlace::IsHome(), bDrums = Drums.IsValid() && Drums->Num() > 0;
	TArray<FText> Without; // keys that do nothing at this stage
	if (!Data->bDigits) Without.Add(LOCTEXT("Keys", "1 to 9"));
	if (!bHome) Without.Append({LOCTEXT("LiveKeys", "J, U, I and X"), LOCTEXT("LiveShiftKeys", "Shift and 1 to 4, 0, Q W E R"), LOCTEXT("LaserKey", "L"), LOCTEXT("LyricsKeys", "Control and comma or full stop")});
	const FText ModeKeys = PLATFORM_MAC ? LOCTEXT("ModeKeysMac", "Command and 1, 2 or 3") : LOCTEXT("ModeKeys", "Control and 1, 2 or 3");
	const TSharedRef<SGridPanel> Table = SNew(SGridPanel); // as wide as its longest words, whatever the size of the window makes of the letters
	for (int32 I = 0; I < UE_ARRAY_COUNT(Rows); I++)
	{
		if (Rows[I].Value.IsEmpty() || Without.ContainsByPredicate([&Rows, I](const FText& One) { return One.EqualTo(Rows[I].Key); })) continue; // this version or this stage does not have it
		const bool bTwo = !bHome && Rows[I].Key.EqualTo(ModeKeys);
		Table->AddSlot(0, I).Padding(0, 4, 24, 4)[SNew(STextBlock).Font(StageStyle::Font(13, true)).Text(bTwo ? (PLATFORM_MAC ? LOCTEXT("TwoModesMac", "Command and 1 or 3") : LOCTEXT("TwoModes", "Control and 1 or 3")) : Rows[I].Key)];
		Table->AddSlot(1, I).Padding(0, 4)[SNew(STextBlock).Font(StageStyle::Font(13)).Text(bTwo ? LOCTEXT("TwoModesWhat", "The two modes: Stage and DMX") : Rows[I].Value)];
	}
	if (bDrums)
	{
		Table->AddSlot(0, UE_ARRAY_COUNT(Rows)).Padding(0, 4, 24, 4)[SNew(STextBlock).Font(StageStyle::Font(13, true)).Text(FText::Format(LOCTEXT("DrumKeys", "1 to {0}"), Drums->Num()))];
		Table->AddSlot(1, UE_ARRAY_COUNT(Rows)).Padding(0, 4)[SNew(STextBlock).Font(StageStyle::Font(13)).Text(LOCTEXT("DrumWhat", "Play the drums. A click on one does the same"))];
	}
	Table->SetVisibility(EVisibility::HitTestInvisible);
	Lines->AddSlot().AutoHeight()[Table];
	Lines->SetVisibility(EVisibility::SelfHitTestInvisible);
	if (Show.IsValid()) Lines->AddSlot().AutoHeight().HAlign(HAlign_Left).Padding(0, 12, 0, 0)[SNew(SBox).WidthOverride(FStageUi::Wide)[SNew(SLooksPanel, Show.Get()).Ui(Ui).Piece(SLooksPanel::EPiece::Flashes)]];
	const TSharedRef<SHorizontalBox> Last = SNew(SHorizontalBox).Visibility(EVisibility::SelfHitTestInvisible);
	Lines->AddSlot().AutoHeight().HAlign(HAlign_Left).Padding(0, 12, 0, 0)[Last];
	if (bHome) Last->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 20, 0)[Ui.Act(LOCTEXT("ShowGuide", "Show the guide"), [this] { ShowGuide(); })];
	Last->AddSlot().AutoWidth().VAlign(VAlign_Center)[Check(LOCTEXT("DevSwitch", "Developer mode"), {FHideable{FString(), [] { return SDevBar::IsOn(); }, [this](bool bIt) { BeDeveloper(bIt); }}})];
	if (Usage && Usage->IsThere()) Last->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(14, 0, 0, 0)[Check(LOCTEXT("UsageSwitch", "Send usage numbers"), {FHideable{FString(), [this] { return Usage->IsOn(); }, [this](bool bIt) { Usage->Say(bIt); }}})];
	return SNew(SBorder).BorderImage(&Panel).Padding(FMargin(28, 22)).ColorAndOpacity(StageStyle::Ink)
		.Visibility_Lambda([this] { return bHelp ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[Lines]; // the hand goes through it to the stage, except for what can be set
}

void SStageOverlay::Tick(const FGeometry& Geometry, const double Now, const float Seconds)
{
	SCompoundWidget::Tick(Geometry, Now, Seconds);
	const bool bDebugs = IsDebugging();
	if (bDebugs && !bDebugged) bHelp = false; // also when an agent opens it
	bDebugged = bDebugs;
	if (Lights && Lights->IsHolding()) // also with a hand that does not move. But only for as long as there can be a hand
	{
		if (bBare || bPaused || !FSlateApplication::Get().IsActive() || !Show.IsValid() || Show->Runs().Now() != Stage::Runner::Live) Lights->LetGo();
		else Awake();
	}
	Idle = bHelp || (Guide->IsOn() && !Guide->Covered()) ? 0 : Idle + Seconds;
	WatchOpening();
	Uncover(Seconds);
	const float Rested = float(FMath::Clamp(HideAfter + .5 - Idle, 0., .5) * 2);
	Clear = bBare ? 0.f : Rested;
	Corner->SetRenderOpacity(Clear);
	Bar->SetRenderOpacity(Clear);
	NewsBox->SetRenderOpacity(Clear);
	UsageBox->SetRenderOpacity(Clear);
	Notes->SetVisibility(bBare ? EVisibility::Collapsed : EVisibility::SelfHitTestInvisible);
	Note->SetRenderOpacity(StateNow.bWaits ? 1 : Clear); // stays while something is missing
	if (const bool bNone = Clear <= 0; bNone != bGone)
	{
		bGone = bNone;
		if (bGone)
		{
			FStageUi::CloseList();
			if ((Lights && Lights->IsTyping()) || (Fixtures && Fixtures->IsTyping())) FSlateApplication::Get().SetKeyboardFocus(AsShared()); // nobody types into a field that does not show
			CornerWas = Corner->GetVisibility();
			BarWas = Bar->GetVisibility();
		}
		Corner->SetVisibility(bGone ? EVisibility::HitTestInvisible : CornerWas); // nobody can press what does not show, and it does not turn the pointer into a hand
		Bar->SetVisibility(bGone ? EVisibility::HitTestInvisible : BarWas);
		AskPointer = 3;
	}
	if (const bool bNone = Rested <= 0; bNone != bRests)
	{
		bRests = bNone;
		AskPointer = 3;
	}
	if (AskPointer > 0) // Slate itself asks for the pointer only when the mouse moves. Not at once, because during a tick it does not know what lies under it
	{
		AskPointer--;
		FSlateApplication::Get().OnCursorSet();
	}
	Measure(Now);
	LogShown = FMath::Max(0., LogShown - Seconds);
	Log();
	if (Flight.IsValid() && Flight->Clock().IsFollowing()) ViewName = TEXT("Demo flight");
	else if (Worms.IsValid() && Worms->Leads()) ViewName = TEXT("Dune");
	else if (ViewName == TEXT("Dune") && !(Worms.IsValid() && Worms->IsOn())) ViewName.Empty(); // the worms are gone
	if (bSort) // not where the button was pressed, which goes away with this
	{
		bSort = false;
		FillViews();
	}
	if (bSortDemos)
	{
		bSortDemos = false;
		FillDemos();
	}
	if (FStagePlace::IsLeaving())
	{
		StateNow = {FText::Format(LOCTEXT("Goes", "Going to {0} ..."), FText::FromString(FStagePlace::NameNext())), FText(), false, false};
		return;
	}
	Asked += Seconds;
	if (Asked < .5) return;
	Asked = 0;
	ListDemos();
	if (!Problem.IsEmpty()) StateNow = {FText::FromString(Problem), FText(), true, false};
	else if (Show.IsValid()) StateNow = Show->State(FlightWords());
}

FText SStageOverlay::FlightWords() const { return Flies() ? Flight->ShowsNow() : FText(); }

/** Frames a second, how much of the whole processor this app takes, and how much of a frame's time the graphics chip needs for it. Once a second. */
void SStageOverlay::Measure(double Now)
{
	if (Now - MeasuredAt < 1) return;
	const double Spent = Stage::ProcessorTime(), Passed = Now - MeasuredAt;
	const double Frames = double(GFrameCounter - FramesUntil) / Passed;
	const double Graphics = FPlatformTime::ToSeconds(RHIGetGPUFrameCycles()) * Frames;
	if (MeasuredAt > 0)
	{
		const auto Percent = [](double Share) { return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(FMath::Clamp(FMath::RoundToInt(Share * 100), 0, 100))); };
		Figures[0] = FText::AsNumber(FMath::RoundToInt(Frames));
		Figures[1] = Percent((Spent - Processor) / Passed / FPlatformMisc::NumberOfCoresIncludingHyperthreads());
		Figures[2] = Percent(Graphics);
		Drawing = FLedLight::IsOn() ? LOCTEXT("OneShader", "one LED shader") : LOCTEXT("OwnLights", "Unreal's lights");
		Speed = FText::Format(LOCTEXT("Speed", "{0} fps    CPU {1}    GPU {2}    {3}"), Figures[0], Figures[1], Figures[2], Drawing);
	}
	if (FParse::Param(FCommandLine::Get(), TEXT("StageSpeedLog"))) FFileHelper::SaveStringToFile(Speed.ToString() + TEXT("\n"), *(FPaths::ProjectSavedDir() / TEXT("speed.txt")), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM, &IFileManager::Get(), FILEWRITE_Append);
	MeasuredAt = Now;
	Processor = Spent;
	FramesUntil = GFrameCounter;
}

void SStageOverlay::Log()
{
	if (!DropLog.IsOn()) return;
	FFrameFacts Facts;
	Facts.View = ViewName;
	Facts.bMoving = Camera.IsValid() && Camera->IsMoving();
	Facts.bInSight = Stage::IsWindowInSight();
	Facts.bPaused = bPaused;
	if (Show.IsValid())
	{
		Facts.Light = Show->LightName();
		Facts.LightMs = Show->TakeLightMs();
	}
	DropLog.Frame(Facts);
}

void SStageOverlay::Go(int32 Number)
{
	if (Data->Views.IsValidIndex(Number)) LookFrom(Data->Views[Number]);
}

void SStageOverlay::LookFrom(const FStageView& View, bool bAtOnce)
{
	bHelp = bViews = false;
	GoOn();
	if (!Camera.IsValid()) return;
	Camera->GoTo(View, bAtOnce);
	ViewName = View.Name;
	FLastPicked::Keep(FLastPicked::View, ViewName);
	TakeHour(View, bAtOnce);
}

void SStageOverlay::TakeHour(const FStageView& View, bool bAtOnce)
{
	if (View.Hour < 0 || !Sky.IsValid() || Sky->Night() >= .98f || (Flight.IsValid() && Flight->Clock().IsOn())) return; // some belong to an hour of the night. The demo flight has its own clock
	if (bAtOnce) Sky->SetHour(View.Hour);
	else Sky->GlideTo(View.Hour);
}

void SStageOverlay::ToggleLog()
{
	if (DropLog.IsOn())
	{
		DropLog.Stop();
		LogShown = 12;
	}
	else DropLog.Start();
}

// ---- Mouse and trackpad ----
bool SStageOverlay::IsOnPanel(const FVector2D& Screen) const
{
	if (bBare) return false;
	if (Guide->IsOnCard(Screen)) return true;
	for (const TSharedPtr<SWidget>& Column : {Notes, Corner, Low, Above, Beside})
	{
		FChildren* const All = Column->GetChildren();
		for (int32 I = 0; I < All->Num(); I++)
			if (const TSharedRef<SWidget> One = All->GetChildAt(I); One->GetVisibility().AreChildrenHitTestVisible() && One->GetTickSpaceGeometry().IsUnderLocation(Screen)) return true;
	}
	return false;
}

FReply SStageOverlay::OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (SkipOpening()) return FReply::Handled().SetUserFocus(AsShared());
	Awake();
	const bool bListed = FStageUi::CloseList();
	Touched = FVector2D(Event.GetScreenSpacePosition());
	if (Guide->IsOnCard(Touched)) return FReply::Handled().SetUserFocus(AsShared()); // the stage behind the card stays still
	bTaps = !bListed && !bHelp && !bPaused && !bBare && !bViews && Event.GetEffectingButton() == EKeys::LeftMouseButton && !IsOnPanel(Touched);
	if (!bListed) bHelp = false; // the press has only closed a dropdown
	if (!IsOnPanel(Touched)) bViews = false;
	Expected = FKey();
	Dragging = Event.GetEffectingButton();
	return FReply::Handled().CaptureMouse(AsShared()).SetUserFocus(AsShared());
}

FReply SStageOverlay::OnMouseButtonDoubleClick(const FGeometry& Geometry, const FPointerEvent& Event)
{
	bTaps = false;
	if (FPlatformTime::Seconds() - SkippedAt < 1) return FReply::Handled(); // its first click has only ended the opening
	if (Event.GetEffectingButton() != EKeys::LeftMouseButton || IsOnPanel(FVector2D(Event.GetScreenSpacePosition()))) return FReply::Handled();
	if (const int32 Drum = DrumAt(Geometry, FVector2D(Event.GetScreenSpacePosition())); Drum >= 0) // two quick beats
	{
		Awake();
		GoOn();
		Drums->Hit(Drum);
		return FReply::Handled();
	}
	if (Show.IsValid()) Show->Check().Choose(-1); // its first click may have chosen one
	Go(0);
	return FReply::Handled();
}

FReply SStageOverlay::OnMouseButtonUp(const FGeometry& Geometry, const FPointerEvent& Event)
{
	Expected = FKey();
	if (Event.GetEffectingButton() != Dragging) return FReply::Handled();
	Dragging = FKey();
	if (const int32 Drum = bTaps ? DrumAt(Geometry, FVector2D(Event.GetScreenSpacePosition())) : -1; Drum >= 0) Drums->Hit(Drum);
	else if (bTaps) ChooseLight(LightAt(Geometry, FVector2D(Event.GetScreenSpacePosition())));
	bTaps = false;
	return FReply::Handled().ReleaseMouseCapture();
}

void SStageOverlay::OnMouseCaptureLost(const FCaptureLostEvent& Event) { Dragging = FKey(); }

FKey SStageOverlay::LetGo()
{
	if (Lights) Lights->LetGo(); // nothing here can be held meanwhile, whoever opens Planning
	const bool bHeld = Dragging.IsValid();
	const FKey Its = bHeld ? Dragging : Expected;
	Dragging = Expected = FKey();
	if (bHeld) FSlateApplication::Get().ReleaseAllPointerCapture();
	return Its;
}

FReply SStageOverlay::OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (!FVector2D(Event.GetCursorDelta()).IsZero()) Awake(); // a mouse that rests over the window is reported too, as a move of no length
	if (!Dragging.IsValid()) Dragging = Expected;
	Expected = FKey();
	if (!Dragging.IsValid()) return FReply::Unhandled();
	FReply Out = FReply::Handled();
	if (!HasMouseCapture()) // while another app is active, Slate gives it to nobody and does not say so. The drag goes on without it, and asks again with every move
	{
		if (!Event.IsMouseButtonDown(Dragging)) // it came up where this did not hear of it
		{
			Dragging = FKey();
			return FReply::Unhandled();
		}
		Out.CaptureMouse(AsShared());
	}
	if (FVector2D::Distance(FVector2D(Geometry.AbsoluteToLocal(Event.GetScreenSpacePosition())), FVector2D(Geometry.AbsoluteToLocal(Touched))) > TapsWithin) bTaps = false;
	if (!Camera.IsValid() || bPaused) return Out;
	const FVector2D By = FVector2D(Event.GetCursorDelta()) / FMath::Max(1., double(Geometry.GetAbsoluteSize().Y));
	if (Dragging != EKeys::LeftMouseButton || Event.IsShiftDown()) Camera->Move(By);
	else if (Event.IsAltDown()) Camera->LookAround(By);
	else Camera->Turn(By);
	return Out;
}

FReply SStageOverlay::OnMouseWheel(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (SkipOpening()) return FReply::Handled();
	Awake();
	bHelp = bViews = false;
	if (Camera.IsValid() && !bPaused) Camera->Zoom(FMath::Clamp(double(Event.GetWheelDelta()), -5., 5.));
	return FReply::Handled();
}

FReply SStageOverlay::OnTouchGesture(const FGeometry& Geometry, const FPointerEvent& Event)
{
	// Two fingers that scroll come as a wheel, because this leaves them alone
	if (Event.GetGestureType() != EGestureEvent::Magnify) return FReply::Unhandled();
	if (SkipOpening()) return FReply::Handled();
	Awake();
	bHelp = bViews = false;
	if (Camera.IsValid() && !bPaused) Camera->Zoom(FMath::Clamp(double(Event.GetGestureDelta().X) * 10, -5., 5.));
	return FReply::Handled();
}

FCursorReply SStageOverlay::OnCursorQuery(const FGeometry& Geometry, const FPointerEvent& Event) const
{
	if (Dragging.IsValid()) return FCursorReply::Cursor(EMouseCursor::GrabHandClosed);
	return FCursorReply::Cursor(bRests ? EMouseCursor::None : EMouseCursor::Default);
}

// ---- Keys ----
// The page has the same: packages/viewer/src/keys.ts. keys.test.ts compares the two
/** 0 to 9, or -1 for another key. */
static int32 DigitOnKey(const FKey& Key)
{
	static const FKey Digits[] = {EKeys::Zero, EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five, EKeys::Six, EKeys::Seven, EKeys::Eight, EKeys::Nine};
	for (int32 I = 0; I < UE_ARRAY_COUNT(Digits); I++)
		if (Key == Digits[I]) return I;
	return -1;
}

/** Live and Autopilot have more keys, and only on the stage. */
bool SStageOverlay::HasLiveKeys() const
{
	if (Mode != Stage::Mode::Stage || !Show.IsValid()) return false;
	const Stage::Runner Who = Show->Runs().Now();
	return Who == Stage::Runner::Live || Who == Stage::Runner::Autopilot;
}

/** Levels, the safe light and accents. Returns whether the key was one of them. */
bool SStageOverlay::PlayWithShift(const FKey& Key, bool bRepeat)
{
	if (!HasLiveKeys()) return false;
	const FLivePlan& Plan = Show->Look().Live();
	const auto Play = [this, bRepeat](Stage::Press What, double Value)
	{
		if (bRepeat) return;
		GoOn(); // a pause would swallow it
		Show->Press(What, Value);
	};
	if (const int32 Digit = DigitOnKey(Key); Digit >= 0)
	{
		if (Digit == 0) Play(Stage::Press::Safe, Show->PlayNow().Safe > 0 ? 0 : 1);
		else if (Digit <= Plan.Levels.Num()) Play(Stage::Press::Level, Digit - 1);
		return true;
	}
	const int32 Accent = Key == EKeys::Q ? 0 : Key == EKeys::W ? 1 : Key == EKeys::E ? 2 : Key == EKeys::R ? 3 : -1;
	if (Accent < 0) return false;
	if (Accent < Plan.Accents.Num()) Play(Stage::Press::Accent, Accent);
	return true;
}

/** For Stage::SecretKeys. */
static char ArrowLetter(const FKey& Key) { return Key == EKeys::Up ? 'U' : Key == EKeys::Down ? 'D' : Key == EKeys::Left ? 'L' : Key == EKeys::Right ? 'R' : ' '; }

FReply SStageOverlay::OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event)
{
	const FKey Key = Event.GetKey();
	if (SkipOpening() && !Event.IsCommandDown() && !Event.IsControlDown()) return FReply::Handled();
	if (Key == EKeys::Escape && FStageUi::CloseList()) return FReply::Handled().SetUserFocus(AsShared());
	if (const int32 Digit = DigitOnKey(Key); Digit >= 1 && Digit <= Stage::Modes && (Event.IsCommandDown() || Event.IsControlDown())) // on a Mac, Unreal swaps Control and Command: both work. Also while somebody types
	{
		if (!Event.IsRepeat()) SetMode(Stage::Mode(Digit - 1));
		return FReply::Handled().SetUserFocus(AsShared());
	}
	if ((Lights && Lights->IsTyping()) || (Fixtures && Fixtures->IsTyping())) // the field for the tempo takes the digits, and the search everything
	{
		if (Key != EKeys::Escape) return FReply::Unhandled();
		return FReply::Handled().SetUserFocus(AsShared());
	}
	if ((Event.IsCommandDown() || Event.IsControlDown()) && Key == EKeys::R)
	{
		if (!Event.IsRepeat() && DevHint.Allows()) bSpeed = !bSpeed;
		return FReply::Handled();
	}
	if ((Event.IsCommandDown() || Event.IsControlDown()) && Key == EKeys::G)
	{
		if (!Event.IsRepeat() && DevHint.Allows()) ToggleLog();
		return FReply::Handled();
	}
	if ((Event.IsCommandDown() || Event.IsControlDown()) && Key == EKeys::K)
	{
		if (!Event.IsRepeat() && OnControl && ((HasAgents && HasAgents()) || DevHint.Allows())) OnControl(); // everybody must be able to stop an agent
		return FReply::Handled();
	}
	if ((Event.IsCommandDown() || Event.IsControlDown()) && Key == EKeys::L)
	{
		if (!Event.IsRepeat() && DevHint.Allows()) FLedLight::TurnOn(!FLedLight::IsOn());
		return FReply::Handled();
	}
	if ((Event.IsCommandDown() || Event.IsControlDown()) && (Key == EKeys::Comma || Key == EKeys::Period) && AStageLyrics::IsHere())
	{
		if (DevHint.Allows() && Lyrics.IsValid()) Lyrics->MakeLater(Lyrics->Later() + (Key == EKeys::Comma ? -.25 : .25));
		return FReply::Handled();
	}
	if ((Event.IsCommandDown() || Event.IsControlDown()) && Key == EKeys::D)
	{
		if (!Event.IsRepeat()) BeDeveloper(!SDevBar::IsOn());
		return FReply::Handled();
	}
	if (Event.IsCommandDown() || Event.IsControlDown()) return FReply::Unhandled(); // Command-Q and the like
	if (Event.IsShiftDown() && PlayWithShift(Key, Event.IsRepeat())) return FReply::Handled();
	Held.Add(Key);
	Steer();
	if (Key == EKeys::Comma) ChangeTime(-.1); // again and again while it is held
	if (Key == EKeys::Period) ChangeTime(.1);
	if (Event.IsRepeat()) return FReply::Handled();
	if (Secret.Press(ArrowLetter(Key))) // not in the help, see docs/web-and-unreal.md
	{
		FStagePlace::Open(true);
		ShowTab(Stage::Tab::Scene);
		if (const TSharedPtr<SWidget>& Its = Scene->PlacesPart()) Content->ScrollDescendantIntoView(Its, false);
	}
	if (const int32 Digit = DigitOnKey(Key); Digit == 0 || (Digit > 0 && Data->bDigits)) Go(FMath::Max(0, Digit - 1));
	else if (Digit > 0 && Drums.IsValid() && Digit <= Drums->Num())
	{
		GoOn(); // a pause would swallow its light
		Drums->Hit(Digit - 1);
	}
	if (Key == EKeys::Home) Go(0);
	if (Key == EKeys::F) ToggleFullScreen();
	if (Key == EKeys::N) StepDemo(1);
	if (Key == EKeys::B) StepDemo(-1);
	if (Key == EKeys::P) TogglePause();
	if (Key == EKeys::SpaceBar && Flight.IsValid())
	{
		const bool bOnlyGoOn = bPaused;
		ClearView();
		if (!Flight->Clock().IsOn()) Flight->Play();
		else if (!bOnlyGoOn) Flight->Pause(!Flight->Clock().IsPaused());
	}
	if (Key == EKeys::T) ShowTab(Stage::Tab::Scene);
	if (Key == EKeys::M) ShowTab(Stage::Tab::Lights);
	if (Key == EKeys::L)
	{
		ShowTab(Stage::Tab::Lights);
		if (const TSharedPtr<SWidget> Its = Lights->OpenLaser()) Content->ScrollDescendantIntoView(Its, false, EDescendantScrollDestination::TopOrLeft);
	}
	if (HasLiveKeys()) // the hand is on the music
	{
		if (Key == EKeys::J || Key == EKeys::U || Key == EKeys::I) GoOn(); // a pause would swallow it
		if (Key == EKeys::J) Show->Press(Stage::Press::Tap);
		if (Key == EKeys::U) Show->Press(Stage::Press::Build, Show->PlayNow().Building > 0 ? 0 : 1);
		if (Key == EKeys::I) Show->Press(Stage::Press::Drop);
		if (Key == EKeys::X && Show->Runs().Now() == Stage::Runner::Autopilot && DevHint.Allows()) Show->bDebugs = !Show->bDebugs;
	}
	if (Key == EKeys::H) ShowHelp(!bHelp);
	if (Key == EKeys::Z) SetBare(!bBare);
	if (Key == EKeys::Escape)
	{
		const UGameUserSettings* Settings = GEngine->GetGameUserSettings();
		if (bBare) SetBare(false);
		else if (bViews) bViews = false;
		else if (bHelp) bHelp = false;
		else if (Guide->IsOn() && !Guide->Covered()) Guide->End();
		else if (Settings && Settings->GetFullscreenMode() != EWindowMode::Windowed) ToggleFullScreen();
		else SetMode(Stage::Mode::Stage);
	}
	return FReply::Handled();
}

FReply SStageOverlay::OnKeyUp(const FGeometry& Geometry, const FKeyEvent& Event)
{
	Held.Remove(Event.GetKey());
	Steer();
	return FReply::Handled();
}

void SStageOverlay::OnFocusLost(const FFocusEvent& Event)
{
	Held.Empty(); // or a key that is let go in another window would walk on forever
	Steer();
}

void SStageOverlay::Steer()
{
	const auto On = [this](const FKey& A, const FKey& B) { return Held.Contains(A) || Held.Contains(B) ? 1. : 0.; };
	const FVector Way(On(EKeys::W, EKeys::Up) - On(EKeys::S, EKeys::Down), On(EKeys::D, EKeys::Right) - On(EKeys::A, EKeys::Left), On(EKeys::E, EKeys::PageUp) - On(EKeys::Q, EKeys::PageDown));
	if (!Way.IsZero()) bHelp = false;
	if (Camera.IsValid() && !bPaused) Camera->Walk = Way;
}

#undef LOCTEXT_NAMESPACE
