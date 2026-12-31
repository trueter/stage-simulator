#include "StageStar.h"

#include "Rendering/DrawElements.h"
#include "StageStyle.h"

int32 SStageStar::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	if (!Shows.Get()) return Layer;
	const bool bIs = Lit.Get();
	const FVector2f Middle = FVector2f(Geometry.GetLocalSize()) / 2;
	TArray<FVector2f> Points;
	for (int32 I = 0; I <= 11; I++) // one more than it has corners, so that the last one is closed as well
	{
		const float Round = float(I) * UE_PI / 5, Far = I % 2 ? 3.1f : 7.f;
		Points.Add(Middle + FVector2f(FMath::Sin(Round), -FMath::Cos(Round)) * Far);
	}
	FSlateDrawElement::MakeLines(Out, Layer, Geometry.ToPaintGeometry(), Points, ESlateDrawEffect::None, (bIs ? StageStyle::On : StageStyle::Ink.CopyWithNewOpacity(.4f)) * Style.GetColorAndOpacityTint(), true, bIs ? 3.f : 1.f);
	return Layer;
}
