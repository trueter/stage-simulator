#include "StageCheck.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Rendering/DrawElements.h"
#include "StageStyle.h"

static const FLinearColor EmptyLine = StageStyle::Soft;

/** Draws a box whose outline is as clear as its inside. */
static void DrawOutlined(FSlateBrush& Brush, const FLinearColor& Line, const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style)
{
	const FLinearColor Tint = Style.GetColorAndOpacityTint();
	Brush.OutlineSettings.Color = FSlateColor(Line * Tint);
	FSlateDrawElement::MakeBox(Out, Layer, Geometry.ToPaintGeometry(), &Brush, ESlateDrawEffect::None, Brush.GetTint(Style) * Tint);
}

void SStageCheck::Construct(const FArguments& Args)
{
	State = Args._State;
	Full = FSlateRoundedBoxBrush(StageStyle::On, 4.f);
	Empty = FSlateRoundedBoxBrush(StageStyle::Deep, 4.f, EmptyLine, 1.5f);
}

int32 SStageCheck::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	const ECheckBoxState Now = State.Get();
	const bool bIs = Now != ECheckBoxState::Unchecked;
	const FLinearColor Tint = Style.GetColorAndOpacityTint();
	if (!bIs)
	{
		DrawOutlined(Empty, EmptyLine, Geometry, Out, Layer, Style);
		return Layer;
	}
	FSlateDrawElement::MakeBox(Out, Layer, Geometry.ToPaintGeometry(), &Full, ESlateDrawEffect::None, Full.GetTint(Style) * Tint);
	TArray<FVector2f> Tick; // in the 16 units of the box
	if (Now == ECheckBoxState::Checked) Tick = {FVector2f(3.8f, 8.3f), FVector2f(6.8f, 11.3f), FVector2f(12.2f, 5.f)};
	else Tick = {FVector2f(4.f, 8.f), FVector2f(12.f, 8.f)};
	FSlateDrawElement::MakeLines(Out, Layer + 1, Geometry.ToPaintGeometry(), Tick, ESlateDrawEffect::None, StageStyle::OnInk * Tint, true, 2.f);
	return Layer + 1;
}

void SStageSwitch::Construct(const FArguments& Args)
{
	Its = Args._Is;
	On = FSlateRoundedBoxBrush(StageStyle::On, 9.f);
	Off = FSlateRoundedBoxBrush(StageStyle::Line, 9.f);
	Knob = FSlateRoundedBoxBrush(StageStyle::Ink, 6.f);
	DarkKnob = FSlateRoundedBoxBrush(StageStyle::OnInk, 6.f);
}

int32 SStageSwitch::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	const bool bIs = Its.Get();
	const FLinearColor Tint = Style.GetColorAndOpacityTint();
	const FSlateBrush &Bar = bIs ? On : Off, &Dot = bIs ? DarkKnob : Knob;
	FSlateDrawElement::MakeBox(Out, Layer, Geometry.ToPaintGeometry(), &Bar, ESlateDrawEffect::None, Bar.GetTint(Style) * Tint);
	FSlateDrawElement::MakeBox(Out, Layer + 1, Geometry.ToPaintGeometry(FVector2f(12, 12), FSlateLayoutTransform(FVector2f(bIs ? 19.f : 3.f, 3.f))), &Dot, ESlateDrawEffect::None, Dot.GetTint(Style) * Tint);
	return Layer + 1;
}

void SStageLitFrame::Construct(const FArguments& Args) { Frame = FSlateRoundedBoxBrush(StageStyle::On.CopyWithNewOpacity(.15f), 7.f, StageStyle::On, 1.5f); }

int32 SStageLitFrame::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	DrawOutlined(Frame, StageStyle::On, Geometry, Out, Layer, Style);
	return Layer;
}
