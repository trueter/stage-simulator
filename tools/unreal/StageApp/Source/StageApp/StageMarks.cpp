#include "StageMarks.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "Rendering/DrawElements.h"
#include "Rendering/SlateRenderer.h"
#include "StageCamera.h"
#include "StageSky.h"
#include "Styling/CoreStyle.h"

// The colours of the stage page
static const FLinearColor Ink = FLinearColor::FromSRGBColor(FColor(0xff, 0xea, 0xdb)), Soft = FLinearColor::FromSRGBColor(FColor(0xdc, 0xae, 0x9d)), Hot = FLinearColor::FromSRGBColor(FColor(0xff, 0x8a, 0x2b)), DialColour = FLinearColor::FromSRGBColor(FColor(0x1a, 0x09, 0x14));
static const FLinearColor SignColour = FLinearColor::FromSRGBColor(FColor(0xff, 0x7a, 0x2e)), SignInk = FLinearColor::FromSRGBColor(FColor(0x25, 0x0c, 0x02));

static constexpr float DialWide = 62, Aside = 20, FromBelow = 84; // units of the window. The views are below it, and the box about agents is on its right
static constexpr float ChosenRing = 14; // units of the window
static constexpr float SignWide = .19f, SignHigh = .058f, SignTip = .05f, SignFont = .03f; // shares of the height of the window

static void WriteAround(const FString& Text, const FSlateFontInfo& Font, const FVector2f& Middle, const FLinearColor& Colour, const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer)
{
	const FVector2f Size(FVector2D(FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(Text, Font)));
	FSlateDrawElement::MakeText(Out, Layer, Geometry.ToPaintGeometry(Size, FSlateLayoutTransform(Middle - Size / 2)), Text, Font, ESlateDrawEffect::None, Colour);
}

/** A triangle made of lines from its tip to the other side, so that its edges are smooth. */
static void Arrow(const FVector2f& Tip, const FVector2f& Left, const FVector2f& Right, const FLinearColor& Colour, const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer)
{
	const int32 Lines = FMath::Max(2, FMath::CeilToInt((Right - Left).Size()));
	for (int32 I = 0; I <= Lines; I++) FSlateDrawElement::MakeLines(Out, Layer, Geometry.ToPaintGeometry(), TArray<FVector2f>{Tip, FMath::Lerp(Left, Right, float(I) / float(Lines))}, ESlateDrawEffect::None, Colour, true, 2);
}

void SStageMarks::Construct(const FArguments& Args, const FString& InSign, AStageCamera* InCamera, AStageSky* InSky)
{
	Clear = Args._Clear;
	Light = Args._Light;
	Runs = Args._Runs;
	Words = InSign;
	Camera = InCamera;
	Sky = InSky;
	Dial = FSlateRoundedBoxBrush(DialColour, DialWide / 2, FLinearColor(Ink.R * .3f, Ink.G * .3f, Ink.B * .3f), 1.f);
	Dial.OutlineSettings.bUseBrushTransparency = true; // so that it fades with the rest
	Plate = FSlateRoundedBoxBrush(FLinearColor::White, 1.f);
	Plate.OutlineSettings.RoundingType = ESlateBrushRoundingType::HalfHeightRadius;
	SetVisibility(EVisibility::HitTestInvisible);
	ForceVolatile(true); // it turns with the camera
}

int32 SStageMarks::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	if (!Camera.IsValid() || !Sky.IsValid()) return Layer;
	if (const TArray<FVector>* Corners = Light.Get(nullptr)) Chosen(*Corners, Geometry, Out, Layer);
	if (Sky->High() > .5f) Sign(Geometry, Out, Layer);
	const float Opacity = Clear.Get(1);
	if (Opacity > 0) Compass(Geometry, Out, Layer + 3, Opacity);
	return Layer + 6;
}

/** A white line along a strip, or a ring round a single light. They show through everything in front of them. */
void SStageMarks::Chosen(const TArray<FVector>& Corners, const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer) const
{
	const FVector2f Window(Geometry.GetLocalSize());
	const bool bFaint = Runs.Get(false) && Corners.Num() > 1;
	TArray<FVector2f> Line;
	const auto Draw = [&]
	{
		if (Line.Num() > 1) FSlateDrawElement::MakeLines(Out, Layer, Geometry.ToPaintGeometry(), Line, ESlateDrawEffect::None, FLinearColor(1, 1, 1, bFaint ? .25f : .85f), true, bFaint ? 1.f : 3.f);
		Line.Reset();
	};
	for (const FVector& Corner : Corners)
	{
		FVector2D There;
		if (Camera->Sees(Corner, There)) Line.Add(Window / 2 + FVector2f(There) * Window.Y);
		else Draw(); // the rest is behind the camera
	}
	if (Corners.Num() == 1 && Line.Num() == 1)
	{
		const FVector2f Middle = Line[0];
		Line.Reset();
		for (int32 I = 0; I <= 24; I++) Line.Add(Middle + FVector2f(FMath::Cos(I * UE_TWO_PI / 24), FMath::Sin(I * UE_TWO_PI / 24)) * ChosenRing);
	}
	Draw();
}

/** The top is where the camera looks. */
void SStageMarks::Compass(const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer, float Opacity) const
{
	const FVector2f Middle(Aside + DialWide / 2, float(Geometry.GetLocalSize().Y) - FromBelow - DialWide / 2);
	const double Looks = Sky->Compass(Camera->GetActorRightVector()) - UE_DOUBLE_HALF_PI; // its right-hand side stays level even when it looks straight down
	const auto At = [&Middle](double Angle, float Away) { return Middle + FVector2f(float(FMath::Sin(Angle)), -float(FMath::Cos(Angle))) * Away; };
	const auto See = [Opacity](const FLinearColor& Colour) { return Colour.CopyWithNewOpacity(Opacity); };
	FSlateDrawElement::MakeBox(Out, Layer, Geometry.ToPaintGeometry(FVector2f(DialWide, DialWide), FSlateLayoutTransform(Middle - FVector2f(DialWide / 2, DialWide / 2))), &Dial, ESlateDrawEffect::None, DialColour.CopyWithNewOpacity(.65f * Opacity));
	Arrow(At(-Looks, 16), At(-Looks - UE_DOUBLE_HALF_PI, 3.5f), At(-Looks + UE_DOUBLE_HALF_PI, 3.5f), See(Hot), Geometry, Out, Layer + 1);
	Arrow(At(-Looks + UE_DOUBLE_PI, 16), At(-Looks - UE_DOUBLE_HALF_PI, 3.5f), At(-Looks + UE_DOUBLE_HALF_PI, 3.5f), See(Soft), Geometry, Out, Layer + 1);
	Arrow(Middle - FVector2f(0, DialWide / 2), Middle - FVector2f(5, DialWide / 2 + 7), Middle - FVector2f(-5, DialWide / 2 + 7), See(Ink), Geometry, Out, Layer + 1); // outside the dial, so that it never covers a letter
	const FSlateFontInfo Font = FCoreStyle::GetDefaultFontStyle("Bold", 9);
	const TCHAR* Letters[] = {TEXT("N"), TEXT("E"), TEXT("S"), TEXT("W")};
	for (int32 I = 0; I < 4; I++) WriteAround(Letters[I], Font, At(I * UE_DOUBLE_HALF_PI - Looks, 22.5f), See(I ? Ink : Hot), Geometry, Out, Layer + 2);
}

void SStageMarks::Sign(const FGeometry& Geometry, FSlateWindowElementList& Out, int32 Layer) const
{
	FVector2D There;
	if (!Camera->Sees(FVector::ZeroVector, There)) return;
	const FVector2f Window(Geometry.GetLocalSize());
	const float H = Window.Y;
	const FVector2f Tip = Window / 2 + FVector2f(There) * H, Size(SignWide * H, SignHigh * H), Middle = Tip - FVector2f(0, SignTip * H + Size.Y / 2);
	Arrow(Tip, FVector2f(Tip.X - SignHigh * H * .29f, Middle.Y + Size.Y / 2 - 1), FVector2f(Tip.X + SignHigh * H * .29f, Middle.Y + Size.Y / 2 - 1), SignColour, Geometry, Out, Layer);
	FSlateDrawElement::MakeBox(Out, Layer + 1, Geometry.ToPaintGeometry(Size, FSlateLayoutTransform(Middle - Size / 2)), &Plate, ESlateDrawEffect::None, SignColour);
	WriteAround(Words, FCoreStyle::GetDefaultFontStyle("Bold", FMath::RoundToInt(SignFont * H * .75f)), Middle, SignInk, Geometry, Out, Layer + 2); // fonts are measured in points
}
