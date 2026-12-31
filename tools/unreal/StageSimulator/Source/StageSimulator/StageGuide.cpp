#include "StageGuide.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "LastPicked.h"
#include "StageStyle.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SCanvas.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "StageGuide"

static constexpr float CardWide = 310, Edge = 12, RingGap = 5; // units of the window

static bool bGuideRests = false;

bool SStageGuide::IsNew() { return !bGuideRests && !FLastPicked::IsATest() && FLastPicked::Read(FLastPicked::Guided).IsEmpty(); }

void SStageGuide::Construct(const FArguments& Args)
{
	Paper = FSlateRoundedBoxBrush(StageStyle::Ink, 12.f);
	Ring = FSlateRoundedBoxBrush(FLinearColor::Transparent, 14.f, StageStyle::Ink, 2.f);
	Dot = FSlateRoundedBoxBrush(FLinearColor::White, 3.5f);
	const auto Style = [](const FLinearColor& Back, const FLinearColor& Over)
	{
		return FButtonStyle().SetNormal(FSlateRoundedBoxBrush(Back, 7.f)).SetHovered(FSlateRoundedBoxBrush(Over, 7.f)).SetPressed(FSlateRoundedBoxBrush(Over, 7.f)).SetNormalPadding(FMargin(0)).SetPressedPadding(FMargin(0));
	};
	Dark = Style(StageStyle::OnInk, StageStyle::Line);
	Light = Style(FLinearColor::Transparent, StageStyle::OnInk.CopyWithNewOpacity(.12f));
	const auto Press = [this](const TAttribute<FText>& Words, const FButtonStyle* Its, const FLinearColor& Letters, TFunction<void()> Do) -> TSharedRef<SWidget>
	{
		return SNew(SButton).ButtonStyle(Its).ContentPadding(FMargin(12, 6)).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.OnClicked_Lambda([this, Do = MoveTemp(Do)]
			{
				Do();
				return OnPress ? OnPress() : FReply::Handled();
			})
			[
				SNew(STextBlock).Font(StageStyle::Font(12, true)).ColorAndOpacity(Letters).Text(Words)
			];
	};
	const TSharedRef<SHorizontalBox> Dots = SNew(SHorizontalBox);
	for (int32 I = 0; I < Stage::GuideCount; I++)
		Dots->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 5, 0)
		[
			SNew(SBox).WidthOverride(7).HeightOverride(7)[SNew(SImage).Image(&Dot).ColorAndOpacity_Lambda([this, I] { return FSlateColor(StageStyle::OnInk.CopyWithNewOpacity(I <= Step ? 1 : .2f)); })]
		];
	const auto IsLast = [this] { return Step == Stage::GuideCount - 1; };
	SetVisibility(TAttribute<EVisibility>::CreateLambda([this] { return Step >= 0 ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; }));
	ChildSlot
	[
		SNew(SCanvas).Visibility_Lambda([this] { return IsThere() ? EVisibility::SelfHitTestInvisible : EVisibility::Hidden; })
		+ SCanvas::Slot()
		.Position(TAttribute<FVector2D>::CreateLambda([this] { FVector2D At, Size; return Place(At, Size) ? At : FVector2D::ZeroVector; }))
		.Size(TAttribute<FVector2D>::CreateLambda([this] { FVector2D At, Size; return Place(At, Size) ? Size : FVector2D::ZeroVector; }))
		[
			SNew(SImage).Image(&Ring).Visibility(EVisibility::HitTestInvisible)
		]
		+ SCanvas::Slot()
		.Position(TAttribute<FVector2D>::CreateLambda([this] { return CardAt(); }))
		.Size(TAttribute<FVector2D>::CreateLambda([this] { return Card ? FVector2D(Card->GetDesiredSize()) : FVector2D(CardWide, 120); }))
		[
			SAssignNew(Card, SBox).WidthOverride(CardWide)
			[
				SNew(SBorder).BorderImage(&Paper).Padding(FMargin(16, 14))
				[
					SNew(SVerticalBox)
					+ SVerticalBox::Slot().AutoHeight()[SNew(STextBlock).Font(StageStyle::Font(15, true)).ColorAndOpacity(StageStyle::OnInk).Text_Lambda([this] { return Step >= 0 ? FText::FromString(Stage::GuideSteps[Step].Title) : FText(); })]
					+ SVerticalBox::Slot().AutoHeight().Padding(0, 5, 0, 12)
					[
						SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::OnInk).WrapTextAt(CardWide - 32)
						.Text_Lambda([this] { return Words(); })
					]
					+ SVerticalBox::Slot().AutoHeight()
					[
						SNew(SHorizontalBox)
						+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)[Dots]
						+ SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 6, 0)
						[
							SNew(SBox).Visibility_Lambda([IsLast] { return IsLast() ? EVisibility::Collapsed : EVisibility::SelfHitTestInvisible; })[Press(LOCTEXT("Skip", "Skip"), &Light, StageStyle::OnInk, [this] { End(); })]
						]
						+ SHorizontalBox::Slot().AutoWidth()[Press(TAttribute<FText>::CreateLambda([IsLast] { return IsLast() ? LOCTEXT("Done", "Done") : LOCTEXT("Next", "Next"); }), &Dark, StageStyle::Ink, [this] { Next(); })]
					]
				]
			]
		]
	];
}

FText SStageGuide::Words() const
{
	if (Step < 0) return FText();
	const Stage::GuideStep& Its = Stage::GuideSteps[Step];
	if (!bTried || !*Its.Done) return FText::FromString(Its.Says);
	return FText::FromString(Step == 1 && Seen && Seen().Mode == 0 ? Stage::GuideBack : Its.Done);
}

void SStageGuide::Rest(bool bIt) { bGuideRests = bIt; }

void SStageGuide::Go(int32 To)
{
	Step = FMath::Clamp(To, 0, Stage::GuideCount - 1);
	bTried = bCovered = false;
	if (Prepare) Prepare(Step);
	if (Seen) Was = Seen();
}

void SStageGuide::Next()
{
	if (Step >= Stage::GuideCount - 1) End();
	else Go(Step + 1);
}

void SStageGuide::End(bool bForGood)
{
	if (Step >= 0 && bForGood) FLastPicked::Keep(FLastPicked::Guided, TEXT("yes"));
	Step = -1;
}

void SStageGuide::Tick(const FGeometry& Geometry, const double Time, const float Seconds)
{
	SCompoundWidget::Tick(Geometry, Time, Seconds);
	if (Step < 0 || !Seen) return;
	const Stage::GuideSeen Its = Seen();
	const bool bNow = Covered && Covered(), bEnds = bCovered && !bNow;
	bCovered = bNow;
	if (bNow || bEnds) Was = Its; // what moves the camera then is not somebody's hand
	else bTried |= Stage::HasDone(Step, Was, Its);
}

bool SStageGuide::Place(FVector2D& At, FVector2D& Size) const
{
	const TSharedPtr<SWidget> Its = Places.IsValidIndex(Step) ? Places[Step].Pin() : nullptr;
	if (!Its) return false;
	const FGeometry &Mine = GetTickSpaceGeometry(), &There = Its->GetTickSpaceGeometry();
	const FVector2D Room(Mine.GetLocalSize()), From(Mine.AbsoluteToLocal(There.LocalToAbsolute(FVector2D::ZeroVector))), To(Mine.AbsoluteToLocal(There.LocalToAbsolute(FVector2D(There.GetLocalSize()))));
	if (To.X - From.X < 1 || To.Y - From.Y < 1) return false;
	At = FVector2D(FMath::Max(3., From.X - RingGap), FMath::Max(3., From.Y - RingGap));
	Size = FVector2D(FMath::Min(Room.X - 3, To.X + RingGap), FMath::Min(Room.Y - 3, To.Y + RingGap)) - At;
	return Size.X > 0 && Size.Y > 0;
}

FVector2D SStageGuide::CardAt() const
{
	const FVector2D Room(GetTickSpaceGeometry().GetLocalSize()), Its = Card ? FVector2D(Card->GetDesiredSize()) : FVector2D(CardWide, 120);
	FVector2D At((Room.X - Its.X) / 2, 70), Ringed, Size;
	if (Place(Ringed, Size))
	{
		if (Ringed.X > Room.X * .5) At = FVector2D(Ringed.X - Its.X - 20, Ringed.Y); // beside the panel on the right
		else At = FVector2D(Ringed.X + Size.X / 2 - Its.X / 2, FMath::Min(Ringed.Y - 16, Room.Y - (Below ? Below() : 0)) - Its.Y);
	}
	return FVector2D(FMath::Clamp(At.X, double(Edge), FMath::Max(double(Edge), Room.X - Its.X - Edge)), FMath::Clamp(At.Y, double(Edge), FMath::Max(double(Edge), Room.Y - Its.Y - Edge)));
}

#undef LOCTEXT_NAMESPACE
