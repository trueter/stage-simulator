#include "LooksPanel.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "StageShow.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "LooksPanel"

static FSlateFontInfo LooksFont(int32 Size, const char* Weight = "Regular") { return FCoreStyle::GetDefaultFontStyle(Weight, Size); }

void SLooksPanel::Construct(const FArguments& Args, AStageShow* InShow)
{
	Show = InShow;
	OnUse = Args._OnUse;
	Panel = FSlateRoundedBoxBrush(FLinearColor(.01f, .01f, .015f, .72f), 10.f);
	if (!InShow || !InShow->Look().IsThere()) return; // the window says why

	const auto Button = [this, &Args](const FText& Words, TFunction<void(FLightLook&)> Press, TFunction<bool(const FLightLook&)> Lit)
	{
		return Args._Button(Words, [this, Press = MoveTemp(Press)]
		{
			if (Show.IsValid()) Press(Show->Look());
			OnUse.ExecuteIfBound();
		}, [this, Lit = MoveTemp(Lit)] { return Show.IsValid() && Lit(Show->Look()); });
	};
	const FLightLook& Its = InShow->Look();

	TArray<TSharedRef<SWidget>> Whose, Patterns, Parts, OfSign, Ways;
	const auto AddWires = [&](const FText& Name, EWires What) { Whose.Add(Button(Name, [this, What](FLightLook&) { Wires = What; }, [this, What](const FLightLook&) { return Wires == What; })); };
	AddWires(Its.Wires(), EWires::Both);
	AddWires(Its.Name(ELightPlace::Spirals), EWires::Spirals);
	AddWires(Its.Name(ELightPlace::Poles), EWires::Poles);
	for (int32 I = 0; I < Its.Patterns(ELightPlace::Spirals).Num(); I++)
		Patterns.Add(Button(Its.Patterns(ELightPlace::Spirals)[I], [this, I](FLightLook&) { PickWires(I); }, [this, I](const FLightLook& Now) { return !Now.IsLed() && ShowsWires(I); }));
	for (const ELightPlace Part : {ELightPlace::Logo, ELightPlace::Edge})
		Parts.Add(Button(Its.Name(Part), [this, Part](FLightLook&) { SignPart = Part; }, [this, Part](const FLightLook&) { return SignPart == Part; }));
	for (int32 I = 0; I < Its.Patterns(ELightPlace::Logo).Num(); I++)
		OfSign.Add(Button(Its.Patterns(ELightPlace::Logo)[I], [this, I](FLightLook& Now) { Now.SetPattern(SignPart, I); }, [this, I](const FLightLook& Now) { return !Now.IsLed() && Now.Pattern(SignPart) == I; }));
	for (const bool bWay : {true, false})
		Ways.Add(Button(bWay ? LOCTEXT("Clockwise", "Clockwise") : LOCTEXT("Counterclockwise", "Counterclockwise"), [this, bWay](FLightLook& Now) { Now.SetClockwise(SignPart, bWay); },
			[this, bWay](const FLightLook& Now) { return !Now.IsLed() && Now.IsClockwise(SignPart) == bWay; }));

	TArray<TSharedRef<SWidget>> Limits;
	Limits.Add(SNew(SBox).VAlign(VAlign_Center).HeightOverride(34).Padding(FMargin(0, 0, 6, 0))[SNew(STextBlock).Font(LooksFont(12)).Text(LOCTEXT("Flashes", "Flashes a second, at most"))]);
	for (int32 I = Its.FewestFlashes(); I <= Its.HighestFlashes(); I++)
		Limits.Add(Button(FText::AsNumber(I), [I](FLightLook& Now) { Now.PickFlashes(I); }, [I](const FLightLook& Now) { return Now.Flashes() == I; }));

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
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(LooksFont(22, "Bold")).Text(LOCTEXT("Title", "Light settings"))]
					+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(12, 0, 0, 0)
					[
						SNew(SBox).HeightOverride(34).VAlign(VAlign_Center) // two lines keep their place, so that nothing moves when there is something to say
						[
							SNew(STextBlock).Font(LooksFont(11)).ColorAndOpacity(FLinearColor(1, .8f, .4f)).AutoWrapText(true).Text_Lambda([this] { return Show.IsValid() ? Show->LookNote() : FText(); })
						]
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)[Slider(LOCTEXT("Bright", "Brightness"), ELightPart::Bright)]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Speed", "Speed"), ELightPart::Speed)]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 0)[Chips(Limits)]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 8)[Chips(Whose)]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)[Chips(Patterns)]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("WireSpeed", "Speed"), ELightPart::WireSpeed)]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Turn", "In turn"), ELightPart::Turn)]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 8)
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 12, 0)[SNew(STextBlock).Font(LooksFont(13, "Bold")).Text(Its.Sign())]
					+ SHorizontalBox::Slot().FillWidth(1)[Chips(Parts)]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)[Chips(OfSign)]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)[Chips(Ways)]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("SignSpeed", "Speed"), ELightPart::SignSpeed)]
			]
		]
	];
}

TSharedRef<SWidget> SLooksPanel::Chips(const TArray<TSharedRef<SWidget>>& All) const
{
	const TSharedRef<SWrapBox> Row = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
	for (const TSharedRef<SWidget>& One : All) Row->AddSlot()[One];
	return Row;
}

bool SLooksPanel::IsLed() const { return Show.IsValid() && Show->Look().IsLed(); }

void SLooksPanel::PickWires(int32 Pattern)
{
	if (!Show.IsValid()) return;
	if (Wires != EWires::Poles) Show->Look().SetPattern(ELightPlace::Spirals, Pattern);
	if (Wires != EWires::Spirals) Show->Look().SetPattern(ELightPlace::Poles, Pattern);
}

bool SLooksPanel::ShowsWires(int32 Pattern) const
{
	if (!Show.IsValid()) return false;
	const FLightLook& Its = Show->Look();
	return (Wires == EWires::Poles || Its.Pattern(ELightPlace::Spirals) == Pattern) && (Wires == EWires::Spirals || Its.Pattern(ELightPlace::Poles) == Pattern);
}

TSharedRef<SWidget> SLooksPanel::Slider(const FText& Name, ELightPart Part)
{
	return SNew(SHorizontalBox).IsEnabled_Lambda([this, Part] { return Part == ELightPart::Bright || !IsLed(); })
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox).WidthOverride(90)[SNew(STextBlock).Font(LooksFont(12)).Text(Name)]]
		+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(0, 8)
		[
			SNew(SSlider).IsFocusable(false)
			.Value_Lambda([this, Part]
			{
				if (!Show.IsValid()) return 0.f;
				const FLightLook& Its = Show->Look();
				const FLightLook::FRange& Limits = Its.Range(Part);
				return float((Its.Get(Part) - Limits.Least) / (Limits.Most - Limits.Least));
			})
			.OnValueChanged_Lambda([this, Part](float Value)
			{
				if (Show.IsValid()) Show->Look().Set(Part, FMath::Lerp(Show->Look().Range(Part).Least, Show->Look().Range(Part).Most, double(Value)));
				OnUse.ExecuteIfBound();
			})
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
		[
			SNew(SBox).WidthOverride(52).HAlign(HAlign_Right)[SNew(STextBlock).Font(LooksFont(12)).Text_Lambda([this, Part]
			{
				if (!Show.IsValid()) return FText();
				const double Value = Show->Look().Get(Part);
				if (Part == ELightPart::Bright || Part == ELightPart::Turn) return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(FMath::RoundToInt(Value * 100)));
				return FText::Format(LOCTEXT("Times", "{0}\u00d7"), FText::FromString(FString::Printf(TEXT("%.2f"), Value)));
			})]
		];
}

#undef LOCTEXT_NAMESPACE
