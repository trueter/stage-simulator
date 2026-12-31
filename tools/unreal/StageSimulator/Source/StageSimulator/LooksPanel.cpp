#include "LooksPanel.h"

#include "StagePlace.h"
#include "StageShow.h"
#include "StageStyle.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SNullWidget.h"

#define LOCTEXT_NAMESPACE "LooksPanel"

void SLooksPanel::Construct(const FArguments& Args, AStageShow* InShow)
{
	Show = InShow;
	Ui = Args._Ui;
	if (!InShow || !InShow->Look().IsThere()) return; // the window says why
	const FLightLook& Its = InShow->Look();
	switch (Args._Piece)
	{
	case EPiece::Bright: ChildSlot[Slider(LOCTEXT("Bright", "Brightness"), ELightPart::Bright)]; break;
	case EPiece::Flashes: ChildSlot[Flashes(Its)]; break;
	case EPiece::Speed: ChildSlot[Slider(LOCTEXT("Speed", "Speed"), ELightPart::Speed)]; break;
	case EPiece::Patterns: ChildSlot[Patterns(Its)]; break;
	}
}

TSharedRef<SWidget> SLooksPanel::Flashes(const FLightLook& Its)
{
	TArray<FText> Limits;
	const int32 Fewest = Its.FewestFlashes();
	for (int32 I = Fewest; I <= Its.HighestFlashes(); I++) Limits.Add(FText::Format(LOCTEXT("Limit", "{0} a second"), FText::AsNumber(I)));
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()
		[
			Ui.Drop(LOCTEXT("Flashes", "Flash limit"), Limits, [this, Fewest] { return Show.IsValid() ? Show->Look().Flashes() - Fewest : INDEX_NONE; }, [this, Fewest](int32 I) { if (Show.IsValid()) Show->Look().PickFlashes(Fewest + I); })
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 0)[FStageUi::Words(FStagePlace::IsHome() ? LOCTEXT("LimitWhy", "No part of the stage flashes more often than this. Flashes that come faster can cause seizures. The laser, the fires and light data from outside are not limited.")
			: LOCTEXT("LimitAway", "No part of the stage flashes more often than this. Flashes that come faster can cause seizures. Light data from outside is not limited."))];
}

TSharedRef<SWidget> SLooksPanel::Patterns(const FLightLook& Its)
{
	TArray<FStageUi::FChoice> Whose, Wire, Parts, OfSign, Ways;
	const auto AddWires = [this, &Whose](const FText& Name, EWires What) { Whose.Add({Name, [this, What] { Wires = What; }, [this, What] { return Wires == What; }, nullptr, FText()}); };
	AddWires(Its.Wires(), EWires::Both);
	AddWires(Its.Name(ELightPlace::Spirals), EWires::Spirals);
	AddWires(Its.Name(ELightPlace::Poles), EWires::Poles);
	for (int32 I = 0; I < Its.Patterns(ELightPlace::Spirals).Num(); I++) Wire.Add({Its.Patterns(ELightPlace::Spirals)[I], [this, I] { PickWires(I); }, [this, I] { return !IsLed() && ShowsWires(I); }, nullptr, FText()});
	for (const ELightPlace Part : {ELightPlace::Logo, ELightPlace::Edge}) Parts.Add({Its.Name(Part), [this, Part] { SignPart = Part; }, [this, Part] { return SignPart == Part; }, nullptr, FText()});
	for (int32 I = 0; I < Its.Patterns(ELightPlace::Logo).Num(); I++)
		OfSign.Add({Its.Patterns(ELightPlace::Logo)[I], [this, I] { if (Show.IsValid()) Show->Look().SetPattern(SignPart, I); }, [this, I] { return Show.IsValid() && !IsLed() && Show->Look().Pattern(SignPart) == I; }, nullptr, FText()});
	for (const bool bWay : {true, false})
		Ways.Add({bWay ? LOCTEXT("Clockwise", "Clockwise") : LOCTEXT("Counterclockwise", "Counterclockwise"), [this, bWay] { if (Show.IsValid()) Show->Look().SetClockwise(SignPart, bWay); }, [this, bWay] { return Show.IsValid() && !IsLed() && Show->Look().IsClockwise(SignPart) == bWay; }, nullptr, FText()});

	const bool bSpirals = Its.Has(ELightPlace::Spirals), bPoles = Its.Has(ELightPlace::Poles);
	const TSharedRef<SWidget> OnWire = SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, bSpirals && bPoles ? 6 : 0)[bSpirals && bPoles ? Ui.Group(Whose) : SNullWidget::NullWidget]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Chips(Wire)]
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("WireSpeed", "Speed"), ELightPart::WireSpeed)]
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Turn", "In turn"), ELightPart::Turn)];
	const TSharedRef<SWidget> OnSign = SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)[Ui.Group(Parts)]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)[Ui.Chips(OfSign)]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Group(Ways)]
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("SignSpeed", "Speed"), ELightPart::SignSpeed)];
	return SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[!bSpirals && !bPoles ? SNullWidget::NullWidget : Ui.Fold(LOCTEXT("Wires", "Patterns along the wire"), [this] { return Says(ELightPlace::Spirals, ELightPlace::Poles); }, OnWire)]
		+ SVerticalBox::Slot().AutoHeight()[!Its.Has(ELightPlace::Logo) ? SNullWidget::NullWidget : Ui.Fold(Its.Sign(), [this] { return Says(ELightPlace::Logo, ELightPlace::Edge); }, OnSign)];
}

FText SLooksPanel::Says(ELightPlace First, ELightPlace Second) const
{
	if (!Show.IsValid() || IsLed()) return FText();
	const FLightLook& Its = Show->Look();
	const FText A = Its.Patterns(First)[Its.Pattern(First)], B = Its.Patterns(Second)[Its.Pattern(Second)];
	if (!Its.Has(First) || !Its.Has(Second)) return Its.Has(First) ? A : B;
	return A.EqualTo(B) ? A : FText::Format(LOCTEXT("Two", "{0}, {1}"), A, B);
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
	return SNew(SBox).IsEnabled_Lambda([this, Part] { return Part == ELightPart::Bright || !IsLed(); })
	[
		Ui.Slide(Name, [this, Part]
		{
			if (!Show.IsValid()) return 0.f;
			const FLightLook::FRange& Limits = Show->Look().Range(Part);
			return float((Show->Look().Get(Part) - Limits.Least) / (Limits.Most - Limits.Least));
		}, [this, Part](float Value)
		{
			if (Show.IsValid()) Show->Look().Set(Part, FMath::Lerp(Show->Look().Range(Part).Least, Show->Look().Range(Part).Most, double(Value)));
		}, [this, Part]
		{
			if (!Show.IsValid()) return FText();
			const double Value = Show->Look().Get(Part);
			if (Part == ELightPart::Bright || Part == ELightPart::Turn) return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(FMath::RoundToInt(Value * 100)));
			return FText::Format(LOCTEXT("Times", "{0}\u00d7"), FText::FromString(FString::Printf(TEXT("%.2f"), Value)));
		})
	];
}

#undef LOCTEXT_NAMESPACE
