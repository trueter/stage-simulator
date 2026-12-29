#include "HearsView.h"

#include "Brushes/SlateColorBrush.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "Rendering/DrawElements.h"
#include "Rendering/SlateRenderer.h"
#include "StageLaser.h"
#include "StageShow.h"
#include "StageStyle.h"

// Seconds that the curves go back, and how often they are written down
static constexpr double HearsSong = 240; // the same for the chapters
static constexpr double HearsBack = 10, HearsEvery = 1. / 30;
static constexpr float HearsWide = 500, HearsNames = 112, HearsCurves = 92, HearsList = 370, HearsLine = 18, HearsSure = .3f; // units of the window. Sure: as in packages/lights/src/ear.ts

void SHearsView::Construct(const FArguments& Args, AStageShow* InShow)
{
	Show = InShow;
	Laser = Args._Laser;
	White = FSlateColorBrush(FLinearColor::White);
	ForceVolatile(true); // it is another one in every frame
}

FVector2D SHearsView::ComputeDesiredSize(float Scale) const { return FVector2D(HearsWide, HearsList + 7 * HearsLine); }

/** Only comes while the view is open, so the curves begin anew each time. */
void SHearsView::Tick(const FGeometry& Geometry, const double Now, const float Seconds)
{
	SLeafWidget::Tick(Geometry, Now, Seconds);
	if (!Show.IsValid()) return;
	Time = Now;
	if (!Past.IsEmpty() && Now - Past.Last().At < HearsEvery) return;
	if (!Past.IsEmpty() && Now - Past.Last().At > 1) Past.Reset();
	const Stage::Heard& Hears = Show->HeardNow();
	const Stage::LiveNow& Live = Show->PlayNow();
	FMoment M;
	M.At = Now;
	M.Bass = Hears.Bass;
	M.Middle = Hears.Middle;
	M.Treble = Hears.Treble;
	M.Lost = Hears.Lost;
	for (const float Zone : Hears.Zones) M.Light += Zone;
	Brightest = FMath::Max3(M.Light, Brightest * .9995f, .5f);
	M.Light /= Brightest;
	M.bKick = !Past.IsEmpty() && Hears.Kicks > KicksThen;
	M.bBetween = Hears.Between > BetweenThen;
	KicksThen = Hears.Kicks;
	BetweenThen = Hears.Between;
	const int32 Beat = Live.On > 0 ? int32(Live.Beat) : -1;
	M.bBeat = Beat >= 0 && Beat != BeatThen;
	BeatThen = Beat;
	if (!Past.IsEmpty() && Show->EventCount() != EventsThen)
	{
		const TArray<AStageShow::FHappened>& Last = Show->LastEvents();
		for (int32 I = FMath::Max(0, Last.Num() - int32(Show->EventCount() - EventsThen)); I < Last.Num(); I++)
			if (!Last[I].Sign.IsEmpty()) M.Sign = Last[I].Sign;
	}
	EventsThen = Show->EventCount();
	Past.Add(MoveTemp(M));
	int32 Old = 0;
	while (Old < Past.Num() && Past[Old].At < Now - HearsBack) Old++;
	Past.RemoveAt(0, Old);
}

int32 SHearsView::OnPaint(const FPaintArgs& Args, const FGeometry& Geometry, const FSlateRect& Around, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const
{
	if (!Show.IsValid()) return Layer;
	const Stage::Heard& Hears = Show->HeardNow();
	const Stage::LiveNow& Live = Show->PlayNow();
	const FLivePlan& Plan = Show->Look().Live();
	const FLinearColor Ink = StageStyle::Ink, Soft = StageStyle::Soft, Low = StageStyle::On, Mid = StageStyle::Pink, High = StageStyle::Cold, Good = StageStyle::Good, Bad = StageStyle::Stop, Light = StageStyle::Lamp, Empty = Ink.CopyWithNewOpacity(.1f);
	const TSharedRef<FSlateFontMeasure> Measure = FSlateApplication::Get().GetRenderer()->GetFontMeasureService();
	const float Scale = FMath::Max(Geometry.Scale, .01f);
	const FSlateFontInfo Plain = StageStyle::Font(9), Bold = StageStyle::Font(9, true);
	const auto Box = [&](float X, float Y, float W, float H, const FLinearColor& Colour, int32 Above = 0)
	{
		if (W > 0 && H > 0) FSlateDrawElement::MakeBox(Out, Layer + Above, Geometry.ToPaintGeometry(FVector2f(W, H), FSlateLayoutTransform(FVector2f(X, Y))), &White, ESlateDrawEffect::None, Colour);
	};
	/** Y: the top of the letters. Side: 0 begins at X, 1 ends there. */
	const auto Word = [&](const FString& Text, float X, float Y, const FLinearColor& Colour, float Side = 0, bool bBold = false)
	{
		const FSlateFontInfo& Font = bBold ? Bold : Plain;
		const FVector2f Size(FVector2D(Measure->Measure(Text, Font, Scale)) / Scale); // letters are not exactly as wide in every size of the window
		FSlateDrawElement::MakeText(Out, Layer + 3, Geometry.ToPaintGeometry(Size, FSlateLayoutTransform(FVector2f(X - Size.X * Side, Y))), Text, Font, ESlateDrawEffect::None, Colour);
	};
	const auto Bar = [&](float X, float Y, float W, float H, float Share, const FLinearColor& Colour)
	{
		Box(X, Y, W, H, Empty);
		Box(X, Y, W * FMath::Clamp(Share, 0.f, 1.f), H, Colour, 1);
	};
	const auto Percent = [](float Share) { return FMath::RoundToInt(Share * 100); };
	const bool bOn = Live.On > 0, bHears = Hears.Arrives > 0;
	const float Half = HearsWide / 2 - 8, Right = Half + 16, Rest = HearsWide - Right;

	// What arrives
	Word(TEXT("What arrives"), 0, 0, Ink, 0, true);
	Word(!bHears ? FString(TEXT("no sound")) : Hears.Loud < -110 ? FString(TEXT("silence")) : FString::Printf(TEXT("%.0f dB"), Hears.Loud), Half, 0, Soft, 1);
	const float Each = Half / Stage::Heard::BandCount;
	for (int32 B = 0; B < Stage::Heard::BandCount; B++)
	{
		const float H = bHears ? FMath::Clamp((Hears.Bands[B] + 75) / 60, 0.f, 1.f) * 58 : 0;
		Box(B * Each, 18, Each - 2, 58, Empty);
		Box(B * Each, 76 - H, Each - 2, H, B < 7 ? Low : B < 9 ? Soft : B < 17 ? Mid : B < 20 ? Soft : High, 1);
	}

	// What it makes of it
	Word(TEXT("What it understands"), Right, 0, Ink, 0, true);
	const bool bLinked = Show->IsLinked();
	const bool bLed = Show->IsSavedLeading(); // rekordbox has taken this song apart
	Word(bLed ? FString::Printf(TEXT("%.1f beats, rekordbox"), Live.Bpm) : bLinked ? FString::Printf(TEXT("%.1f beats, from Link"), Live.Bpm) : Hears.Bpm > 0 ? FString::Printf(TEXT("%.1f beats a minute"), Hears.Bpm) : Live.Known > 0 ? FString::Printf(TEXT("%.1f beats, by hand"), Live.Bpm) : FString(TEXT("no beat yet")), Right, 16, bLed || bLinked || Hears.Bpm > 0 ? Good : Soft);
	if (bHears && !bLinked && !bLed) Word(FString::Printf(TEXT("%d %% sure"), Percent(Hears.Sure)), HearsWide, 16, Hears.Sure >= HearsSure ? Good : Soft, 1);
	for (int32 I = 0; I < 4; I++) Box(Right + I * Rest / 4, 34, Rest / 4 - 3, 6, bOn && int32(Live.Beat) == I ? Low : Empty);
	Word(FString::Printf(TEXT("Strength %d %%"), Percent(Hears.Strength)), Right, 43, Ink);
	const TArray<AStageShow::FChapter>& Story = Show->Chapters();
	Word(!bOn ? FString(TEXT("not playing")) : Story.IsEmpty() ? FString() : Story.Last().Name, HearsWide, 43, Ink, 1, true);
	Bar(Right, 60, Rest, 7, Hears.Strength, Low);
	for (const float Step : Plan.Steps) Box(Right + Step * Rest - .5f, 58, 1.5f, 11, Ink, 2);
	if (bHears) Word(FString::Printf(TEXT("loud %d  bass %d  treble %d"), Percent(Hears.Loudness), Percent(Hears.Low), Percent(Hears.High)), Right, 69, Soft);
	if (Hears.Gap > 0) Word(FString::Printf(TEXT("no bass for %.1f s"), Hears.Gap), HearsWide, 69, Bad, 1);

	// The last seconds
	const auto Where = [this](double At) { return float(HearsWide - (Time - At) / HearsBack * (HearsWide - HearsNames)); };
	for (int32 I = 0; I < Past.Num(); I++)
	{
		const FMoment& M = Past[I];
		const float X = FMath::Max(HearsNames, Where(M.At)), W = (I + 1 < Past.Num() ? Where(Past[I + 1].At) : HearsWide) - X;
		const auto Column = [&](float From, float Height, float Share, const FLinearColor& Colour) { Box(X, From + Height * (1 - FMath::Clamp(Share, 0.f, 1.f)), W, Height * FMath::Clamp(Share, 0.f, 1.f), Colour.CopyWithNewOpacity(.7f)); };
		Column(HearsCurves + 6, 30, M.Bass, Low);
		Column(HearsCurves + 39, 22, M.Middle, Mid);
		Column(HearsCurves + 64, 18, M.Treble, High);
		Column(HearsCurves + 86, 38, M.Light, Light);
		if (M.Lost > .02f) Box(X, HearsCurves + 86, FMath::Max(W, 2.f), M.Lost * 38, Bad, 1);
		if (M.bBeat) Box(X, HearsCurves, 1, 126, Ink.CopyWithNewOpacity(.25f), 1);
		if (M.bKick) Box(X - 1, HearsCurves + (M.bBetween ? 2 : 0), 3, M.bBetween ? 3 : 5, M.bBetween ? Ink.CopyWithNewOpacity(.4f) : Ink, 2);
	}
	float Free = 2 * HearsWide;
	for (int32 I = Past.Num() - 1; I >= 0; I--) // the newest first: a word that would lie on it has to go
	{
		if (Past[I].Sign.IsEmpty()) continue;
		const float X = FMath::Min(float(Where(Past[I].At)) + 2, HearsWide - 40);
		if (X <= HearsNames + 2 || X + float(Measure->Measure(Past[I].Sign, Bold).X) + 4 > Free) continue;
		Word(Past[I].Sign, X, HearsCurves + 5, Ink, 0, true);
		Free = X;
	}
	Word(TEXT("Bass"), 0, HearsCurves + 5, Ink);
	Word(TEXT("Middle"), 0, HearsCurves + 38, Ink);
	Word(TEXT("Treble"), 0, HearsCurves + 62, Ink);
	Word(TEXT("Light on the stage"), 0, HearsCurves + 84, Ink);

	// The chapters of the last minutes, with their colours
	Word(TEXT("The song so far"), 0, 226, Ink, 0, true);
	const double Clock = FPlatformTime::Seconds();
	const int32 Bars = int32(Live.Since / 4);
	if (bOn && !Story.IsEmpty()) Word(FString::Printf(TEXT("%s for %d bar%s%s%s"), *Story.Last().Name, Bars, Bars == 1 ? TEXT("") : TEXT("s"), Live.Building > 0 ? TEXT(", building up") : TEXT(""), bLed && Hears.Next[0] ? *FString::Printf(TEXT(". %s in %d"), UTF8_TO_TCHAR(Hears.Next), int32(Hears.NextIn)) : TEXT("")), HearsWide, 226, Soft, 1);
	for (int32 I = 0; I < Story.Num(); I++)
	{
		const double Until = I + 1 < Story.Num() ? Story[I + 1].At : Clock;
		const float X = FMath::Max(0.f, HearsWide - float((Clock - Story[I].At) / HearsSong) * HearsWide), W = HearsWide - float((Clock - Until) / HearsSong) * HearsWide - X;
		if (W <= 0) continue;
		Box(X, 245, FMath::Max(1.f, W - 1), 12, Story[I].Colours[0], 1);
		Box(X, 257, FMath::Max(1.f, W - 1), 6, Story[I].Colours[1], 1);
		Box(X, 263, FMath::Max(1.f, W - 1), 4, Story[I].Colours[2], 1);
		if (Story[I].bBuild) Box(X + W - 4, 245, 2, 22, Ink, 2);
		const float Wide = float(Measure->Measure(Story[I].Name, Bold, Scale).X) / Scale;
		if (W < Wide + 10) continue;
		Box(X + 2, 246, Wide + 4, 13, FLinearColor(0, 0, 0, .55f), 2);
		Word(Story[I].Name, X + 4, 244, Ink, 0, true);
	}
	if (bOn)
	{
		const int32 Mood = int32(Live.Mood), Level = int32(Live.Level), Look = int32(Live.Look), Pattern = Laser.IsValid() ? Laser->PatternNow() : -1;
		if (Live.Safe <= 0 && Live.Moment < 0 && Plan.Levels.IsValidIndex(Level) && Plan.Levels[Level].Looks.IsValidIndex(Look) && Plan.Moods.IsValidIndex(Mood)) Word(FString::Printf(TEXT("%s, colours %s"), *Plan.Levels[Level].Looks[Look].ToString(), *Plan.Moods[Mood].Name.ToString()), 0, 270, Soft);
		const bool bBeams = Pattern >= 0 && !Stage::IsSheet(Stage::LaserPattern(Pattern));
		if (Laser.IsValid() && Laser->IsPlayed()) Word(Pattern < 0 ? FString(TEXT("Laser dark")) : FString::Printf(TEXT("Laser: %s, %s%d %%"), *Laser->Patterns()[Pattern].ToString(), bBeams ? *FString::Printf(TEXT("%d beams, "), int32(Live.LaserBeams)) : TEXT(""), Percent(Live.LaserBright)), HearsWide, 270, Soft, 1);
	}

	// What the lights do
	const int32 Flashes = Show->Look().Flashes();
	Word(TEXT("What the lights do"), 0, 290, Ink, 0, true);
	Word(Hears.Lost > .02f ? FString::Printf(TEXT("The flash limit of %d a second takes %d %% away"), Flashes, Percent(Hears.Lost)) : FString::Printf(TEXT("Within the flash limit of %d a second"), Flashes), HearsWide, 290, Hears.Lost > .02f ? Bad : Soft, 1);
	for (int32 Z = 0; Z < FMath::Min(Plan.Zones.Num(), Stage::Heard::ZoneCount); Z++)
	{
		const float X = float(Z % 4) * HearsWide / 4, Y = 307 + float(Z / 4) * 27;
		Word(Plan.Zones[Z], X, Y, Soft);
		Bar(X, Y + 16, HearsWide / 4 - 8, 6, FMath::Sqrt(Hears.Zones[Z] / 3), Light);
	}

	// What happened last
	const TArray<AStageShow::FHappened>& Last = Show->LastEvents();
	for (int32 I = 0; I < Last.Num(); I++)
	{
		const AStageShow::FHappened& One = Last[Last.Num() - 1 - I];
		const float Y = HearsList + float(I) * HearsLine;
		Word(One.Clock, 0, Y, Soft);
		Word(One.bByHand ? TEXT("hand") : TEXT("music"), 60, Y, One.bByHand ? High : Low, 0, true);
		Word(One.What.Len() > 72 ? One.What.Left(70) + TEXT("\u2026") : One.What, 104, Y, Ink);
	}
	return Layer + 4;
}
