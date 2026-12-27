#include "SPlanPage.h"

#include "Brushes/SlateColorBrush.h"
#include "Brushes/SlateNoResource.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/PlatformApplicationMisc.h"
#include "HAL/PlatformTime.h"
#include "InputCoreTypes.h"
#include "SPlanPicture.h"
#include "../StageOverlay.h"
#include "../StageUi.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/Layout/SSpacer.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "PlanPage"

namespace PlanPage
{
	using namespace Stage::Plan;

	static constexpr uint32 InkColor = 0x1b2026, SoftColor = 0x5c6873, LightColor = 0xccd5dc, BlueColor = 0x0a55c4, GreenColor = 0x0b6b3a, WhiteColor = 0xffffff;

	/** From the sizes of the web page. */
	static constexpr float Of(float Pixels) { return Pixels * PageUnit; }
	static FMargin Pad(float Left, float Top, float Right, float Bottom) { return FMargin(Of(Left), Of(Top), Of(Right), Of(Bottom)); }
	static FMargin Pad(float Sides, float Ends) { return Pad(Sides, Ends, Sides, Ends); }

	static TSharedRef<STextBlock> Words(const TAttribute<FText>& Text, float Size, bool bBold = false, uint32 Color = InkColor)
	{
		return SNew(STextBlock).Font(FontOf(Size, bBold)).ColorAndOpacity(FSlateColor(ColorOf(Color))).Text(Text);
	}
	static TAttribute<FText> Live(TFunction<FText()> Get) { return TAttribute<FText>::CreateLambda(MoveTemp(Get)); }
	static TAttribute<EVisibility> When(TFunction<bool()> Is, EVisibility There = EVisibility::SelfHitTestInvisible)
	{
		return TAttribute<EVisibility>::CreateLambda([Is = MoveTemp(Is), There] { return Is() ? There : EVisibility::Collapsed; });
	}
	/** The same, but it keeps its place while it is not there. */
	static TAttribute<EVisibility> ShownIf(TFunction<bool()> Is)
	{
		return TAttribute<EVisibility>::CreateLambda([Is = MoveTemp(Is)] { return Is() ? EVisibility::SelfHitTestInvisible : EVisibility::Hidden; });
	}
	static const FSlateBrush* Either(bool bFirst, const FSlateBrush& A, const FSlateBrush& B) { return bFirst ? &A : &B; }
	/** Black, or white on something blue. */
	static TAttribute<FSlateColor> BlackOr(TFunction<bool()> IsWhite)
	{
		return TAttribute<FSlateColor>::CreateLambda([IsWhite = MoveTemp(IsWhite)] { return FSlateColor(ColorOf(IsWhite() ? WhiteColor : InkColor)); });
	}
}

void SPlanPage::Construct(const FArguments& Args, const TSharedRef<Stage::Plan::Board>& InBoard)
{
	using namespace PlanPage;
	Board = InBoard;
	ToMode = Args._OnMode;

	const auto Filled = [](uint32 Color) { return FSlateColorBrush(ColorOf(Color)); };
	White = Filled(WhiteColor);
	Ink = Filled(InkColor);
	Light = Filled(LightColor);
	Pale = Filled(0xeef2f5);
	Blue = Filled(BlueColor);
	PaleBlue = Filled(0xe3ecf9);
	Green = Filled(GreenColor);
	Chosen = FSlateRoundedBoxBrush(ColorOf(BlueColor), Of(6));
	Holder = FSlateRoundedBoxBrush(ColorOf(0xe3ecf9), Of(8));
	None = FSlateNoResource();
	const auto Outlined = [](const FLinearColor& Fill, uint32 Color, float Round, float Thick) { return FSlateRoundedBoxBrush(Fill, Of(Round), ColorOf(Color), Of(Thick)); };
	Framed = Outlined(FLinearColor::White, InkColor, 0, 1);
	Cap = Outlined(FLinearColor::Transparent, InkColor, 4, 1);
	WhiteCap = Outlined(FLinearColor::Transparent, WhiteColor, 4, 1);
	for (const Kind K : {Kind::Given, Kind::Estimate, Kind::Clash}) Tags[int32(K)] = Outlined(FLinearColor::White, ColorOf(K, false), 0, 1.5f);
	Quiet.SetNormal(None).SetHovered(Filled(0xf5f7f9)).SetPressed(Pale).SetDisabled(None).SetNormalPadding(FMargin(0)).SetPressedPadding(FMargin(0));
	Field = FCoreStyle::Get().GetWidgetStyle<FEditableTextBoxStyle>("NormalEditableTextBox");
	const FSlateBrush Box = Outlined(FLinearColor::White, InkColor, 0, 1.5f), BlueBox = Outlined(FLinearColor::White, BlueColor, 0, 2);
	Field.SetBackgroundImageNormal(Box).SetBackgroundImageHovered(Box).SetBackgroundImageFocused(BlueBox).SetBackgroundImageReadOnly(Box);
	const FSlateBrush Thumb = FSlateRoundedBoxBrush(ColorOf(0xa9b4bd), Of(3));
	Bar.SetVerticalBackgroundImage(None).SetVerticalTopSlotImage(None).SetVerticalBottomSlotImage(None).SetNormalThumbImage(Thumb).SetHoveredThumbImage(Thumb).SetDraggedThumbImage(Thumb);

	Long.SetTopShadowBrush(None).SetBottomShadowBrush(None);

	ChildSlot
	[
		SNew(SBorder).BorderImage(&White).Padding(FMargin(0))
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[Head()]
			+ SVerticalBox::Slot().AutoHeight()[Rule(Ink, 2)]
			+ SVerticalBox::Slot().FillHeight(1)
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().FillWidth(1)[Middle()]
				+ SHorizontalBox::Slot().AutoWidth()[Rule(Ink, 2)]
				+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(Of(370))[Side()]]
			]
			+ SVerticalBox::Slot().AutoHeight()[Rule(Ink, 2)]
			+ SVerticalBox::Slot().AutoHeight()[Foot()]
		]
	];
}

TSharedRef<SWidget> SPlanPage::Rule(const FSlateBrush& Color, float Thick)
{
	using namespace PlanPage;
	return SNew(SBox).WidthOverride(Of(Thick)).HeightOverride(Of(Thick)).Visibility(EVisibility::HitTestInvisible)[SNew(SBorder).BorderImage(&Color)]; // the row or column it is in makes it long
}

TSharedRef<SWidget> SPlanPage::Press(TFunction<void()> Do, const TSharedRef<SWidget>& Inside)
{
	return SNew(SButton).ButtonStyle(&Quiet).ContentPadding(FMargin(0)).IsFocusable(false).Cursor(EMouseCursor::Hand).HAlign(HAlign_Fill).VAlign(VAlign_Fill)
		.OnClicked_Lambda([this, Do = MoveTemp(Do)] { Do(); return FReply::Handled().SetUserFocus(AsShared()); })
		[
			Inside
		];
}

// ---- The top ----
TSharedRef<SWidget> SPlanPage::Head()
{
	using namespace PlanPage;
	const TSharedRef<SHorizontalBox> Out = SNew(SHorizontalBox);
	for (int32 I = 0; I < Sheets; I++) Out->AddSlot().AutoWidth()[SheetTab(Sheet(I))];
	Out->AddSlot().FillWidth(1)[SNew(SSpacer)];
	Out->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(Pad(0, 0, 10, 0))[Modes()];
	return Out;
}

TSharedRef<SWidget> SPlanPage::Modes()
{
	using namespace PlanPage;
	static const TCHAR* const Icons[] = {TEXT("stage"), TEXT("plan"), TEXT("dmx")}; // in the order of Stage::Mode
	const TSharedRef<SHorizontalBox> Out = SNew(SHorizontalBox);
	for (int32 I = 0; I < Stage::Modes; I++)
	{
		const bool bThis = Stage::Mode(I) == Stage::Mode::Planning;
		const uint32 Color = bThis ? WhiteColor : InkColor;
		const FText Key = PLATFORM_MAC ? FText::AsNumber(I + 1) : FText::Format(LOCTEXT("Ctrl", "Ctrl {0}"), FText::AsNumber(I + 1));
		const TSharedRef<SHorizontalBox> Inside = SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(Pad(0, 0, 6, 0))[FStageUi::Icon(Icons[I], Of(16), FSlateColor(ColorOf(Color)))]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Words(FText::FromString(Stage::ModeNames[I]), 14, true, Color)];
		if (PLATFORM_MAC) Inside->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(Pad(7, 0, 1, 0))[FStageUi::Icon(TEXT("command"), Of(11), FSlateColor(ColorOf(bThis ? WhiteColor : SoftColor)))];
		Inside->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(Pad(PLATFORM_MAC ? 0 : 7, 0, 0, 0))[Words(Key, 11, false, bThis ? WhiteColor : SoftColor)];
		Out->AddSlot().AutoWidth()
		[
			Press([this, I] { if (Stage::Mode(I) != Stage::Mode::Planning) ToMode.ExecuteIfBound(Stage::Mode(I)); }, SNew(SBorder).BorderImage(bThis ? &Chosen : &None).Padding(Pad(12, 6))[Inside])
		];
	}
	return SNew(SBorder).BorderImage(&Holder).Padding(Pad(2, 2))[Out];
}

TSharedRef<SWidget> SPlanPage::SheetTab(Stage::Plan::Sheet To)
{
	using namespace PlanPage;
	const auto IsOpen = [this, To] { return Board->On() == To; };
	return Press([this, To] { Board->Go(To); }, SNew(SBox).WidthOverride(Of(155)).HeightOverride(Of(48))
	[
		SNew(SOverlay)
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
		[
			SNew(STextBlock).Font(FontOf(17, true)).Text(FText::FromString(ToText(Board->Get().Pages[size_t(To)].Name)))
			.ColorAndOpacity_Lambda([IsOpen] { return FSlateColor(ColorOf(IsOpen() ? InkColor : SoftColor)); })
		]
		+ SOverlay::Slot().VAlign(VAlign_Bottom)
		[
			SNew(SBox).HeightOverride(Of(4)).Visibility(When(IsOpen, EVisibility::HitTestInvisible))[SNew(SBorder).BorderImage(&Ink)]
		]
	]);
}

// ---- The drawing, and what lies over it ----
TSharedRef<SWidget> SPlanPage::Middle()
{
	using namespace PlanPage;
	const auto Centre = [this] { const Look& L = Board->Seen(); return Spot{L.Wide / 2, L.High / 2}; };
	const auto Square = [](const FText& Text, float Size) { return SNew(SBox).WidthOverride(Of(44)).HeightOverride(Of(44)).HAlign(HAlign_Center).VAlign(VAlign_Center)[Words(Text, Size, true)]; };
	TSharedPtr<SWidget> Hint, Scale, Zoom, Panel, Correct;
	const TSharedRef<SWidget> Out = SNew(SOverlay)
		+ SOverlay::Slot()[SAssignNew(Picture, SPlanPicture, *Board)]
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Top).Padding(Pad(16, 9, 0, 0))
		[
			SAssignNew(Hint, SVerticalBox).Visibility(EVisibility::HitTestInvisible)
			+ SVerticalBox::Slot().AutoHeight()[Words(Live([this] { return Board->Seen().bPerspective ? LOCTEXT("AsThere", "As you saw it on the stage. Drag to turn, Fit shows all of it") : FText::FromString(ToText(Board->Get().Pages[size_t(Board->On())].Hint)); }), 14, false, SoftColor)]
			+ SVerticalBox::Slot().AutoHeight().Padding(Pad(0, 3, 0, 0)) // keeps its place, or the labels would jump into it and out again
			[
				SNew(SBox).Visibility_Lambda([this] { return Board->Over().Hidden > 0 ? EVisibility::HitTestInvisible : EVisibility::Hidden; })[Words(Live([this] { return FText::Format(LOCTEXT("More", "Zoom in for {0} more"), FText::AsNumber(Board->Over().Hidden)); }), 14, false, SoftColor)]
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(Pad(16, 0, 0, 12))
		[
			SAssignNew(Scale, SBox).HeightOverride(Of(18)).Visibility(TAttribute<EVisibility>::CreateLambda([this] { return Board->Picked() || Board->Bar() <= 0 ? EVisibility::Hidden : EVisibility::HitTestInvisible; })) // the card lies there
			.WidthOverride_Lambda([this] { return FOptionalSize(Of(float(Board->Bar() * Board->Seen().K))); })
			[
				SNew(SBorder).BorderImage(&Ink).Padding(Pad(1.5f, 0, 1.5f, 1.5f))
				[
					SNew(SBorder).BorderImage(&White).Padding(FMargin(0)).HAlign(HAlign_Center).VAlign(VAlign_Center)
					[
						Words(Live([this] { return FText::Format(LOCTEXT("Bar", "{0} m"), FText::AsNumber(Board->Bar())); }), 13)
					]
				]
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Bottom).Padding(Pad(0, 0, 10, 10))
		[
			SAssignNew(Zoom, SBorder).BorderImage(&Framed).Padding(Pad(1, 1))
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()[Press([this, Centre] { Board->Zoom(1.5, Centre()); }, Square(LOCTEXT("Closer", "+"), 20))]
				+ SVerticalBox::Slot().AutoHeight()[Rule(Light)]
				+ SVerticalBox::Slot().AutoHeight()[Press([this, Centre] { Board->Zoom(1 / 1.5, Centre()); }, Square(LOCTEXT("Further", "\u2212"), 20))]
				+ SVerticalBox::Slot().AutoHeight()[Rule(Light)]
				+ SVerticalBox::Slot().AutoHeight()[Press([this] { Board->Fit(); }, Square(LOCTEXT("Fit", "Fit"), 15))]
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Top).Padding(Pad(0, 10, 10, 0))[SAssignNew(Panel, SBox).Visibility(EVisibility::SelfHitTestInvisible)[Explanation()]]
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom)[SAssignNew(Correct, SBox).Visibility(When([this] { return Board->Picked() != nullptr; }))[Card()]];
	for (const TSharedPtr<SWidget>& Over : {Hint, Scale, Zoom, Panel, Correct}) Picture->KeepClearOf(Over.ToSharedRef());
	Picture->BelongTo(AsShared());
	return Out;
}

void SPlanPage::Ignore(bool bMouse) { Picture->bDeaf = bMouse; }

void SPlanPage::Expect(const FKey& Button) { Picture->Expect(Button); }

FKey SPlanPage::LetGo() { return Picture->LetGo(); }

double SPlanPage::LastPaint() const { return Picture->LastPaint(); }

FVector2D SPlanPage::ScreenOf(const Stage::Plan::Spot& At) const { return FVector2D(Picture->GetTickSpaceGeometry().LocalToAbsolute(FVector2D(At.X, At.Y) * Stage::Plan::PageUnit)); }

FVector2D SPlanPage::FieldAt() const
{
	const FGeometry& Its = Typed->GetTickSpaceGeometry();
	return FVector2D(Its.LocalToAbsolute(FVector2D(Its.GetLocalSize()) / 2));
}

// ---- Measuring by hand ----
TSharedRef<SWidget> SPlanPage::Explanation()
{
	using namespace PlanPage;
	const auto IsOn = [this] { return Board->Tool().IsOn(); };
	const auto IsDeep = [this] { return Board->On() == Sheet::Solid; };
	const auto Sign = [](Snap Is, const FText& Name)
	{
		return SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SPlanSign, SignOf(Is, {7, 7}), 14, 14)]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(Pad(5, 0, 0, 0))[Words(Name, 14, false, SoftColor)];
	};
	const TSharedRef<SWrapBox> Signs = SNew(SWrapBox).PreferredSize(Of(222)).InnerSlotPadding(FVector2D(Of(12), Of(4)));
	Signs->AddSlot()[Sign(Snap::Corner, LOCTEXT("Corner", "Corner"))];
	Signs->AddSlot()[Sign(Snap::Middle, LOCTEXT("Middle", "Middle"))];
	Signs->AddSlot()[Sign(Snap::Mark, LOCTEXT("Mark", "End of a line"))];
	Signs->AddSlot()[Sign(Snap::Grid, LOCTEXT("Grid", "Grid, finer as you zoom in"))];
	const FText Alt = PLATFORM_MAC ? LOCTEXT("Option", "Option") : LOCTEXT("Alt", "Alt");

	return SNew(SVerticalBox).Visibility(EVisibility::SelfHitTestInvisible)
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth()
			[
				SNew(SBox).Visibility(When(IsOn))
				[
					Press([this] { Board->bHelp = !Board->bHelp; }, SNew(SBorder).BorderImage(&Framed).Padding(Pad(1, 1))
					[
						SNew(SBorder).BorderImage_Lambda([this] { return Either(Board->bHelp, PaleBlue, None); }).Padding(FMargin(0))
						[
							SNew(SBox).WidthOverride(Of(42)).HeightOverride(Of(42)).HAlign(HAlign_Center).VAlign(VAlign_Center)[Words(LOCTEXT("How", "?"), 15, true)]
						]
					])
				]
			]
			+ SHorizontalBox::Slot().AutoWidth()
			[
				Press([this] { Board->TurnOn(!Board->Tool().IsOn()); }, SNew(SBorder).BorderImage_Lambda([this, IsOn] { return Either(IsOn(), Blue, Framed); }).Padding(Pad(12, 0))
				[
					SNew(SBox).HeightOverride(Of(44)).VAlign(VAlign_Center)
					[
						SNew(SHorizontalBox)
						+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(FontOf(15, true)).Text(LOCTEXT("Measure", "Measure")).ColorAndOpacity(BlackOr(IsOn))]
						+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(Pad(8, 0, 0, 0))
						[
							SNew(SBorder).BorderImage_Lambda([this, IsOn] { return Either(IsOn(), WhiteCap, Cap); }).Padding(Pad(6, 1))[SNew(STextBlock).Font(FontOf(13)).Text(LOCTEXT("MeasureKey", "M")).ColorAndOpacity(BlackOr(IsOn))]
						]
					]
				])
			]
		]
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SBox).WidthOverride(Of(246)).Visibility(When([this, IsOn] { return IsOn() && Board->bHelp; }))
			[
				SNew(SBorder).BorderImage(&Framed).Padding(Pad(1, 10, 1, 4))
				[
					SNew(SVerticalBox)
					+ SVerticalBox::Slot().AutoHeight().Padding(Pad(11, 0, 11, 8))[SNew(STextBlock).Font(FontOf(16, true)).ColorAndOpacity(FSlateColor(ColorOf(InkColor))).WrapTextAt(Of(222)).Text(Live([this] { return FText::FromString(ToText(Board->Tool().Say())); }))]
					+ SVerticalBox::Slot().AutoHeight().Padding(Pad(11, 0, 11, 9))[Signs]
					+ SVerticalBox::Slot().AutoHeight()[Rule(Light)]
					+ SVerticalBox::Slot().AutoHeight()[HoldRow(Hold::Line, LOCTEXT("Shift", "Shift"), [IsDeep] { return IsDeep() ? LOCTEXT("Up", "Straight up from a spot") : LOCTEXT("Straight", "Straight line"); })]
					+ SVerticalBox::Slot().AutoHeight()[Rule(Light)]
					+ SVerticalBox::Slot().AutoHeight()[HoldRow(Hold::Free, Alt, [] { return LOCTEXT("Free", "Any point, no snapping"); })]
					+ SVerticalBox::Slot().AutoHeight()[Rule(Light)]
					+ SVerticalBox::Slot().AutoHeight().Padding(Pad(11, 9))
					[
						SNew(SVerticalBox)
						+ SVerticalBox::Slot().AutoHeight()[KeyRow(LOCTEXT("Esc", "Esc"), [] { return LOCTEXT("Again", "Start again"); })]
						+ SVerticalBox::Slot().AutoHeight()[KeyRow(LOCTEXT("Delete", "Delete"), [] { return LOCTEXT("RemoveLast", "Remove the last one"); })]
						+ SVerticalBox::Slot().AutoHeight()[KeyRow(LOCTEXT("Drag", "Drag"), [IsDeep] { return IsDeep() ? LOCTEXT("Turn", "Turn the drawing") : LOCTEXT("Move", "Move the drawing"); })]
					]
					+ SVerticalBox::Slot().AutoHeight()
					[
						SNew(SVerticalBox).Visibility(When([this] { return !Board->Tool().Made().empty(); }))
						+ SVerticalBox::Slot().AutoHeight()[Rule(Light)]
						+ SVerticalBox::Slot().AutoHeight()
						[
							Press([this] { Board->Clear(); }, SNew(SBox).HeightOverride(Of(44)).VAlign(VAlign_Center).Padding(Pad(11, 0))
							[
								Words(Live([this]
								{
									const int32 Count = int32(Board->Tool().Made().size());
									return Count == 1 ? LOCTEXT("RemoveOne", "Remove my measurement") : FText::Format(LOCTEXT("RemoveAll", "Remove all {0} of mine"), FText::AsNumber(Count));
								}), 15, true, BlueColor)
							])
						]
					]
				]
			]
		];
}

/** A key to hold, and at the same time a button that stays pressed. */
TSharedRef<SWidget> SPlanPage::HoldRow(Stage::Plan::Hold Which, const FText& Key, TFunction<FText()> What)
{
	using namespace PlanPage;
	const auto IsDown = [this, Which] { return Board->Tool().Is(Which); };
	return Press([this, Which] { Board->Stick(Which); }, SNew(SBorder).BorderImage_Lambda([this, IsDown] { return Either(IsDown(), Blue, None); }).Padding(Pad(11, 0))
	[
		SNew(SBox).HeightOverride(Of(43)).VAlign(VAlign_Center)
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
			[
				SNew(SBorder).BorderImage_Lambda([this, IsDown] { return Either(IsDown(), WhiteCap, Cap); }).Padding(Pad(6, 1))[SNew(STextBlock).Font(FontOf(13)).Text(Key).ColorAndOpacity(BlackOr(IsDown))]
			]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(Pad(9, 0, 0, 0))[SNew(STextBlock).Font(FontOf(14, true)).Text(Live(MoveTemp(What))).ColorAndOpacity(BlackOr(IsDown))]
		]
	]);
}

TSharedRef<SWidget> SPlanPage::KeyRow(const FText& Key, TFunction<FText()> What)
{
	using namespace PlanPage;
	return SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth().Padding(Pad(0, 2.5f))
		[
			SNew(SBox).WidthOverride(Of(62)).HAlign(HAlign_Left)[SNew(SBorder).BorderImage(&Cap).Padding(Pad(6, 1))[Words(Key, 13)]]
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Words(Live(MoveTemp(What)), 14)];
}

// ---- One measurement ----
TSharedRef<SWidget> SPlanPage::Card()
{
	using namespace PlanPage;
	/** Something about the measurement that is picked. */
	const auto Its = [this](TFunction<FText(const Reading&)> Get) { return Live([this, Get = MoveTemp(Get)] { const Reading* R = Board->Picked(); return R ? Get(*R) : FText::GetEmpty(); }); };
	const auto KindOf = [this] { const Reading* R = Board->Picked(); return R ? R->What : Kind::Given; };
	return SNew(SBorder).BorderImage(&Ink).Padding(Pad(0, 2, 2, 0))
	[
		SNew(SBorder).BorderImage(&White).Padding(Pad(16, 12, 16, 14))
		[
			SNew(SBox).WidthOverride(Of(368))
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
					[
						SNew(STextBlock).Font(FontOf(17, true)).ColorAndOpacity(FSlateColor(ColorOf(InkColor))).WrapTextAt(Of(300))
						.Text(Its([](const Reading& R) { return FText::FromString(ToText(R.Code + " \xC2\xB7 " + R.Part + ": " + Small(R.Name))); }))
					]
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Top)
					[
						Press([this] { Pick(""); }, SNew(SBox).Padding(Pad(8, 6))[Words(LOCTEXT("Close", "Close"), 16, true)])
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(Pad(0, 4, 0, 0))
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().FillWidth(1)[Words(Its([](const Reading& R) { return FText::FromString(ToText(R.Text + " m")); }), 30, true)]
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
					[
						SNew(SBorder).BorderImage_Lambda([this, KindOf]() -> const FSlateBrush* { return &Tags[int32(KindOf())]; }).Padding(Pad(9, 3))
						[
							SNew(STextBlock).Font(FontOf(14, true)).ColorAndOpacity_Lambda([KindOf] { return FSlateColor(ColorOf(ColorOf(KindOf(), false))); })
							.Text(Its([](const Reading& R) { return R.What == Kind::Estimate ? LOCTEXT("Estimate", "Estimate") : R.What == Kind::Clash ? LOCTEXT("Clash", "Sources differ") : LOCTEXT("Given", "From the plan"); }))
						]
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(Pad(0, 6, 0, 10))
				[
					SNew(STextBlock).Font(FontOf(16)).ColorAndOpacity(FSlateColor(ColorOf(InkColor))).WrapTextAt(Of(366)).Text(Its([](const Reading& R) { return FText::FromString(ToText(R.Why)); }))
				]
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Words(LOCTEXT("Real", "Real size"), 16, true)]
					+ SHorizontalBox::Slot().AutoWidth().Padding(Pad(10, 0))
					[
						SNew(SBox).WidthOverride(Of(110))
						[
							SAssignNew(Typed, SEditableTextBox).Style(&Field).Font(FontOf(18, true)).ForegroundColor(FSlateColor(ColorOf(InkColor))).FocusedForegroundColor(FSlateColor(ColorOf(InkColor)))
							.Padding(Pad(10, 8)).HintText(LOCTEXT("Empty", "0.00"))
							.OnTextChanged_Lambda([this](const FText& Text) { if (!bFilling && Board->Picked()) Board->Fix(Board->Picked()->Code, TCHAR_TO_UTF8(*Text.ToString())); })
							.OnTextCommitted_Lambda([this](const FText&, ETextCommit::Type How) { if (How == ETextCommit::OnEnter) Pick(""); })
						]
					]
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Words(LOCTEXT("Metres", "m"), 16, true)]
				]
			]
		]
	];
}

bool SPlanPage::IsTyping() const { return Typed && Typed->HasKeyboardFocus(); }

void SPlanPage::Pick(const std::string& Code)
{
	Board->Pick(Code);
	if (IsTyping()) FSlateApplication::Get().SetKeyboardFocus(AsShared());
}

// ---- The list ----
TSharedRef<SWidget> SPlanPage::Side()
{
	using namespace PlanPage;
	const Drawing& About = Board->Get();
	const TSharedRef<SScrollBox> Out = SNew(SScrollBox).Style(&Long).ScrollBarStyle(&Bar).ScrollBarThickness(FVector2D(Of(6), Of(6)));
	const auto Title = [&Out](const FText& Name, float Below)
	{
		Out->AddSlot().Padding(Pad(16, 18, 16, Below))[Words(Name, 19, true)];
	};
	Title(LOCTEXT("First", "Please check these first"), 2);
	Out->AddSlot().Padding(Pad(16, 0, 16, 7))
	[
		SNew(STextBlock).Font(FontOf(15)).ColorAndOpacity(FSlateColor(ColorOf(SoftColor))).WrapTextAt(Of(330)).Text(LOCTEXT("Why", "They are estimates that decide the most, or sources that differ."))
	];
	Out->AddSlot()[Rule(Ink, 1.5f)];
	for (const std::string& Code : About.First)
		if (const Reading* R = About.Find(Code)) Out->AddSlot()[Row(*R, true)];
	const std::string* Part = nullptr;
	for (const Reading& R : About.Readings)
	{
		if (!Part || *Part != R.Part)
		{
			Part = &R.Part;
			Title(FText::FromString(ToText(R.Part)), 6);
			Out->AddSlot()[Rule(Ink, 1.5f)];
		}
		Out->AddSlot()[Row(R, false)];
	}
	Out->AddSlot()[SNew(SSpacer).Size(FVector2D(1, Of(20)))];
	return Out;
}

TSharedRef<SWidget> SPlanPage::Row(const Stage::Plan::Reading& R, bool bWithPart)
{
	using namespace PlanPage;
	const std::string Code = R.Code;
	const FText Name = FText::FromString(ToText(bWithPart ? R.Part + ": " + Small(R.Name) : R.Name));
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()
		[
			Press([this, Code] { Pick(Code); }, SNew(SBorder).BorderImage_Lambda([this, Code] { return Either(Board->Picked() && Board->Picked()->Code == Code, Pale, None); }).Padding(Pad(16, 11))
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(Of(42))[Words(FText::FromString(ToText(R.Code)), 16, true)]]
				+ SHorizontalBox::Slot().FillWidth(1)[SNew(STextBlock).Font(FontOf(16)).ColorAndOpacity(FSlateColor(ColorOf(InkColor))).AutoWrapText(true).Text(Name)]
				+ SHorizontalBox::Slot().AutoWidth().Padding(Pad(8, 0, 0, 0))
				[
					// A correction takes the place of the number, so that nothing in the list moves
					SNew(SBox).MinDesiredWidth(Of(60))
					[
						SNew(SOverlay)
						+ SOverlay::Slot().HAlign(HAlign_Right)
						[
							SNew(SBox).Visibility(ShownIf([this, Code] { return Board->Fixed(Code) <= 0; }))
							[
								Words(FText::FromString(ToText(R.Text)), 17, true, ColorOf(R.What, false))
							]
						]
						+ SOverlay::Slot().HAlign(HAlign_Right)
						[
							SNew(SBox).Visibility(ShownIf([this, Code] { return Board->Fixed(Code) > 0; }))
							[
								Words(Live([this, Code] { return FText::FromString(ToText("\xE2\x86\x92 " + Metres(Board->Fixed(Code)))); }), 17, true, GreenColor)
							]
						]
					]
				]
			])
		]
		+ SVerticalBox::Slot().AutoHeight()[Rule(Light)];
}

// ---- The bottom ----
TSharedRef<SWidget> SPlanPage::Foot()
{
	using namespace PlanPage;
	const auto Entry = [](uint32 Color, bool bDashes, const FText& Name)
	{
		std::vector<Stroke> Line;
		if (bDashes)
			for (const double X : {0., 8., 16.}) Line.push_back({{X, 5}, {X + 5, 5}, Color, 2});
		else Line.push_back({{0, 5}, {26, 5}, Color, 2});
		return SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(Pad(0, 0, 5, 0))[SNew(SPlanSign, Line, 26, 10)]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Words(Name, 14, false, Color)];
	};
	const TSharedRef<SWrapBox> Out = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(Of(16), Of(2)));
	Out->AddSlot().VAlign(VAlign_Center)[Words(FText::Format(LOCTEXT("Title", "{0}, stage"), FText::FromString(ToText(Board->Get().Title))), 14, true)];
	Out->AddSlot().VAlign(VAlign_Center)[Words(FText::Format(LOCTEXT("Date", "Metres, {0}"), FText::FromString(ToText(Board->Get().Date))), 14)];
	Out->AddSlot().VAlign(VAlign_Center)[Entry(InkColor, false, LOCTEXT("GivenLine", "From the plan"))];
	Out->AddSlot().VAlign(VAlign_Center)[Entry(ColorOf(Kind::Estimate, false), true, LOCTEXT("EstimateLine", "\u2248 Estimate, check before building"))];
	Out->AddSlot().VAlign(VAlign_Center)[Words(LOCTEXT("ClashLine", "\u2260 Sources differ"), 14, false, ColorOf(Kind::Clash, false))];
	Out->AddSlot().VAlign(VAlign_Center)[SNew(SBox).Visibility(ShownIf([this] { return !Board->Tool().Made().empty(); }))[Entry(BlueColor, false, LOCTEXT("OwnLine", "Measured by you in this drawing"))]];

	return SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(Pad(14, 8, 14, 9))[Out]
		+ SHorizontalBox::Slot().AutoWidth()
		[
			// Its place is always there, wide enough for its longest text, and it is no higher than the rest
			SNew(SBox).MinDesiredWidth(Of(270)).HAlign(HAlign_Right).Visibility(ShownIf([this] { return Board->Fixes() > 0; }))
			[
				Press([this] { Copy(); }, SNew(SBorder).BorderImage(&Green).Padding(Pad(16, 0))
				[
					SNew(SBox).VAlign(VAlign_Center)
					[
						Words(Live([this]
						{
							if (FPlatformTime::Seconds() - CopiedAt < 3) return LOCTEXT("Copied", "Copied, paste it in a message");
							const int32 Count = int32(Board->Fixes());
							return Count == 1 ? LOCTEXT("CopyOne", "Copy 1 correction") : FText::Format(LOCTEXT("CopyAll", "Copy {0} corrections"), FText::AsNumber(Count));
						}), 16, true, WhiteColor)
					]
				])
			]
		];
}

void SPlanPage::Copy()
{
	FPlatformApplicationMisc::ClipboardCopy(*Stage::Plan::ToText(Board->Letter()));
	CopiedAt = FPlatformTime::Seconds();
}

// ---- The hand and the keys ----
void SPlanPage::Tick(const FGeometry& Geometry, const double Now, const float Seconds)
{
	SCompoundWidget::Tick(Geometry, Now, Seconds);
	const Stage::Plan::Reading* R = Board->Picked();
	const std::string Code = R ? R->Code : "";
	if (Code == Shown) return;
	Shown = Code;
	const double Size = Board->Fixed(Code);
	TGuardValue<bool> Filling(bFilling, true);
	Typed->SetText(Size > 0 ? FText::FromString(FString::SanitizeFloat(Size)) : FText::GetEmpty());
}

FReply SPlanPage::OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event) { return FReply::Handled().SetUserFocus(AsShared()); }

FReply SPlanPage::OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event) { return Picture->Join(Event); } // for a drag from the stage that comes in beside the drawing

FReply SPlanPage::OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event)
{
	using namespace Stage::Plan;
	const FKey Key = Event.GetKey();
	if (IsTyping()) // the field takes the letters and digits. What it leaves is not for the drawing either
	{
		if (Key != EKeys::Escape) return FReply::Unhandled();
		Pick("");
		return FReply::Handled();
	}
	if (Event.IsCommandDown() || Event.IsControlDown())
	{
		if (Key == EKeys::One || Key == EKeys::Three) // as on the stage
		{
			ToMode.ExecuteIfBound(Key == EKeys::One ? Stage::Mode::Stage : Stage::Mode::Dmx);
			return FReply::Handled();
		}
		if (Key != EKeys::Z || Event.IsShiftDown()) return FReply::Unhandled(); // Command-Q and the like
		Board->Undo();
		return FReply::Handled();
	}
	const auto Closer = [this](double By) { const Look& L = Board->Seen(); Board->Zoom(By, {L.Wide / 2, L.High / 2}); };
	if (Key == EKeys::Equals || Key == EKeys::Add) Closer(1.25);
	if (Key == EKeys::Hyphen || Key == EKeys::Subtract) Closer(1 / 1.25);
	if (Event.IsRepeat()) return FReply::Handled();
	if (Key == EKeys::LeftAlt || Key == EKeys::RightAlt) Board->Hold(Hold::Free, true);
	if (Key == EKeys::LeftShift || Key == EKeys::RightShift) Board->Hold(Hold::Line, true);
	const FKey Numbers[] = {EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four};
	for (int32 I = 0; I < Sheets; I++)
		if (Key == Numbers[I]) Board->Go(Sheet(I));
	if (Key == EKeys::Zero || Key == EKeys::Home) Board->Fit();
	if (Key == EKeys::M) Board->TurnOn(!Board->Tool().IsOn());
	if (Key == EKeys::H) Board->bHelp = !Board->bHelp;
	if (Key == EKeys::F) ToggleFullScreen();
	if (Key == EKeys::BackSpace || Key == EKeys::Delete) Board->Undo();
	if (Key == EKeys::Escape && !Board->Restart())
	{
		if (Board->Picked()) Pick("");
		else ToMode.ExecuteIfBound(Stage::Mode::Stage);
	}
	return FReply::Handled();
}

FReply SPlanPage::OnKeyUp(const FGeometry& Geometry, const FKeyEvent& Event)
{
	using namespace Stage::Plan;
	const FKey Key = Event.GetKey();
	if (Key == EKeys::LeftAlt || Key == EKeys::RightAlt) Board->Hold(Hold::Free, false);
	if (Key == EKeys::LeftShift || Key == EKeys::RightShift) Board->Hold(Hold::Line, false);
	return FReply::Handled();
}

void SPlanPage::OnFocusLost(const FFocusEvent& Event)
{
	// Or a key that is let go in another window would stay down forever
	Board->Hold(Stage::Plan::Hold::Free, false);
	Board->Hold(Stage::Plan::Hold::Line, false);
}

#undef LOCTEXT_NAMESPACE
