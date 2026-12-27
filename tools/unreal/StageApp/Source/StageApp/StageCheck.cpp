#include "StageCheck.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Rendering/DrawElements.h"

void SStageCheck::Construct(const FArguments& Args)
{
	State = Args._State;
	Full = FSlateRoundedBoxBrush(FLinearColor(1, .73f, .01f), 4.f);
	Empty = FSlateRoundedBoxBrush(FLinearColor(0, 0, 0, .4f), 4.f, FLinearColor(1, 1, 1, .55f), 1.5f);
}

int32 SStageCheck::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	const ECheckBoxState Now = State.Get();
	const bool bIs = Now != ECheckBoxState::Unchecked;
	const FLinearColor Tint = Style.GetColorAndOpacityTint();
	const FSlateBrush& Brush = bIs ? Full : Empty;
	FSlateDrawElement::MakeBox(Out, Layer, Geometry.ToPaintGeometry(), &Brush, ESlateDrawEffect::None, Brush.GetTint(Style) * Tint);
	if (!bIs) return Layer;
	TArray<FVector2f> Tick; // in the 16 units of the box
	if (Now == ECheckBoxState::Checked) Tick = {FVector2f(3.8f, 8.3f), FVector2f(6.8f, 11.3f), FVector2f(12.2f, 5.f)};
	else Tick = {FVector2f(4.f, 8.f), FVector2f(12.f, 8.f)};
	FSlateDrawElement::MakeLines(Out, Layer + 1, Geometry.ToPaintGeometry(), Tick, ESlateDrawEffect::None, FLinearColor(.03f, .02f, .01f) * Tint, true, 2.f);
	return Layer + 1;
}
