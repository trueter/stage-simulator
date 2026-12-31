#include "StageUi.h"

#include "Brushes/SlateImageBrush.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "HAL/FileManager.h"
#include "Misc/Paths.h"
#include "StageCheck.h"
#include "StageStyle.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SMenuAnchor.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SNullWidget.h"
#include "Widgets/SOverlay.h"
#include "Widgets/SToolTip.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "StageUi"

namespace StageUiParts
{
	static constexpr float High = 30, NameWide = 104, SaysWide = 50, DropWide = 210, DropHigh = 420; // units of the window

	/** Slate keeps only pointers to brushes and styles, so these live as long as the app. */
	static const FButtonStyle& Quiet()
	{
		static const FButtonStyle Its = StageStyle::Quiet();
		return Its;
	}
	static const FButtonStyle& Solid()
	{
		static const FButtonStyle Its = StageStyle::Button();
		return Its;
	}
	/** Of the drawing in Planning, which is dark on white. */
	static FLinearColor PaperInk(float Strong = 1) { return FLinearColor::FromSRGBColor(FColor(0x1b, 0x20, 0x26)).CopyWithNewOpacity(Strong); }
	static FLinearColor PaperBlue(float Strong = 1) { return FLinearColor::FromSRGBColor(FColor(0x0a, 0x55, 0xc4)).CopyWithNewOpacity(Strong); }
	static const FButtonStyle& PaperQuiet()
	{
		static const FButtonStyle Its = StageStyle::Quiet().SetHovered(FSlateRoundedBoxBrush(PaperBlue(.1f), 6.f)).SetPressed(FSlateRoundedBoxBrush(PaperBlue(.2f), 6.f));
		return Its;
	}
	static const FSlateBrush& PaperHolder()
	{
		static const FSlateBrush Its = FSlateRoundedBoxBrush(FLinearColor::FromSRGBColor(FColor(0xe3, 0xec, 0xf9)), 8.f);
		return Its;
	}
	static const FSlateBrush& Holder()
	{
		static const FSlateBrush Its = FSlateRoundedBoxBrush(StageStyle::Deep.CopyWithNewOpacity(.8f), 8.f);
		return Its;
	}
	static const FSlateBrush& List()
	{
		static const FSlateBrush Its = FSlateRoundedBoxBrush(StageStyle::Ground, 8.f, StageStyle::Line, 1.f);
		return Its;
	}
	/** app.ts writes the pictures from the page's icons.ts. White, so that they take any colour. */
	static const FSlateBrush* Picture(const TCHAR* Name, const FVector2D& Size)
	{
		static TMap<FString, TSharedPtr<FSlateBrush>> All;
		TSharedPtr<FSlateBrush>& Its = All.FindOrAdd(FString::Printf(TEXT("%s %.0f"), Name, Size.Y));
		if (!Its)
		{
			const FString File = FPaths::ProjectContentDir() / TEXT("Data/Icons") / (FString(Name) + TEXT(".svg"));
			if (IFileManager::Get().FileExists(*File)) Its = MakeShared<FSlateVectorImageBrush>(File, Size);
			else Its = MakeShared<FSlateBrush>();
		}
		return Its.Get();
	}
	/** The dropdown that is open. Slate closes one only when the keys go elsewhere, and here they stay with the stage. */
	static TWeakPtr<SMenuAnchor>& OpenList()
	{
		static TWeakPtr<SMenuAnchor> Its;
		return Its;
	}
	static bool Is(const TFunction<bool()>& Lit) { return Lit && Lit(); }
}

// ---- Small things ----
bool FStageUi::CloseList()
{
	const TSharedPtr<SMenuAnchor> Its = StageUiParts::OpenList().Pin();
	StageUiParts::OpenList().Reset();
	if (!Its || !Its->IsOpen()) return false;
	Its->SetIsOpen(false);
	return true;
}

FReply FStageUi::Done() const
{
	CloseList();
	if (OnUse) OnUse();
	FReply Out = FReply::Handled();
	if (const TSharedPtr<SWidget> To = Home.Pin()) Out.SetUserFocus(To.ToSharedRef());
	return Out;
}

TSharedRef<SWidget> FStageUi::Heading(const FText& Name)
{
	return SNew(SBox).Padding(FMargin(0, 14, 0, 7)).Visibility(EVisibility::HitTestInvisible)[SNew(STextBlock).Font(StageStyle::Font(11, true)).ColorAndOpacity(StageStyle::Soft).Text(Name)];
}

TSharedRef<SWidget> FStageUi::Words(const TAttribute<FText>& Text, const TAttribute<FSlateColor>& Colour)
{
	return SNew(STextBlock).Font(StageStyle::Font(11)).AutoWrapText(true).ColorAndOpacity(Colour).Text(Text).Visibility_Lambda([Text] { return Text.Get().IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; });
}

TSharedRef<SWidget> FStageUi::Words(const TAttribute<FText>& Text) { return Words(Text, FSlateColor(StageStyle::Soft)); }

TSharedRef<SWidget> FStageUi::Icon(const TCHAR* Name, float Size) { return Icon(Name, Size, FSlateColor::UseForeground()); }

TSharedRef<SWidget> FStageUi::Icon(const TCHAR* Name, float Size, const TAttribute<FSlateColor>& Colour) { return Icon(Name, FVector2D(Size, Size), Colour); }

TSharedRef<SWidget> FStageUi::Icon(const TCHAR* Name, const FVector2D& Size, const TAttribute<FSlateColor>& Colour)
{
	return SNew(SBox).WidthOverride(Size.X).HeightOverride(Size.Y).Visibility(EVisibility::HitTestInvisible)[SNew(SImage).Image(StageUiParts::Picture(Name, Size)).ColorAndOpacity(Colour)];
}

TSharedRef<SWidget> FStageUi::When(TFunction<bool()> Is, const TSharedRef<SWidget>& Its)
{
	return SNew(SBox).Visibility_Lambda([Is = MoveTemp(Is)] { return Is() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[Its];
}

FText FStageUi::WithCommand(int32 Digit)
{
	return FText::Format(PLATFORM_MAC ? LOCTEXT("Command", "Command {0}") : LOCTEXT("Control", "Control {0}"), FText::AsNumber(Digit));
}

TSharedPtr<IToolTip> FStageUi::Hint(const TAttribute<FText>& Text)
{
	if (!Text.IsBound() && Text.Get().IsEmpty()) return nullptr;
	return SNew(SToolTip).BorderImage(&StageUiParts::List()).TextMargin(FMargin(9, 6))[SNew(STextBlock).Font(StageStyle::Font(11)).ColorAndOpacity(StageStyle::Ink).Text(Text).WrapTextAt_Static(&SToolTip::GetToolTipWrapWidth)]; // its own text would be black on white
}

// ---- One of a few ----
TSharedRef<SWidget> FStageUi::Choice(const FChoice& One, EFace Face, bool bStacked, float Sides) const
{
	const TFunction<bool()> Lit = One.Lit;
	const bool bPaper = Face == EFace::Paper;
	const auto Colour = [Lit, Face, bPaper]
	{
		if (bPaper) return FSlateColor(StageUiParts::Is(Lit) ? FLinearColor::White : StageUiParts::PaperInk());
		return FSlateColor(!StageUiParts::Is(Lit) ? StageStyle::Ink : Face == EFace::Framed ? StageStyle::On : StageStyle::OnInk);
	};
	const FLinearColor Fill = bPaper ? StageUiParts::PaperBlue() : Face == EFace::Filled ? StageStyle::On : Face == EFace::White ? StageStyle::Ink : StageStyle::On.CopyWithNewOpacity(.15f);
	const FLinearColor Edge = bPaper ? StageUiParts::PaperBlue() : Face == EFace::Framed ? StageStyle::On : StageStyle::Ink;
	const TSharedRef<STextBlock> Name = SNew(STextBlock).Font(StageStyle::Font(bStacked ? 11 : 12)).Text(One.Name).ColorAndOpacity_Lambda(Colour);
	TSharedRef<SWidget> Inside = Name;
	if (One.Icon && One.Wide > 0) Inside = Icon(One.Icon, FVector2D(One.Wide, 24) * .85, TAttribute<FSlateColor>::CreateLambda(Colour));
	else if (One.Icon && bStacked)
		Inside = SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 0, 0, 3)[Icon(One.Icon, 18, TAttribute<FSlateColor>::CreateLambda(Colour))]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[Name];
	else if (One.Icon)
		Inside = SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 6, 0)[Icon(One.Icon, 16, TAttribute<FSlateColor>::CreateLambda(Colour))]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Name];
	if (One.Digit)
	{
		const auto Fainter = [Colour] { return FSlateColor(Colour().GetSpecifiedColor().CopyWithNewOpacity(.6f)); };
		const TSharedRef<SHorizontalBox> With = SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Inside];
		if (PLATFORM_MAC) With->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(6, 0, 1, 0)[Icon(TEXT("command"), 10, TAttribute<FSlateColor>::CreateLambda(Fainter))];
		With->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(PLATFORM_MAC ? 0 : 4, 0, 0, 0)
		[
			SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity_Lambda(Fainter).Text(PLATFORM_MAC ? FText::AsNumber(One.Digit) : FText::Format(LOCTEXT("Ctrl", "Ctrl {0}"), FText::AsNumber(One.Digit)))
		];
		Inside = With;
	}
	return SNew(SOverlay)
		+ SOverlay::Slot()[SNew(SStageLitFrame).Fill(Fill).Edge(Edge).Visibility_Lambda([Lit] { return StageUiParts::Is(Lit) ? EVisibility::HitTestInvisible : EVisibility::Hidden; })]
		+ SOverlay::Slot()
		[
			SNew(SButton).ButtonStyle(bPaper ? &StageUiParts::PaperQuiet() : &StageUiParts::Quiet()).ContentPadding(FMargin(Sides, bStacked ? 6 : 5)).HAlign(HAlign_Center).VAlign(VAlign_Center).IsFocusable(false).Cursor(EMouseCursor::Hand).ToolTip(Hint(One.Digit ? TAttribute<FText>(WithCommand(One.Digit)) : One.Tip))
			.OnClicked_Lambda([Ui = *this, Press = One.Press] { Press(); return Ui.Done(); })
			[
				Inside
			]
		];
}

TSharedRef<SWidget> FStageUi::Group(const TArray<FChoice>& All, EFace Face, bool bStacked) const
{
	const TSharedRef<SHorizontalBox> Inside = SNew(SHorizontalBox);
	for (const FChoice& One : All)
	{
		// A longer name gets more room, so that none is cut off
		const float Share = 3 + (One.Wide > 0 ? 8 : float(One.Name.Get().ToString().Len())) + (One.Icon && !bStacked ? 3 : 0) + (!One.Digit ? 0 : PLATFORM_MAC ? 3 : 7);
		Inside->AddSlot().FillWidth(bStacked ? 1.f : Share).Padding(1, 0)[Choice(One, Face, bStacked)];
	}
	return SNew(SBorder).BorderImage(Face == EFace::Paper ? &StageUiParts::PaperHolder() : &StageUiParts::Holder()).Padding(FMargin(2, 3)).Visibility(EVisibility::SelfHitTestInvisible)[Inside];
}

TArray<FStageUi::FChoice> FStageUi::Modes(TFunction<void(Stage::Mode)> Go, TFunction<Stage::Mode()> Now)
{
	static const TCHAR* const Icons[] = {TEXT("stage"), TEXT("plan"), TEXT("dmx")}; // in the order of Stage::Mode
	TArray<FChoice> Out;
	for (int32 I = 0; I < Stage::Modes; I++)
	{
		const Stage::Mode Its = Stage::Mode(I);
		Out.Add({FText::FromString(Stage::ModeNames[I]), [Go, Its] { Go(Its); }, [Now, Its] { return Now() == Its; }, Icons[I], FText(), I + 1});
	}
	return Out;
}

TSharedRef<SWidget> FStageUi::Chips(const TArray<FChoice>& All) const
{
	const TSharedRef<SWrapBox> Inside = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(5, 5));
	for (const FChoice& One : All) Inside->AddSlot()[SNew(SBorder).BorderImage(&StageUiParts::Solid().Normal).Padding(FMargin(0)).Visibility(EVisibility::SelfHitTestInvisible)[Choice(One, EFace::Filled, false, 9)]]; // each on its own ground, or their words would run together
	return Inside;
}

// ---- A dropdown ----
TSharedRef<SWidget> FStageUi::Drop(const FText& Name, const TArray<FText>& Names, TFunction<int32()> Now, TFunction<void(int32)> Choose, const FText& Else) const
{
	return Drop(Name, [Names] { return Names; }, MoveTemp(Now), MoveTemp(Choose), Else);
}

TSharedRef<SWidget> FStageUi::Drop(const FText& Name, TFunction<TArray<FText>()> Names, TFunction<int32()> Now, TFunction<void(int32)> Choose, const FText& Else) const
{
	const TSharedRef<SMenuAnchor> Anchor = SNew(SMenuAnchor).Placement(MenuPlacement_BelowRightAnchor).Method(EPopupMethod::UseCurrentWindow);
	const TWeakPtr<SMenuAnchor> Its = Anchor;
	Anchor->SetMenuContent(SNullWidget::NullWidget);
	Anchor->SetContent(
		SNew(SButton).ButtonStyle(&StageUiParts::Solid()).ContentPadding(FMargin(10, 5)).VAlign(VAlign_Center).IsFocusable(false).Cursor(EMouseCursor::Hand)
		.OnClicked_Lambda([Ui = *this, Its, Names, Now, Choose]
		{
			if (Ui.OnUse) Ui.OnUse();
			const TSharedPtr<SMenuAnchor> Of = Its.Pin();
			if (!Of) return FReply::Handled();
			if (Of->IsOpen())
			{
				return Ui.Done(); // closes it
			}
			CloseList(); // another one
			const TSharedRef<SScrollBox> Rows = SNew(SScrollBox).ConsumeMouseWheel(EConsumeMouseWheel::Always).OnUserScrolled_Lambda([Use = Ui.OnUse](float) { if (Use) Use(); });
			const TArray<FText> All = Names();
			for (int32 I = 0; I < All.Num(); I++)
				Rows->AddSlot()
				[
					SNew(SButton).ButtonStyle(&StageUiParts::Quiet()).ContentPadding(FMargin(10, 5)).HAlign(HAlign_Left).IsFocusable(false).Cursor(EMouseCursor::Hand)
					.OnClicked_Lambda([Ui, Choose, I]
					{
						Choose(I);
						return Ui.Done();
					})
					[
						SNew(STextBlock).Font(StageStyle::Font(12)).Text(All[I]).ColorAndOpacity(I == Now() ? StageStyle::On : StageStyle::Ink)
					]
				];
			Of->SetMenuContent(SNew(SBorder).BorderImage(&StageUiParts::List()).Padding(FMargin(4))[SNew(SBox).MinDesiredWidth(StageUiParts::DropWide - 8).MaxDesiredHeight(StageUiParts::DropHigh)[Rows]]);
			Of->SetIsOpen(true, false); // the keys stay with the stage
			StageUiParts::OpenList() = Of;
			return FReply::Handled();
		})
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)
			[
				SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Ink).OverflowPolicy(ETextOverflowPolicy::Ellipsis).Text_Lambda([Names, Now, Else = Else.IsEmpty() ? LOCTEXT("None", "None") : Else]
				{
					const TArray<FText> All = Names();
					const int32 At = Now();
					return All.IsValidIndex(At) ? All[At] : Else;
				})
			]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(6, 0, 0, 0)[Icon(TEXT("down"), 14, FSlateColor(StageStyle::Soft))]
		]);
	return SNew(SBox).Padding(FMargin(0, 2))
	[
		SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Ink).Text(Name)]
		+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(StageUiParts::DropWide)[Anchor]]
	];
}

// ---- The others ----
TSharedRef<SWidget> FStageUi::Switch(const FText& Name, TFunction<bool()> Is, TFunction<void(bool)> Turn, const TCHAR* Picture, const FText& Key) const
{
	const TSharedRef<SHorizontalBox> Inside = SNew(SHorizontalBox);
	if (Picture) Inside->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 9, 0)[Icon(Picture, 16, FSlateColor(StageStyle::Soft))];
	Inside->AddSlot().FillWidth(1).VAlign(VAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Ink).Text(Name)];
	if (!Key.IsEmpty()) Inside->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 9, 0)[SNew(STextBlock).Font(StageStyle::Font(11)).ColorAndOpacity(StageStyle::Soft).Text(Key)];
	Inside->AddSlot().AutoWidth().VAlign(VAlign_Center)[SNew(SStageSwitch).Is_Lambda([Is] { return Is(); })];
	return SNew(SButton).ButtonStyle(&StageUiParts::Quiet()).ContentPadding(FMargin(0, 6)).HAlign(HAlign_Fill).VAlign(VAlign_Center).IsFocusable(false).Cursor(EMouseCursor::Hand)
		.OnClicked_Lambda([Ui = *this, Is, Turn = MoveTemp(Turn)] { Turn(!Is()); return Ui.Done(); })
		[
			Inside
		];
}

TSharedRef<SWidget> FStageUi::Act(const TAttribute<FText>& Name, TFunction<void()> Press, const TCHAR* Picture, TFunction<bool()> Lit, const FText& Tip) const
{
	const auto Colour = [Lit] { return FSlateColor(StageUiParts::Is(Lit) ? StageStyle::On : StageStyle::Ink); };
	const TSharedRef<SHorizontalBox> Inside = SNew(SHorizontalBox);
	if (Picture) Inside->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 4, 0)[Icon(Picture, 15, TAttribute<FSlateColor>::CreateLambda(Colour))];
	Inside->AddSlot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(12)).Text(Name).ColorAndOpacity_Lambda(Colour)];
	return SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SButton).ButtonStyle(&StageUiParts::Solid()).ContentPadding(FMargin(4, 6)).HAlign(HAlign_Center).VAlign(VAlign_Center).IsFocusable(false).Cursor(EMouseCursor::Hand).ToolTip(Hint(Tip))
			.OnClicked_Lambda([Ui = *this, Press = MoveTemp(Press)] { Press(); return Ui.Done(); })
			[
				Inside
			]
		]
		+ SOverlay::Slot()[SNew(SStageLitFrame).Visibility_Lambda([Lit] { return StageUiParts::Is(Lit) ? EVisibility::HitTestInvisible : EVisibility::Hidden; })];
}

TSharedRef<SWidget> FStageUi::Hold(const FText& Name, TFunction<void(bool)> Press, const TCHAR* Picture, TFunction<bool()> Lit, const FText& Tip) const
{
	const auto Colour = [Lit] { return FSlateColor(StageUiParts::Is(Lit) ? StageStyle::OnInk : StageStyle::Ink); };
	return SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SButton).ButtonStyle(&StageUiParts::Solid()).ContentPadding(FMargin(4, 6)).HAlign(HAlign_Center).VAlign(VAlign_Center).IsFocusable(false).Cursor(EMouseCursor::Hand).ToolTip(Hint(Tip))
			.OnPressed_Lambda([Ui = *this, Press] { CloseList(); if (Ui.OnUse) Ui.OnUse(); Press(true); })
			.OnReleased_Lambda([Press] { Press(false); }) // the button has the mouse until then, and says so too when it loses it
			.OnClicked_Lambda([Ui = *this] { return Ui.Done(); })
		]
		+ SOverlay::Slot()[SNew(SStageLitFrame).Fill(StageStyle::Ink).Edge(StageStyle::On).Visibility_Lambda([Lit] { return StageUiParts::Is(Lit) ? EVisibility::HitTestInvisible : EVisibility::Hidden; })]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center).Padding(4, 6)
		[
			SNew(SHorizontalBox).Visibility(EVisibility::HitTestInvisible)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 4, 0)[Icon(Picture, 15, TAttribute<FSlateColor>::CreateLambda(Colour))]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(12)).Text(Name).ColorAndOpacity_Lambda(Colour)]
		];
}

TSharedRef<SWidget> FStageUi::Sign(const TCHAR* Picture, const FText& Tip, TFunction<void()> Press, TFunction<bool()> Lit) const
{
	const auto Colour = [Lit] { return FSlateColor(StageUiParts::Is(Lit) ? StageStyle::On : StageStyle::Ink); };
	return SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SButton).ButtonStyle(&StageUiParts::Solid()).ContentPadding(FMargin(9, 9)).IsFocusable(false).Cursor(EMouseCursor::Hand).ToolTip(Hint(Tip))
			.OnClicked_Lambda([Ui = *this, Press = MoveTemp(Press)] { Press(); return Ui.Done(); })
			[
				Icon(Picture, 18, TAttribute<FSlateColor>::CreateLambda(Colour))
			]
		]
		+ SOverlay::Slot()[SNew(SStageLitFrame).Visibility_Lambda([Lit] { return StageUiParts::Is(Lit) ? EVisibility::HitTestInvisible : EVisibility::Hidden; })];
}

TSharedRef<SWidget> FStageUi::Row(const TArray<TSharedRef<SWidget>>& All) const
{
	const TSharedRef<SHorizontalBox> Out = SNew(SHorizontalBox);
	for (int32 I = 0; I < All.Num(); I++) Out->AddSlot().FillWidth(1).Padding(I ? 6.f : 0.f, 0, 0, 0)[All[I]];
	return Out;
}

TSharedRef<SWidget> FStageUi::Slide(const FText& Name, TFunction<float()> Get, TFunction<void(float)> Set, TFunction<FText()> Says) const
{
	return SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox).WidthOverride(StageUiParts::NameWide)[SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Ink).Text(Name)]]
		+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(0, 6)
		[
			SNew(SSlider).Style(&StageStyle::Slider()).IsFocusable(false).Value_Lambda([Get = MoveTemp(Get)] { return Get(); })
			.OnValueChanged_Lambda([Use = OnUse, Set = MoveTemp(Set)](float Value) { Set(Value); if (Use) Use(); })
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox).WidthOverride(StageUiParts::SaysWide).HAlign(HAlign_Right)[SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([Says = MoveTemp(Says)] { return Says(); })]];
}

TSharedRef<SWidget> FStageUi::Fold(const FText& Name, TFunction<FText()> Now, const TSharedRef<SWidget>& Inside, TSharedPtr<bool> Open) const
{
	const TSharedRef<bool> bOpen = Open ? Open.ToSharedRef() : MakeShared<bool>(false);
	const TSharedRef<SWidget> Arrow = Icon(TEXT("down"), 14, FSlateColor(StageStyle::Soft));
	Arrow->SetRenderTransformPivot(FVector2D(.5, .5));
	Arrow->SetRenderTransform(TAttribute<TOptional<FSlateRenderTransform>>::CreateLambda([bOpen] { return *bOpen ? TOptional<FSlateRenderTransform>() : TOptional<FSlateRenderTransform>(FSlateRenderTransform(TQuat2<float>(-UE_HALF_PI))); }));
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SButton).ButtonStyle(&StageUiParts::Quiet()).ContentPadding(FMargin(0, 6)).HAlign(HAlign_Fill).IsFocusable(false).Cursor(EMouseCursor::Hand)
			.OnClicked_Lambda([Ui = *this, bOpen] { *bOpen = !*bOpen; return Ui.Done(); })
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 7, 0)[Arrow]
				+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Ink).Text(Name)]
				+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(11)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([Now = MoveTemp(Now)] { return Now ? Now() : FText(); })]
			]
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 6)[When([bOpen] { return *bOpen; }, Inside)];
}

#undef LOCTEXT_NAMESPACE
