#include "InputView.h"

#include "Brushes/SlateColorBrush.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "InputCoreTypes.h"
#include "Rendering/DrawElements.h"
#include "Rendering/SlateRenderer.h"
#include "StageData.h"
#include "StageShow.h"
#include "StageStyle.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "InputView"

static constexpr float InputWide = 476, InputTile = 25, InputTileHigh = 22, InputTitle = 24, InputCell = 11; // units of the window
static constexpr int32 InputAcross = 32, InputDown = 16, InputTiles = 19; // channels in a row, rows, tiles in a row
static constexpr double InputEvery = .125; // seconds between two looks at the data
static constexpr float InputJust = 1;      // seconds that a channel stays marked after it changed

static FText InputText(const std::string& Words) { return FText::FromString(UTF8_TO_TCHAR(Words.c_str())); }

// ---- The tiles and the channels ----
void SInputGrid::Construct(const FArguments& Args, const FStageData& InData)
{
	Data = &InData;
	OnChoose = Args._OnChoose;
	White = FSlateColorBrush(FLinearColor::White);
	SetCursor(EMouseCursor::Hand);
}

void SInputGrid::Show(std::vector<Stage::UniverseNow> InNow, const std::vector<Stage::Warning>& Warnings, int32 Light)
{
	Now = MoveTemp(InNow);
	TSet<int32> All;
	for (const Stage::Fixture& F : Data->Fixtures)
		for (const Stage::ChannelsOf& A : F.At) All.Add(A.Universe);
	for (const Stage::UniverseNow& U : Now) All.Add(U.Number);
	const int32 Rows = Numbers.Num();
	Numbers = All.Array();
	Numbers.Sort();
	Warned.Reset();
	for (const Stage::Warning& W : Warnings)
		for (const int Number : W.Universes) Warned.Add(Number);
	if (Light != Chosen && Data->Fixtures.size() > size_t(FMath::Max(0, Light)) && Light >= 0) // to the light that somebody has just chosen
	{
		const std::vector<Stage::ChannelsOf>& At = Data->Fixtures[size_t(Light)].At;
		if (!At.empty() && std::none_of(At.begin(), At.end(), [this](const Stage::ChannelsOf& A) { return A.Universe == Universe; }))
		{
			Universe = At[0].Universe;
			Clicked = 0;
		}
	}
	Chosen = Light;
	if (!Numbers.Contains(Universe) && !Numbers.IsEmpty()) Universe = Numbers[0];
	Invalidate(Rows == Numbers.Num() ? EInvalidateWidgetReason::Paint : EInvalidateWidgetReason::Layout);
}

const Stage::UniverseNow* SInputGrid::Its() const
{
	for (const Stage::UniverseNow& U : Now)
		if (U.Number == Universe) return &U;
	return nullptr;
}

FText SInputGrid::Says() const
{
	const int32 Channel = Over ? Over : Clicked;
	if (!Channel) return LOCTEXT("Point", "Point at a channel. A click chooses its light. A white line under it: it has just changed.");
	const Stage::UniverseNow* U = Its();
	return InputText(Stage::ChannelSays(Data->Fixtures, Universe, Channel, U ? U->Data[size_t(Channel - 1)] : 0));
}

float SInputGrid::TilesHigh() const { return float(FMath::DivideAndRoundUp(FMath::Max(1, Numbers.Num()), InputTiles)) * InputTileHigh; }
FVector2D SInputGrid::ComputeDesiredSize(float Scale) const { return FVector2D(InputWide, TilesHigh() + InputTitle + InputDown * InputCell); }

void SInputGrid::Under(const FVector2D& Place, int32& Tile, int32& Channel) const
{
	Tile = Channel = 0;
	if (Place.X < 0 || Place.Y < 0 || Place.X >= InputWide) return;
	if (Place.Y < TilesHigh())
	{
		const int32 Column = int32(Place.X / InputTile), Number = int32(Place.Y / InputTileHigh) * InputTiles + Column;
		if (Column < InputTiles && Number < Numbers.Num()) Tile = Number + 1;
		return;
	}
	const double Y = Place.Y - TilesHigh() - InputTitle;
	if (Y >= 0 && Y < InputDown * InputCell) Channel = int32(Y / InputCell) * InputAcross + int32(Place.X / InputWide * InputAcross) + 1;
}

FReply SInputGrid::OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (Event.GetEffectingButton() != EKeys::LeftMouseButton) return FReply::Unhandled();
	int32 Tile = 0, Channel = 0;
	Under(FVector2D(Geometry.AbsoluteToLocal(Event.GetScreenSpacePosition())), Tile, Channel);
	if (Tile)
	{
		Universe = Numbers[Tile - 1];
		Clicked = 0;
	}
	if (Channel)
	{
		Clicked = Channel;
		const int32 Light = Stage::LightAt(Data->Fixtures, Universe, Channel);
		if (Light >= 0 && Light != Chosen)
		{
			Chosen = Light; // it stays in this universe, also if the light begins in the one before
			OnChoose.ExecuteIfBound(Light);
		}
	}
	Invalidate(EInvalidateWidgetReason::Paint);
	return FReply::Handled();
}

FReply SInputGrid::OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event)
{
	int32 Tile = 0;
	Under(FVector2D(Geometry.AbsoluteToLocal(Event.GetScreenSpacePosition())), Tile, Over);
	Invalidate(EInvalidateWidgetReason::Paint);
	return FReply::Unhandled();
}

void SInputGrid::OnMouseLeave(const FPointerEvent& Event)
{
	SLeafWidget::OnMouseLeave(Event);
	Over = 0;
	Invalidate(EInvalidateWidgetReason::Paint);
}

int32 SInputGrid::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	const float Fade = Style.GetColorAndOpacityTint().A; // the buttons go away while the mouse rests
	const TSharedRef<FSlateFontMeasure> Measure = FSlateApplication::Get().GetRenderer()->GetFontMeasureService();
	const auto Box = [&](float X, float Y, float W, float H, const FLinearColor& Colour, int32 Above = 0)
	{
		FSlateDrawElement::MakeBox(Out, Layer + Above, Geometry.ToPaintGeometry(FVector2f(W, H), FSlateLayoutTransform(FVector2f(X, Y))), &White, ESlateDrawEffect::None, Colour.CopyWithNewOpacity(Colour.A * Fade));
	};
	const auto Frame = [&](float X, float Y, float W, float H, float Thick, const FLinearColor& Colour, int32 Above)
	{
		Box(X, Y, W, Thick, Colour, Above);
		Box(X, Y + H - Thick, W, Thick, Colour, Above);
		Box(X, Y, Thick, H, Colour, Above);
		Box(X + W - Thick, Y, Thick, H, Colour, Above);
	};
	const auto Word = [&](const FString& Text, float X, float Y, float Side, const FSlateFontInfo& Font, const FLinearColor& Colour)
	{
		const FVector2f Size(FVector2D(Measure->Measure(Text, Font)));
		FSlateDrawElement::MakeText(Out, Layer + 3, Geometry.ToPaintGeometry(Size, FSlateLayoutTransform(FVector2f(X - Size.X * Side, Y))), Text, Font, ESlateDrawEffect::None, Colour.CopyWithNewOpacity(Fade));
	};

	// Green: it arrives. Yellow: with a warning
	const FSlateFontInfo Small = StageStyle::Font(8), Bold = StageStyle::Font(10, true);
	for (int32 I = 0; I < Numbers.Num(); I++)
	{
		const float X = float(I % InputTiles) * InputTile, Y = float(I / InputTiles) * InputTileHigh;
		bool bHere = false;
		for (const Stage::UniverseNow& U : Now) bHere = bHere || (U.Number == Numbers[I] && U.Arrives());
		Box(X, Y, InputTile - 2, InputTileHigh - 2, !bHere ? StageStyle::Ink.CopyWithNewOpacity(.08f) : Warned.Contains(Numbers[I]) ? StageStyle::Wait : StageStyle::Good);
		if (Numbers[I] == Universe)
		{
			Frame(X, Y, InputTile - 2, InputTileHigh - 2, 2, StageStyle::On, 2);
			Frame(X + 2, Y + 2, InputTile - 6, InputTileHigh - 6, 1, StageStyle::Deep, 2);
		}
		Word(FString::FromInt(Numbers[I]), X + (InputTile - 2) / 2, Y + 4, .5f, Small, bHere ? StageStyle::OnInk : StageStyle::Soft);
	}

	const Stage::UniverseNow* U = Its();
	const bool bArrives = U && U->Arrives();
	const float Top = TilesHigh() + InputTitle, Wide = InputWide / InputAcross;
	Word(FString::Printf(TEXT("Universe %d%s"), Universe, bArrives ? TEXT("") : TEXT(", does not arrive")), 0, TilesHigh() + 5, 0, Bold, StageStyle::Ink);

	// What each channel does: 0 to 2 red, green and blue, 3 something else, -1 no light
	int32 Does[512];
	bool bOwn[512] = {}, bAnyOwn = false;
	std::fill(std::begin(Does), std::end(Does), -1);
	for (size_t L = 0; L < Data->Fixtures.size(); L++)
	{
		const Stage::Fixture& F = Data->Fixtures[L];
		const bool bStrip = F.Uses.empty() && !F.bLaser && F.Pixels > 0;
		for (const Stage::ChannelsOf& A : F.At)
			for (int32 C = A.From; A.Universe == Universe && C <= FMath::Min(512, A.To); C++)
			{
				Does[C - 1] = bStrip || (F.Pixels > 0 && !F.bLaser && A.To - A.From == 2) ? (C - A.From) % 3 : 3;
				if (int32(L) == Chosen) bOwn[C - 1] = bAnyOwn = true;
			}
	}
	static const FLinearColor Colours[] = {StageStyle::Of(0xff4646), StageStyle::Of(0x5ae66e), StageStyle::Of(0x5a8cff), StageStyle::Ink, StageStyle::Wait}; // the last one: light where no light is
	for (int32 I = 0; I < 512; I++)
	{
		const float X = float(I % InputAcross) * Wide, Y = Top + float(I / InputAcross) * InputCell;
		const int32 Value = U ? U->Data[size_t(I)] : 0;
		const float Share = Value ? .2f + .8f * float(Value) / 255 : 0, Seen = (bArrives ? 1.f : .45f) * (bAnyOwn && !bOwn[I] ? .3f : 1.f);
		const FLinearColor Colour = FMath::Lerp(FLinearColor(.01f, .01f, .01f), Colours[Does[I] < 0 ? 4 : Does[I]], Share * Share); // these colours are linear, those of the page are not
		Box(X, Y, Wide - 1, InputCell - 1, Does[I] < 0 && !Value ? StageStyle::Ink.CopyWithNewOpacity(.04f) : Colour.CopyWithNewOpacity(Seen));
		if (U && U->Still[size_t(I)] >= 0 && U->Still[size_t(I)] < InputJust) Box(X, Y + InputCell - 3, Wide - 1, 2, StageStyle::Ink.CopyWithNewOpacity(Seen), 1);
		if (I + 1 == (Over ? Over : Clicked)) Frame(X - 1, Y - 1, Wide + 1, InputCell + 1, 2, StageStyle::Ink, 2);
	}
	return Layer + 3;
}

// ---- With the words around it ----
void SInputView::Construct(const FArguments& Args, const FStageData& InData, AStageShow* InShow)
{
	Data = &InData;
	Show = InShow;
	Panel = StageStyle::Panel();
	ChildSlot
	[
		SNew(SBorder).BorderImage(&Panel).Padding(FMargin(12, 10))
		[
			SNew(SBox).WidthOverride(InputWide)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()[SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity(StageStyle::Ink).AutoWrapText(true).Text_Lambda([this] { return Says; })]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)
				[
					SNew(SBox).MaxDesiredHeight(104).Visibility_Lambda([this] { return Wrong.IsEmpty() ? EVisibility::Collapsed : EVisibility::Visible; })
					[
						SNew(SScrollBox).ConsumeMouseWheel(EConsumeMouseWheel::Always) // or the stage would come closer
						+ SScrollBox::Slot()[SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity(StageStyle::Wait).AutoWrapText(true).Text_Lambda([this] { return Wrong; })]
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 0)[SAssignNew(Grid, SInputGrid, InData).OnChoose(Args._OnChoose)]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 5, 0, 0)[SNew(STextBlock).Font(StageStyle::Font(10)).ColorAndOpacity(StageStyle::Soft).AutoWrapText(true).Text_Lambda([this] { return Grid ? Grid->Says() : FText(); })]
			]
		]
	];
}

/** Only comes while the view is open, so it costs nothing otherwise. */
void SInputView::Tick(const FGeometry& Geometry, const double Now, const float Seconds)
{
	SCompoundWidget::Tick(Geometry, Now, Seconds);
	if (!Show.IsValid() || !Show->Input() || (Last >= 0 && Now - Last < InputEvery)) return;
	Last = Now;
	std::vector<Stage::UniverseNow> All = Show->Input()->Look();
	const std::vector<Stage::Warning> Warnings = Stage::WarningsOf(All, Data->Fixtures);
	Says = InputText(Stage::ArrivingText(All, Show->Incoming().Used));
	std::string Words;
	for (const Stage::Warning& W : Warnings) Words += (Words.empty() ? "" : "\n") + W.Says;
	Wrong = InputText(Words);
	Grid->Show(MoveTemp(All), Warnings, Show->Check().Light());
}

#undef LOCTEXT_NAMESPACE
