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

void SStageLitFrame::Construct(const FArguments& Args) { Frame = FSlateRoundedBoxBrush(StageStyle::On.CopyWithNewOpacity(.15f), 7.f, StageStyle::On, 1.5f); }

int32 SStageLitFrame::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	DrawOutlined(Frame, StageStyle::On, Geometry, Out, Layer, Style);
	return Layer;
}
