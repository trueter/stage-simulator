#include "SPlanPicture.h"

#include "Async/ParallelFor.h"
#include "Brushes/SlateColorBrush.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Engine/Texture2D.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/PlatformTime.h"
#include "InputCoreTypes.h"
#include "PlanPainter.h"
#include "RHITypes.h"
#include "Rendering/DrawElements.h"
#include "Rendering/SlateRenderer.h"
#include "Styling/CoreStyle.h"

#include <cmath>

namespace Stage::Plan
{
	FSlateFontInfo FontOf(float Pixels, bool bBold) { return FCoreStyle::GetDefaultFontStyle(bBold ? "Bold" : "Regular", FMath::RoundToInt(Pixels * PageUnit * .75f)); } // fonts are measured in points

	static FVector2f SizeOf(const FString& Words, const FSlateFontInfo& Font)
	{
		return FVector2f(FVector2D(FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(Words, Font)));
	}

	static FVector2f PointOf(const Spot& P) { return FVector2f(float(P.X), float(P.Y)) * PageUnit; }

	static void Draw(const std::vector<Stroke>& All, FSlateWindowElementList& Out, int32 Layer, const FGeometry& Geometry)
	{
		for (size_t I = 0; I < All.size();)
		{
			const Stroke& S = All[I];
			TArray<FVector2f> Points = {PointOf(S.A), PointOf(S.B)};
			// Strokes that go on where the last one ended are one line, or a circle would have spikes
			while (++I < All.size() && std::fabs(All[I].A.X - All[I - 1].B.X) + std::fabs(All[I].A.Y - All[I - 1].B.Y) < 1e-6) Points.Add(PointOf(All[I].B));
			FSlateDrawElement::MakeLines(Out, Layer, Geometry.ToPaintGeometry(), MoveTemp(Points), ESlateDrawEffect::None, ColorOf(S.Color).CopyWithNewOpacity(float(S.Opacity)), true, float(S.Width) * PageUnit);
		}
	}

	/** Words that begin Left units from At and are turned round At. */
	static void Write(const FString& Words, const FSlateFontInfo& Font, const FVector2f& At, float Left, double Angle, const FLinearColor& Color, FSlateWindowElementList& Out, int32 Layer, const FGeometry& Geometry)
	{
		const FVector2f Size = SizeOf(Words, Font);
		if (Size.X <= 0) return;
		const FPaintGeometry Box = Geometry.ToPaintGeometry(Size, FSlateLayoutTransform(FVector2f(At.X + Left, At.Y - Size.Y / 2)), FSlateRenderTransform(FQuat2f(float(Angle))), FVector2f(-Left / Size.X, .5f));
		FSlateDrawElement::MakeText(Out, Layer, Box, Words, Font, ESlateDrawEffect::None, Color);
	}
}

void SPlanPicture::Construct(const FArguments& Args, Stage::Plan::Board& InBoard)
{
	using namespace Stage::Plan;
	Board = &InBoard;
	SetClipping(EWidgetClipping::ClipToBounds);
	Bold = FontOf(14, true);
	Plain = FontOf(14);
	Halo = FontOf(13);
	Halo.OutlineSettings = FFontOutlineSettings(2, FLinearColor::White);
	Large = FontOf(20, true);
	Round = FSlateRoundedBoxBrush(FLinearColor::White, 1.f);
	Round.OutlineSettings.RoundingType = ESlateBrushRoundingType::HalfHeightRadius;
	Flat = FSlateColorBrush(FLinearColor::White);
	Board->Write([this](const std::string& Words, bool bBold) { return double(SizeOf(ToText(Words), bBold ? Bold : Plain).X) / PageUnit; });
}

// ---- To the screen ----
void SPlanPicture::Tick(const FGeometry& Geometry, const double Now, const float Seconds)
{
	using namespace Stage::Plan;
	SLeafWidget::Tick(Geometry, Now, Seconds);
	const FVector2D Size = FVector2D(Geometry.GetLocalSize()) / PageUnit;
	if (Size.X < 2 || Size.Y < 2) return;
	const auto RoomOf = [&Geometry](const FGeometry& Its) -> Room
	{
		const FVector2D A = FVector2D(Geometry.AbsoluteToLocal(Its.GetAbsolutePosition())) / PageUnit, B = FVector2D(Geometry.AbsoluteToLocal(Its.LocalToAbsolute(Its.GetLocalSize()))) / PageUnit;
		return {A.X, A.Y, B.X, B.Y};
	};
	std::vector<Room> Taken;
	for (const TWeakPtr<SWidget>& Other : Above)
	{
		const TSharedPtr<SWidget> There = Other.Pin();
		if (bAlone || !There || !There->GetVisibility().IsVisible()) continue;
		Taken.push_back(RoomOf(There->GetTickSpaceGeometry()));
	}
	const TSharedPtr<SWidget> All = Page.Pin();
	Board->Resize(Size.X, Size.Y, Taken, RoomOf(All ? All->GetTickSpaceGeometry() : Geometry));

	// As many pixels as the screen has here, so that the lines stay sharp
	const FVector2D From = FVector2D(Geometry.GetAbsolutePosition()), To = FVector2D(Geometry.LocalToAbsolute(Geometry.GetLocalSize()));
	const int32 Wide = FMath::RoundToInt(To.X) - FMath::RoundToInt(From.X), High = FMath::RoundToInt(To.Y) - FMath::RoundToInt(From.Y);
	if (Wide < 1 || High < 1) return;
	if (Painted == Board->Version() && Picture && Picture->GetSizeX() == Wide && Picture->GetSizeY() == High) return;
	Repaint(Wide, High, Wide / Size.X);
	Painted = Board->Version();
}

void SPlanPicture::Repaint(int32 Wide, int32 High, double Scale)
{
	static constexpr int32 Stripe = 48;
	const double Began = FPlatformTime::Seconds();
	const Stage::Plan::Look& Seen = Board->Seen();
	const Stage::Plan::Painter All(Board->Get(), Seen, Board->Over(), Scale, Wide, High);
	const uint32 Pitch = uint32(Wide) * 4;
	uint8* Pixels = static_cast<uint8*>(FMemory::Malloc(SIZE_T(Pitch) * High));
	ParallelFor(FMath::DivideAndRoundUp(High, Stripe), [&All, Pixels](int32 I) { All.Paint(I * Stripe, (I + 1) * Stripe, reinterpret_cast<uint32_t*>(Pixels)); });
	Took = (FPlatformTime::Seconds() - Began) * 1000;

	if (!Picture || Picture->GetSizeX() != Wide || Picture->GetSizeY() != High)
	{
		Picture.Reset(UTexture2D::CreateTransient(Wide, High, PF_B8G8R8A8));
		Picture->SRGB = true;
		Picture->Filter = TF_Nearest;
		Picture->AddressX = Picture->AddressY = TA_Clamp;
		Picture->UpdateResource();
		PictureBrush.SetResourceObject(Picture.Get());
		PictureBrush.ImageSize = FVector2D(Wide, High);
		PictureBrush.DrawAs = ESlateBrushDrawType::Image;
	}
	FUpdateTextureRegion2D* Region = new FUpdateTextureRegion2D(0, 0, 0, 0, Wide, High);
	Picture->UpdateTextureRegions(0, 1, Region, Pitch, 4, Pixels, [](uint8* Bytes, const FUpdateTextureRegion2D* R)
	{
		FMemory::Free(Bytes);
		delete R;
	});
}

int32 SPlanPicture::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	using namespace Stage::Plan;
	if (!Picture) return Layer;
	FSlateDrawElement::MakeBox(Out, Layer, Geometry.ToPaintGeometry(), &PictureBrush, ESlateDrawEffect::None, FLinearColor::White);

	Layer++;
	for (const Label& L : Board->Over().Labels)
	{
		const FVector2f At = PointOf(L.At);
		if (!L.Code.empty()) Write(ToText(L.Code), Bold, At, float(L.CodeAt) * PageUnit, L.Angle, ColorOf(L.Color), Out, Layer, Geometry);
		Write(ToText(L.Words), L.bHalo ? Halo : Plain, At, float(L.WordsAt) * PageUnit, L.Angle, ColorOf(L.Color), Out, Layer, Geometry);
	}

	const Marks& Pointer = Board->AtPointer();
	Layer++;
	for (const Marks::Dot& D : Pointer.Dots)
	{
		const float R = float(D.Radius) * PageUnit;
		FSlateDrawElement::MakeBox(Out, Layer, Geometry.ToPaintGeometry(FVector2f(R * 2, R * 2), FSlateLayoutTransform(PointOf(D.At) - FVector2f(R, R))), &Round, ESlateDrawEffect::None, ColorOf(D.Color).CopyWithNewOpacity(float(D.Opacity)));
	}
	Draw(Pointer.Strokes, Out, ++Layer, Geometry);
	if (!Pointer.bTip) return Layer;

	// The words beside the pointer, on the side that has room
	const FString Length = ToText(Pointer.Large);
	const FVector2f LengthSize = Length.IsEmpty() ? FVector2f::ZeroVector : SizeOf(Length, Large);
	FVector2f Size = LengthSize;
	for (const std::string& Words : Pointer.Small)
	{
		const FVector2f Its = SizeOf(ToText(Words), Plain);
		Size = FVector2f(FMath::Max(Size.X, Its.X), Size.Y + Its.Y);
	}
	const FVector2f Edge(9 * PageUnit, 4 * PageUnit), Whole = Size + Edge * 2, Point = PointOf(Pointer.At), Limit = FVector2f(FVector2D(Geometry.GetLocalSize()));
	const float Away = 18 * PageUnit;
	FVector2f At(Point.X + Away, Point.Y + Away);
	if (At.X + Whole.X > Limit.X) At.X = FMath::Max(0.f, Point.X - Away - Whole.X);
	if (At.Y + Whole.Y > Limit.Y) At.Y = FMath::Max(0.f, Point.Y - Away - Whole.Y);
	FSlateDrawElement::MakeBox(Out, ++Layer, Geometry.ToPaintGeometry(Whole, FSlateLayoutTransform(At)), &Flat, ESlateDrawEffect::None, ColorOf(0x0a55c4));
	At += Edge;
	Layer++;
	if (!Length.IsEmpty()) FSlateDrawElement::MakeText(Out, Layer, Geometry.ToPaintGeometry(LengthSize, FSlateLayoutTransform(At)), Length, Large, ESlateDrawEffect::None, FLinearColor::White);
	At.Y += LengthSize.Y;
	for (const std::string& Words : Pointer.Small)
	{
		const FString Text = ToText(Words);
		const FVector2f Its = SizeOf(Text, Plain);
		FSlateDrawElement::MakeText(Out, Layer, Geometry.ToPaintGeometry(Its, FSlateLayoutTransform(At)), Text, Plain, ESlateDrawEffect::None, FLinearColor::White);
		At.Y += Its.Y;
	}
	return Layer;
}

// ---- From the hand ----
static Stage::Plan::Spot SpotAt(const FGeometry& Geometry, const FVector2D& OnDesktop)
{
	const FVector2D At = FVector2D(Geometry.AbsoluteToLocal(OnDesktop)) / Stage::Plan::PageUnit;
	return {At.X, At.Y};
}
static Stage::Plan::Spot HandAt(const FGeometry& Geometry, const FPointerEvent& Event) { return SpotAt(Geometry, FVector2D(Event.GetScreenSpacePosition())); }

FReply SPlanPicture::Join(const FPointerEvent& Event)
{
	if (bDeaf) return FReply::Unhandled();
	const bool bNew = !Button.IsValid();
	if (bNew) Button = Expected;
	Expected = FKey();
	if (!Button.IsValid()) return FReply::Unhandled();
	if (!Event.IsMouseButtonDown(Button)) // it came up where this did not hear of it
	{
		Drop();
		return FReply::Unhandled();
	}
	const FGeometry& Geometry = GetTickSpaceGeometry();
	if (bNew) Board->Grab(SpotAt(Geometry, FVector2D(Event.GetLastScreenSpacePosition())), Button == EKeys::LeftMouseButton && !Event.IsShiftDown()); // with Shift the stage moves sideways, so this does too
	Board->Move(HandAt(Geometry, Event), Event.IsAltDown(), Event.IsShiftDown());
	return FReply::Handled().CaptureMouse(AsShared());
}

FKey SPlanPicture::LetGo()
{
	const bool bHeld = Button.IsValid();
	const FKey Its = bHeld ? Button : Expected;
	Expected = FKey();
	if (!bHeld) return Its;
	Drop();
	FSlateApplication::Get().ReleaseAllPointerCapture();
	return Its;
}

void SPlanPicture::Drop()
{
	Button = FKey();
	Board->Cancel();
}

FReply SPlanPicture::OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event)
{
	FReply Out = FReply::Handled().CaptureMouse(AsShared());
	if (const TSharedPtr<SWidget> To = Page.Pin()) Out.SetUserFocus(To.ToSharedRef());
	if (Button.IsValid()) return Out;
	Expected = FKey();
	Button = Event.GetEffectingButton();
	Board->Down(HandAt(Geometry, Event), Button == EKeys::LeftMouseButton);
	return Out;
}

FReply SPlanPicture::OnMouseButtonUp(const FGeometry& Geometry, const FPointerEvent& Event)
{
	Expected = FKey();
	if (Event.GetEffectingButton() != Button) return FReply::Handled();
	Button = FKey();
	Board->Up(HandAt(Geometry, Event), Event.IsAltDown(), Event.IsShiftDown());
	return FReply::Handled().ReleaseMouseCapture();
}

FReply SPlanPicture::OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (bDeaf) return FReply::Handled();
	if (!HasMouseCapture() && Join(Event).IsEventHandled()) return FReply::Handled().CaptureMouse(AsShared());
	Board->Move(HandAt(Geometry, Event), Event.IsAltDown(), Event.IsShiftDown());
	return FReply::Handled();
}

void SPlanPicture::OnMouseLeave(const FPointerEvent& Event)
{
	SLeafWidget::OnMouseLeave(Event);
	if (!Button.IsValid() && !bDeaf) Board->Leave();
}

void SPlanPicture::OnMouseCaptureLost(const FCaptureLostEvent& Event) { Drop(); }

FReply SPlanPicture::OnMouseWheel(const FGeometry& Geometry, const FPointerEvent& Event)
{
	Board->Zoom(FMath::Exp(FMath::Clamp(double(Event.GetWheelDelta()), -5., 5.) * .16), HandAt(Geometry, Event));
	return FReply::Handled();
}

FReply SPlanPicture::OnTouchGesture(const FGeometry& Geometry, const FPointerEvent& Event)
{
	// Two fingers that scroll come as a wheel, because this leaves them alone
	if (Event.GetGestureType() != EGestureEvent::Magnify) return FReply::Unhandled();
	Board->Zoom(FMath::Exp(FMath::Clamp(double(Event.GetGestureDelta().X) * 1.2, -.8, .8)), HandAt(Geometry, Event));
	return FReply::Handled();
}

FCursorReply SPlanPicture::OnCursorQuery(const FGeometry& Geometry, const FPointerEvent& Event) const
{
	if (Board->IsDragging()) return FCursorReply::Cursor(EMouseCursor::GrabHandClosed);
	return FCursorReply::Cursor(Board->Tool().IsOn() ? EMouseCursor::Crosshairs : EMouseCursor::Default);
}

// ---- For the legends ----
void SPlanSign::Construct(const FArguments& Args, const std::vector<Stage::Plan::Stroke>& InLines, float InWide, float InHigh)
{
	Lines = InLines;
	Wide = InWide;
	High = InHigh;
}

int32 SPlanSign::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	Stage::Plan::Draw(Lines, Out, Layer, Geometry);
	return Layer;
}
