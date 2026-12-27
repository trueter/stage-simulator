#include "StageOverlay.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"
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
#include "LaserPanel.h"
#include "LastPicked.h"
#include "LivePanel.h"
#include "LooksPanel.h"
#include "StageCamera.h"
#include "StageCheck.h"
#include "StageData.h"
#include "StageFire.h"
#include "StageFlight.h"
#include "StageMarks.h"
#include "StageOpening.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageStart.h"
#include "StageStar.h"
#include "StageStyle.h"
#include "StageUpdate.h"
#include "StageWorms.h"
#include "TentPanel.h"
#include "WindowSight.h"
#include "TimePanel.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SGridPanel.h"
#include "Widgets/Layout/SScaleBox.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "StageOverlay"

static constexpr double HideAfter = 4; // seconds without a hand on the mouse
static constexpr double TapsWithin = 6, LightWithin = 26; // units of the window: how far a tap may slip, and how far from a light it may be, as on the page

void ToggleFullScreen()
{
	UGameUserSettings* Settings = GEngine ? GEngine->GetGameUserSettings() : nullptr;
	if (!Settings) return;
	const bool bWindow = Settings->GetFullscreenMode() == EWindowMode::Windowed;
	Settings->SetFullscreenMode(bWindow ? EWindowMode::WindowedFullscreen : EWindowMode::Windowed);
	Settings->SetScreenResolution(bWindow ? Settings->GetDesktopResolution() : FIntPoint(1600, 900));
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
	Opening = Args._Opening;
	Update = Args._Update;
	Problem = InProblem;
	Cover = Stage::StartPicture() ? 1 : 0;
	bSpeed = FParse::Param(FCommandLine::Get(), TEXT("StageSpeed"));
	bHelp = !FParse::Param(FCommandLine::Get(), TEXT("StageTest")) && !FParse::Param(FCommandLine::Get(), TEXT("StageDay")); // it would cover the pictures of a test
	ViewName = Data->Views.IsEmpty() ? FString() : Data->Views[0].Name;
	const FString Before = AStageOpening::ComesAtStart() && AStageOpening::IsFirst() ? FString() : FLastPicked::Read(FLastPicked::View); // the first opening ends in the first view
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
	bDemos = FParse::Param(FCommandLine::Get(), TEXT("StageDemoList"));
	Panel = StageStyle::Panel();
	Card = StageStyle::Panel();
	Look = StageStyle::Button();
	Plain = StageStyle::Quiet();

	FLastPicked::Read(FLastPicked::ViewStars).ParseIntoArray(Stars[int32(EShelf::Views)], TEXT("|"));
	FLastPicked::Read(FLastPicked::DemoStars).ParseIntoArray(Stars[int32(EShelf::Demos)], TEXT("|"));
	const TSharedRef<SWrapBox> Views = SAssignNew(ViewList, SWrapBox).UseAllottedSize(true).HAlign(HAlign_Center).InnerSlotPadding(FVector2D(8, 8));
	const TSharedRef<SWrapBox> More = SAssignNew(MoreList, SWrapBox).UseAllottedSize(true).HAlign(HAlign_Center).InnerSlotPadding(FVector2D(8, 8));
	FillViews();
	Views->SetVisibility(TAttribute<EVisibility>::CreateLambda([this] { return bMore ? EVisibility::Collapsed : EVisibility::SelfHitTestInvisible; }));
	More->SetVisibility(TAttribute<EVisibility>::CreateLambda([this] { return bMore ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; }));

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
			.Light_Lambda([this]() -> const TArray<FVector>* { const int32 Its = Show.IsValid() ? Show->Check().Light() : -1; return Data->Along.IsValidIndex(Its) ? &Data->Along[Its] : nullptr; })
			.Runs_Lambda([this] { return Show.IsValid() && Show->Check().IsChasing(); })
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
			SNew(SBorder).BorderImage(&Panel).Padding(FMargin(28, 22)).Visibility_Lambda([this] { return bPaused && Still && !bHelp ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(18, true)).Text(LOCTEXT("Paused", "Scene paused to save resources"))]
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 8, 0, 0)[SNew(STextBlock).Font(StageStyle::Font(13)).Text(LOCTEXT("GoOn", "Press P to go on"))]
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Top).Padding(20)
		[
			SAssignNew(Notes, SVerticalBox).Visibility(EVisibility::SelfHitTestInvisible)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left)
			[
				SAssignNew(Note, SBorder).BorderImage(&Panel).Padding(FMargin(14, 9)).Visibility(EVisibility::HitTestInvisible)
				[
					SNew(STextBlock).Font(StageStyle::Font(12)) // wrapping by itself, it would break the lines of the message before
					.WrapTextAt_Lambda([this] { return FMath::Clamp(float(GetTickSpaceGeometry().GetLocalSize().X - (TopRow ? TopRow->GetDesiredSize().X : 0)) - 80, 200.f, 1000.f); }) // it ends before the buttons begin
					.ColorAndOpacity_Lambda([this] { return FSlateColor(bGood ? StageStyle::Good : StageStyle::Wait); })
					.Text_Lambda([this] { return Line; })
				]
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
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 8, 0, 0)[News()]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 8, 0, 0)[Tag()]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 8, 0, 0)
			[
				SNew(SBorder).BorderImage(&Panel).Padding(FMargin(14, 11)).Visibility_Lambda([this] { return Show.IsValid() && Show->bDebugs ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
				[
					SNew(SHearsView, InShow).Laser(Args._Laser)
				]
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Top).Padding(20)
		[
			SAssignNew(Corner, SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SAssignNew(TopRow, SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Plan", "Plan"), [this] { if (OnPlan) OnPlan(); })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Time", "Time of day"), [this] { Open(bTime); }, [this] { return bTime; })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Laser", "Laser"), [this] { Open(bLaser); }, [this] { return bLaser; })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Demos", "Light demos"), [this] { Open(bDemos); }, [this] { return bDemos; })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Looks", "Light settings"), [this] { Open(bLooks); }, [this] { return bLooks; })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Live", "Play live"), [this] { Open(bPlaying); }, [this] { return bPlaying || (Show.IsValid() && Show->IsPlayedLive()); })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Flight", "Demo flight"), [this] { Open(bFlight); }, [this] { return bFlight; })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Fixtures", "Fixtures"), [this] { Open(bFixtures); }, [this] { return bFixtures; })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Parts", "Show and hide"), [this] { Open(bParts); }, [this] { return bParts || (Show.IsValid() && Show->Parts().HidesAny()) || (Fire.IsValid() && Fire->IsThere() && !(Fire->HasSky() && Fire->HasHeart())); })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[DevButton()]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Pause", "Pause"), [this] { TogglePause(); }, [this] { return bPaused; })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("Help", "Help"), [this] { bHelp = !bHelp; })]
				+ SHorizontalBox::Slot().AutoWidth()[Button(LOCTEXT("Full", "Full screen"), [] { ToggleFullScreen(); })]
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right).Padding(0, 10, 0, 0)
			[
				SNew(STimePanel, InSky, Args._Crowd, Args._Animals).Visibility_Lambda([this] { return bTime ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				.Button([this](const FText& Words, TFunction<void()> Press) { return Button(Words, MoveTemp(Press)); }).OnUse_Lambda([this] { ChangeTime(); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SNew(SLaserPanel, Args._Laser).Visibility_Lambda([this] { return bLaser ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				.Button([this](const FText& Words, TFunction<void()> Press, TFunction<bool()> Lit) { return Button(Words, MoveTemp(Press), MoveTemp(Lit)); }).OnUse_Lambda([this] { Awake(); GoOn(); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SNew(SLooksPanel, InShow).Visibility_Lambda([this] { return bLooks ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				.Button([this](const FText& Words, TFunction<void()> Press, TFunction<bool()> Lit) { return Button(Words, MoveTemp(Press), MoveTemp(Lit)); }).OnUse_Lambda([this] { Awake(); GoOn(); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SAssignNew(Live, SLivePanel, InShow).Visibility_Lambda([this] { return bPlaying ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				.Button([this](const FText& Words, TFunction<void()> Press, TFunction<bool()> Lit) { return Button(Words, MoveTemp(Press), MoveTemp(Lit)); }).OnUse_Lambda([this] { Awake(); GoOn(); })
				.OnTyped_Lambda([this] { FSlateApplication::Get().SetKeyboardFocus(AsShared()); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SNew(SFlightPanel, Args._Flight, Args._Worms).Visibility_Lambda([this] { return bFlight ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				.Button([this](const FText& Words, TFunction<void()> Press, TFunction<bool()> Lit) { return Button(Words, MoveTemp(Press), MoveTemp(Lit)); }).OnUse_Lambda([this] { ClearView(); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SAssignNew(Fixtures, SFixturesPanel, InData, InShow).Visibility_Lambda([this] { return bFixtures ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				.Button([this](const TAttribute<FText>& Words, TFunction<void()> Press, TFunction<bool()> Lit) { return Button(Words, MoveTemp(Press), MoveTemp(Lit)); }).OnUse_Lambda([this] { Awake(); GoOn(); })
				.OnChoose_Lambda([this](int32 Number) { ChooseLight(Number); }).OnLook_Lambda([this] { LookAtLight(); })
				.OnTyped_Lambda([this] { FSlateApplication::Get().SetKeyboardFocus(AsShared()); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SNew(SBorder).BorderImage(&Panel).Padding(FMargin(8, 8)).Visibility_Lambda([this] { return bParts ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
				[
					Parts()
				]
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)[Developer()]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SAssignNew(DemoList, SVerticalBox).Visibility_Lambda([this] { return bDemos ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right).Padding(0, 3, 0, 0)
			[
				SNew(STentPanel, Args._Tent).Visibility_Lambda([this] { return bDemos ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; }).OnUse_Lambda([this] { Awake(); GoOn(); })
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)[Help()]
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(6, 0, 0, 2)[Version] // at the very edge, in the strip below the views, where nothing else is
		+ SOverlay::Slot().HAlign(HAlign_Fill).VAlign(VAlign_Bottom).Padding(20)
		[
			SAssignNew(Bar, SVerticalBox).Visibility(EVisibility::SelfHitTestInvisible)
			+ SVerticalBox::Slot().AutoHeight()[Views]
			+ SVerticalBox::Slot().AutoHeight()[More]
		]
		+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Bottom).Padding(20, 20, 20, 84) // above the views, which can be as wide as the window
		[
			SNew(SVerticalBox).Visibility_Lambda([this] { return bSpeed ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
			+ SVerticalBox::Slot().AutoHeight()
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth()[Gauge(0, LOCTEXT("Fps", "FPS"))]
				+ SHorizontalBox::Slot().AutoWidth().Padding(6, 0)[Gauge(1, LOCTEXT("Cpu", "CPU"))]
				+ SHorizontalBox::Slot().AutoWidth()[Gauge(2, LOCTEXT("Gpu", "GPU"))]
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right).Padding(0, 5, 2, 0)
			[
				SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([this] { return Drawing; })
			]
		]
	];
}

TSharedRef<SWidget> SStageOverlay::Gauge(int32 Figure, const FText& Name)
{
	return SNew(SBorder).BorderImage(&Card).Padding(FMargin(12, 7, 12, 8))
	[
		SNew(SBox).MinDesiredWidth(58)
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(22, true)).ColorAndOpacity(StageStyle::Ink).Text_Lambda([this, Figure] { return Figures[Figure]; })]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity(StageStyle::Soft).Text(Name)]
		]
	];
}

SStageOverlay::~SStageOverlay() { UGameViewportClient::OnScreenshotCaptured().Remove(Captured); }

void SStageOverlay::Open(bool& bPanel)
{
	const bool bOpen = !bPanel;
	bTime = bLaser = bDemos = bFlight = bLooks = bPlaying = bFixtures = bParts = bDev = false;
	bPanel = bOpen;
	bSortDemos |= bDemos;
	if (bOpen) bHelp = false; // it would lie over the panel
	Awake();
}

// ---- Favourites ----
TSharedRef<SWidget> SStageOverlay::Starred(EShelf Shelf, const FString& Name, const TSharedRef<SWidget>& Its)
{
	return SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth()[Its]
		+ SHorizontalBox::Slot().AutoWidth().Padding(2, 0, 0, 0)
		[
			SNew(SButton).ButtonStyle(&Look).ContentPadding(FMargin(6, 8)).VAlign(VAlign_Center).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.ToolTipText(FText::Format(LOCTEXT("Star", "Favourite: {0}"), FText::FromString(Name)))
			.OnClicked_Lambda([this, Shelf, Name] { Awake(); Star(Shelf, Name, !IsStarred(Shelf, Name)); return FReply::Handled().SetUserFocus(AsShared()); })
			[
				SNew(SStageStar).Lit_Lambda([this, Shelf, Name] { return IsStarred(Shelf, Name); })
			]
		];
}

void SStageOverlay::Star(EShelf Shelf, const FString& Name, bool bIt)
{
	TArray<FString>& All = Stars[int32(Shelf)];
	if (bIt) All.AddUnique(Name);
	else All.Remove(Name);
	FLastPicked::Keep(Shelf == EShelf::Views ? FLastPicked::ViewStars : FLastPicked::DemoStars, FString::Join(All, TEXT("|")));
}

/** All favourites are on the first page, also those that are otherwise among the other views. */
void SStageOverlay::FillViews()
{
	ViewList->ClearChildren();
	MoreList->ClearChildren();
	const int32 Keys = Data->Views.Num(), Count = Keys + Data->MoreViews.Num();
	int32 Others = 0;
	for (const bool bStars : {true, false})
		for (int32 I = 0; I < Count; I++)
		{
			const FStageView* View = I < Keys ? &Data->Views[I] : &Data->MoreViews[I - Keys];
			if (IsStarred(EShelf::Views, View->Name) != bStars) continue;
			const bool bLater = !bStars && I >= Keys;
			const FText Name = FText::FromString(View->Name), Words = I < Keys ? FText::Format(LOCTEXT("View", "{0}  {1}"), FText::AsNumber(I + 1), Name) : Name;
			(bLater ? MoreList : ViewList)->AddSlot()[Starred(EShelf::Views, View->Name, Button(Words, [this, View] { LookFrom(*View); }))];
			if (bLater) Others++;
		}
	if (Others) ViewList->AddSlot()[Button(LOCTEXT("More", "More views"), [this] { bMore = bSort = true; })];
	MoreList->AddSlot()[Button(LOCTEXT("First", "Back to 1 to 9"), [this] { bMore = false; bSort = true; })];
}

void SStageOverlay::FillDemos()
{
	if (!Show.IsValid()) return;
	const TArray<FText>& Names = Show->Demos();
	DemoList->ClearChildren();
	for (const bool bStars : {true, false})
		for (int32 I = 0; I < Names.Num(); I++)
		{
			const FString Name = Names[I].ToString();
			if (IsStarred(EShelf::Demos, Name) == bStars) DemoList->AddSlot().AutoHeight().HAlign(HAlign_Right).Padding(0, 0, 0, 5)[Starred(EShelf::Demos, Name, Button(Names[I], [this, I] { PlayDemo(I); }, [this, I] { return Show.IsValid() && Show->Picked() == I; }))];
		}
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
	bHelpAfter = bHelp;
	bHelp = false;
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
			bHelp |= bHelpAfter && Opening.IsValid() && Opening->HasSettled();
			bHelpAfter = false;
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
		const bool bLit = !Show.IsValid() || !Problem.IsEmpty() || Show->Picked() < 0 || Show->IsDrawn() || Show->IsDataArriving();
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
	bHelp = false;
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

TSharedRef<SWidget> SStageOverlay::Button(const TAttribute<FText>& Words, TFunction<void()> Press, TFunction<bool()> Lit)
{
	return SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SButton).ButtonStyle(&Look).ContentPadding(FMargin(14, 8)).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.OnClicked_Lambda([this, Press = MoveTemp(Press)] { Awake(); Press(); return FReply::Handled().SetUserFocus(AsShared()); })
			[
				SNew(STextBlock).Font(StageStyle::Font(12)).Text(Words).ColorAndOpacity_Lambda([Lit] { return FSlateColor(Lit && Lit() ? StageStyle::On : StageStyle::Ink); })
			]
		]
		+ SOverlay::Slot()
		[
			SNew(SStageLitFrame).Visibility_Lambda([Lit] { return Lit && Lit() ? EVisibility::HitTestInvisible : EVisibility::Hidden; }) // over the button, so that nothing moves when it lights up
		];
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
	return SNew(SButton).ButtonStyle(&Plain).ContentPadding(FMargin(7, 6)).HAlign(HAlign_Left).IsFocusable(false).Cursor(EMouseCursor::Hand)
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
		Its.Add({Show->Parts().Name(I), [this, I] { return Show.IsValid() && !Show->Parts().IsHidden(I); }, [this, I](bool bIt) { if (Show.IsValid()) Show->Parts().Hide(I, !bIt); }});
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
	if (Show.IsValid()) Show->bDebugs = false;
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
	for (TArray<FString>& Some : Stars) Some.Reset();
	bSort = bSortDemos = true;
	ClearView();
	Open(bDev); // closes the others
	bDev = false;
	if (Show.IsValid() && !Show->Demos().IsEmpty()) Show->Pick(FMath::Min(1, Show->Demos().Num() - 1)); // as AStageShow begins
	FLastPicked::Forget(); // last, because all this has been written down as if a hand had done it
	bHelp = !Opening.IsValid() || !Opening->Play(true).IsEmpty();
	bHelpAfter = !bHelp;
}

TSharedRef<SWidget> SStageOverlay::DevButton()
{
	return SNew(SBox).Visibility_Lambda([] { return SDevBar::IsOn() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; }).Padding(FMargin(0, 0, 8, 0))[Button(LOCTEXT("Dev", "Developer"), [this] { Open(bDev); }, [this] { return bDev; })];
}

TSharedRef<SWidget> SStageOverlay::Developer()
{
	return SNew(SDevBar).Visibility_Lambda([this] { return bDev && SDevBar::IsOn() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
		.Button_Lambda([this](const TAttribute<FText>& Words, TFunction<void()> Press, TFunction<bool()> Lit) { return Button(Words, MoveTemp(Press), MoveTemp(Lit)); })
		.Check_Lambda([this](const SDevBar::FSwitch& One) { return Check(One.Name, {FHideable{One.Name.ToString(), One.Is, One.Turn}}); })
		.Switches({
			{LOCTEXT("DevDebug", "Debug view (X)"), [this] { return Show.IsValid() && Show->bDebugs; }, [this](bool bIt) { if (Show.IsValid()) Show->bDebugs = bIt; }},
			{LOCTEXT("DevSpeed", "Speed"), [this] { return bSpeed; }, [this](bool bIt) { bSpeed = bIt; }},
			{LOCTEXT("DevLog", "Log of slow frames"), [this] { return DropLog.IsOn(); }, [this](bool) { ToggleLog(); }},
			{LOCTEXT("DevAgents", "Agents may control the app"), [this] { return HasAgents && HasAgents(); }, [this](bool) { if (OnControl) OnControl(); }},
			{LOCTEXT("DevShader", "One shader for all LEDs"), [] { return FLedLight::IsOn(); }, [](bool bIt) { FLedLight::TurnOn(bIt); }}})
		.Acts({
			{LOCTEXT("DevArrive", "Play the arrival"), [this] { PlayOpening(true); }},
			{LOCTEXT("DevLights", "Play the lights coming on"), [this] { PlayOpening(false); }}})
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
			+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(TAttribute<FText>::CreateLambda([this] { return Update ? Update->GoWords() : FText(); }), [this] { if (Update && Update->CanReplace()) Update->Go(); else FStageUpdate::Open(FStageUpdate::File()); })]
			+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("WhatIsNew", "What is new"), [] { FStageUpdate::Open(FStageUpdate::Page()); })]
			+ SHorizontalBox::Slot().AutoWidth()[Button(LOCTEXT("NotNow", "Not now"), [this] { if (Update) Update->PutOff(); })]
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
		if (Show.IsValid() && Show->Parts().IsHidden(Groups[I])) continue;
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

TSharedRef<SWidget> SStageOverlay::Tag()
{
	const auto Its = [this] { return Show.IsValid() ? Show->Check().Its() : nullptr; };
	return SNew(SBorder).BorderImage(&Panel).Padding(FMargin(14, 9)).Visibility_Lambda([this, Its] { return Its() && !bFixtures ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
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
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)[Button(LOCTEXT("CheckLight", "Check this light"), [this] { if (!bFixtures) Open(bFixtures); Fixtures->Follow(); })]
				+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 8, 0)
				[
					SNew(SBox).Visibility_Lambda([this] { return Show.IsValid() && Show->Check().IsOn() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
					[
						Button(TAttribute<FText>::CreateLambda([this] { return Show.IsValid() ? FText::Format(LOCTEXT("EndCheck", "{0}  \u2715"), Show->CheckSays()) : FText(); }), [this] { GoOn(); if (Show.IsValid()) Show->Check().End(); }, [] { return true; })
					]
				]
				+ SHorizontalBox::Slot().AutoWidth()[Button(LOCTEXT("ClearLight", "Clear"), [this] { ChooseLight(-1); })]
			]
		]
	];
}

bool SStageOverlay::IsShowRunning() const { return Show.IsValid() && (Show->IsDataArriving() || Show->IsPlayedLive()); }

TSharedRef<SWidget> SStageOverlay::Help()
{
	const TSharedRef<SVerticalBox> Lines = SNew(SVerticalBox);
	Lines->AddSlot().AutoHeight().Padding(0, 0, 0, 14)[SNew(STextBlock).Visibility(EVisibility::HitTestInvisible).Font(StageStyle::Font(18, true)).Text(LOCTEXT("Title", "Look around the stage"))];
	const TPair<FText, FText> Rows[] = {
		{LOCTEXT("Turn", "Drag"), LOCTEXT("TurnWhat", "Turn round the stage")},
		{LOCTEXT("Zoom", "Two fingers up or down, pinch, or the mouse wheel"), LOCTEXT("ZoomWhat", "Closer or further away")},
		{LOCTEXT("Move", "Shift and drag, or drag with the right button"), LOCTEXT("MoveWhat", "Move sideways, up and down")},
		{PLATFORM_MAC ? LOCTEXT("Around", "Option and drag") : LOCTEXT("AroundAlt", "Alt and drag"), LOCTEXT("AroundWhat", "Look around from where you stand")},
		{LOCTEXT("Walk", "Arrow keys or W A S D, and Q E"), LOCTEXT("WalkWhat", "Walk, and go down or up")},
		{LOCTEXT("Keys", "1 to 9"), LOCTEXT("KeysWhat", "Fly to a view, as with the buttons below")},
		{LOCTEXT("Back", "0 or a double-click"), LOCTEXT("BackWhat", "Back to the first view")},
		{LOCTEXT("Screen", "F"), LOCTEXT("ScreenWhat", "Full screen and back")},
		{LOCTEXT("DemoKeys", "N and B"), LOCTEXT("DemoWhat", "Next light demo, and the one before")},
		{LOCTEXT("LiveKeys", "M, then J, U, I and X"), LOCTEXT("LiveWhat", "Play the lights live or let them listen: tap the beat, build, drop, debug view")},
		{LOCTEXT("LiveShiftKeys", "Shift and 1 to 4, 0, Q W E R"), LOCTEXT("LiveShiftWhat", "While playing live: levels, safe light, accents")},
		{LOCTEXT("FlightKey", "Space"), LOCTEXT("FlightWhat", "The demo flight through a whole day. Again: it stands still, or goes on")},
		{LOCTEXT("LaserKey", "L"), LOCTEXT("LaserWhat", "The laser: patterns, colours, on and off")},
		{LOCTEXT("TimeKeys", "T, comma and full stop"), LOCTEXT("TimeWhat", "Time of day, a little earlier, a little later")},
		{LOCTEXT("PlanKey", "G"), LOCTEXT("PlanWhat", "Plan mode: the measured drawing from where you stand, where you can measure too")},
		{LOCTEXT("PauseKey", "P"), LOCTEXT("PauseWhat", "Pause the scene to save resources, and go on")},
		{LOCTEXT("DevKeys", "Control and D"), LOCTEXT("DevWhat", "Developer mode, for the four keys below, X and more tools")},
		{LOCTEXT("SpeedKeys", "Control and R"), LOCTEXT("SpeedWhat", "Show or hide the speed: frames a second, CPU and GPU")},
		{LOCTEXT("LogKeys", "Control and G"), LOCTEXT("LogWhat", "Start or end a log of slow frames")},
		{LOCTEXT("ControlKeys", "Control and K"), LOCTEXT("ControlWhat", "Let agents on this computer control the app, or stop that")},
		{LOCTEXT("ShaderKeys", "Control and L"), LOCTEXT("ShaderWhat", "One shader for all LEDs, or Unreal's own lights")},
		{LOCTEXT("Again", "H"), LOCTEXT("AgainWhat", "Show or hide this help")},
	};
	const TSharedRef<SGridPanel> Table = SNew(SGridPanel); // as wide as its longest words, whatever the size of the window makes of the letters
	for (int32 I = 0; I < UE_ARRAY_COUNT(Rows); I++)
	{
		Table->AddSlot(0, I).Padding(0, 4, 24, 4)[SNew(STextBlock).Font(StageStyle::Font(13, true)).Text(Rows[I].Key)];
		Table->AddSlot(1, I).Padding(0, 4)[SNew(STextBlock).Font(StageStyle::Font(13)).Text(Rows[I].Value)];
	}
	Table->SetVisibility(EVisibility::HitTestInvisible);
	Lines->AddSlot().AutoHeight()[Table];
	Lines->SetVisibility(EVisibility::SelfHitTestInvisible);
	Lines->AddSlot().AutoHeight().HAlign(HAlign_Left).Padding(0, 12, 0, 0)[Check(LOCTEXT("DevSwitch", "Developer mode"), {FHideable{FString(), [] { return SDevBar::IsOn(); }, [this](bool bIt) { BeDeveloper(bIt); }}})];
	return SNew(SBorder).BorderImage(&Panel).Padding(FMargin(28, 22)).ColorAndOpacity(StageStyle::Ink)
		.Visibility_Lambda([this] { return bHelp ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[Lines]; // the hand goes through it to the stage, except for the switch
}

void SStageOverlay::Tick(const FGeometry& Geometry, const double Now, const float Seconds)
{
	SCompoundWidget::Tick(Geometry, Now, Seconds);
	const bool bDebugs = Show.IsValid() && Show->bDebugs;
	if (bDebugs && !bDebugged) bHelp = false; // also when an agent opens it
	bDebugged = bDebugs;
	Idle = bHelp ? 0 : Idle + Seconds;
	WatchOpening();
	Uncover(Seconds);
	Clear = float(FMath::Clamp(HideAfter + .5 - Idle, 0., .5) * 2);
	Corner->SetRenderOpacity(Clear);
	Bar->SetRenderOpacity(Clear);
	NewsBox->SetRenderOpacity(Clear);
	Note->SetRenderOpacity(bGood ? Clear : 1); // stays while something is missing
	if (const bool bNone = Clear <= 0; bNone != bGone)
	{
		bGone = bNone;
		if (bGone)
		{
			CornerWas = Corner->GetVisibility();
			BarWas = Bar->GetVisibility();
		}
		Corner->SetVisibility(bGone ? EVisibility::HitTestInvisible : CornerWas); // nobody can press what does not show, and it does not turn the pointer into a hand
		Bar->SetVisibility(bGone ? EVisibility::HitTestInvisible : BarWas);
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
	Asked += Seconds;
	if (Asked < .5) return;
	Asked = 0;
	ListDemos();
	if (!Problem.IsEmpty()) Line = FText::FromString(Problem);
	else if (Show.IsValid()) Line = Show->Status(bGood);
}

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
	bHelp = false;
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
	for (const TSharedPtr<SWidget>& Column : {Notes, Corner})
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
	Touched = FVector2D(Event.GetScreenSpacePosition());
	bTaps = !bHelp && !bPaused && Event.GetEffectingButton() == EKeys::LeftMouseButton && !IsOnPanel(Touched);
	bHelp = false;
	Expected = FKey();
	Dragging = Event.GetEffectingButton();
	return FReply::Handled().CaptureMouse(AsShared()).SetUserFocus(AsShared());
}

FReply SStageOverlay::OnMouseButtonDoubleClick(const FGeometry& Geometry, const FPointerEvent& Event)
{
	bTaps = false;
	if (FPlatformTime::Seconds() - SkippedAt < 1) return FReply::Handled(); // its first click has only ended the opening
	if (Event.GetEffectingButton() != EKeys::LeftMouseButton || IsOnPanel(FVector2D(Event.GetScreenSpacePosition()))) return FReply::Handled();
	if (Show.IsValid()) Show->Check().Choose(-1); // its first click may have chosen one
	Go(0);
	return FReply::Handled();
}

FReply SStageOverlay::OnMouseButtonUp(const FGeometry& Geometry, const FPointerEvent& Event)
{
	Expected = FKey();
	if (Event.GetEffectingButton() != Dragging) return FReply::Handled();
	Dragging = FKey();
	if (bTaps) ChooseLight(LightAt(Geometry, FVector2D(Event.GetScreenSpacePosition())));
	bTaps = false;
	return FReply::Handled().ReleaseMouseCapture();
}

void SStageOverlay::OnMouseCaptureLost(const FCaptureLostEvent& Event) { Dragging = FKey(); }

FKey SStageOverlay::LetGo()
{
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
	bHelp = false;
	if (Camera.IsValid() && !bPaused) Camera->Zoom(FMath::Clamp(double(Event.GetWheelDelta()), -5., 5.));
	return FReply::Handled();
}

FReply SStageOverlay::OnTouchGesture(const FGeometry& Geometry, const FPointerEvent& Event)
{
	// Two fingers that scroll come as a wheel, because this leaves them alone
	if (Event.GetGestureType() != EGestureEvent::Magnify) return FReply::Unhandled();
	if (SkipOpening()) return FReply::Handled();
	Awake();
	bHelp = false;
	if (Camera.IsValid() && !bPaused) Camera->Zoom(FMath::Clamp(double(Event.GetGestureDelta().X) * 10, -5., 5.));
	return FReply::Handled();
}

FCursorReply SStageOverlay::OnCursorQuery(const FGeometry& Geometry, const FPointerEvent& Event) const
{
	if (Dragging.IsValid()) return FCursorReply::Cursor(EMouseCursor::GrabHandClosed);
	return FCursorReply::Cursor(bGone ? EMouseCursor::None : EMouseCursor::Default);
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

/** While somebody plays live or has its panel open: levels, the safe light and accents. Returns whether the key was one of them. */
bool SStageOverlay::PlayWithShift(const FKey& Key, bool bRepeat)
{
	if (!Show.IsValid() || !(bPlaying || Show->IsPlayedLive())) return false;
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

FReply SStageOverlay::OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event)
{
	const FKey Key = Event.GetKey();
	if (SkipOpening() && !Event.IsCommandDown() && !Event.IsControlDown()) return FReply::Handled();
	if ((Live && Live->IsTyping()) || (Fixtures && Fixtures->IsTyping())) // the field for the tempo takes the digits, and the search everything
	{
		if (Key != EKeys::Escape) return FReply::Unhandled();
		return FReply::Handled().SetUserFocus(AsShared());
	}
	if ((Event.IsCommandDown() || Event.IsControlDown()) && Key == EKeys::R) // on a Mac, Unreal swaps Control and Command: both work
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
	if (const int32 Digit = DigitOnKey(Key); Digit >= 0) Go(FMath::Max(0, Digit - 1));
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
	if (Key == EKeys::G && OnPlan) OnPlan();
	if (Key == EKeys::T) Open(bTime);
	if (Key == EKeys::L) Open(bLaser);
	if (Key == EKeys::M) Open(bPlaying);
	if (Show.IsValid() && (bPlaying || Show->IsPlayedLive())) // the hand is on the music
	{
		if (Key == EKeys::J || Key == EKeys::U || Key == EKeys::I) GoOn(); // a pause would swallow it
		if (Key == EKeys::J) Show->Press(Stage::Press::Tap);
		if (Key == EKeys::U) Show->Press(Stage::Press::Build, Show->PlayNow().Building > 0 ? 0 : 1);
		if (Key == EKeys::I) Show->Press(Stage::Press::Drop);
		if (Key == EKeys::X && DevHint.Allows()) Show->bDebugs = !Show->bDebugs;
	}
	if (Key == EKeys::H) bHelp = !bHelp;
	if (Key == EKeys::Escape)
	{
		const UGameUserSettings* Settings = GEngine->GetGameUserSettings();
		if (bHelp) bHelp = false;
		else if (Settings && Settings->GetFullscreenMode() != EWindowMode::Windowed) ToggleFullScreen();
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
