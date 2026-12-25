#include "TimePanel.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "HAL/PlatformTime.h"
#include "StageAnimals.h"
#include "StageCrowd.h"
#include "StageSky.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "TimePanel"

static constexpr float PanelWide = 400, NameWide = 94, ValueWide = 48, RefusalWide = 104;
static constexpr double Refuses = 1.8; // seconds until it is clean again
static constexpr double SliderBegins = 12; // the slider goes from noon to noon, so that the night is in one piece

static FSlateFontInfo PanelFont(int32 Size, const char* Weight = "Regular") { return FCoreStyle::GetDefaultFontStyle(Weight, Size); }

void STimePanel::Construct(const FArguments& Args, AStageSky* InSky, AStageCrowd* InCrowd, AStageAnimals* InAnimals)
{
	Sky = InSky;
	Crowd = InCrowd;
	Animals = InAnimals;
	OnUse = Args._OnUse;
	Panel = FSlateRoundedBoxBrush(FLinearColor(.01f, .01f, .015f, .72f), 10.f);

	const TSharedRef<SWrapBox> Moments = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
	if (InSky)
		for (const AStageSky::FMoment& Moment : InSky->Moments())
			Moments->AddSlot()[Args._Button(Moment.Name, [this, Hour = Moment.Hour]
			{
				if (Sky.IsValid()) Sky->GlideTo(Hour);
				OnUse.ExecuteIfBound();
			})];

	const TSharedRef<SHorizontalBox> Scale = SNew(SHorizontalBox);
	const TCHAR* Hours[] = {TEXT("12:00"), TEXT("18:00"), TEXT("0:00"), TEXT("6:00"), TEXT("12:00")};
	for (int32 I = 0; I < UE_ARRAY_COUNT(Hours); I++)
	{
		if (I) Scale->AddSlot().FillWidth(1)[SNew(SBox)];
		Scale->AddSlot().AutoWidth()[SNew(STextBlock).Font(PanelFont(9)).ColorAndOpacity(FLinearColor(.7f, .7f, .73f)).Text(FText::FromString(Hours[I]))];
	}

	ChildSlot
	[
		SNew(SBorder).BorderImage(&Panel).Padding(FMargin(16, 12, 16, 14)).Visibility(EVisibility::SelfHitTestInvisible)
		[
			SNew(SBox).WidthOverride(PanelWide)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Bottom)[SNew(STextBlock).Font(PanelFont(22, "Bold")).Text_Lambda([this] { return Sky.IsValid() ? Sky->ClockText() : FText(); })]
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Bottom).Padding(10, 0, 0, 3)[SNew(STextBlock).Font(PanelFont(13)).Text_Lambda([this] { return Sky.IsValid() ? Sky->PartOfDay() : FText(); })]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 0)
				[
					SNew(SSlider).IsFocusable(false)
					.Value_Lambda([this] { const double Hour = Sky.IsValid() ? Sky->Hour() : 0; return float((Hour < SliderBegins ? Hour + 24 - SliderBegins : Hour - SliderBegins) / 24); })
					.OnValueChanged_Lambda([this](float Value)
					{
						if (Sky.IsValid()) Sky->SetHour(SliderBegins + FMath::Min(Value, .9999f) * 24); // the last noon is the first one again
						OnUse.ExecuteIfBound();
					})
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 12)[Scale]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)[Moments]
				+ SVerticalBox::Slot().AutoHeight()[Share(LOCTEXT("Clouds", "Clouds"), [this] { return Sky.IsValid() ? Sky->Clouds() : 0; }, [this](float V) { if (Sky.IsValid()) Sky->SetClouds(V); })]
				+ SVerticalBox::Slot().AutoHeight()[Share(LOCTEXT("Haze", "Haze"), [this] { return Sky.IsValid() ? Sky->Haze() : 0; }, [this](float V) { if (Sky.IsValid()) Sky->SetHaze(V); })]
				+ SVerticalBox::Slot().AutoHeight()[Share(LOCTEXT("People", "People"), [this] { return Crowd.IsValid() ? Crowd->Share() : 0; }, [this](float V) { if (Crowd.IsValid()) Crowd->SetShare(V); })]
				+ SVerticalBox::Slot().AutoHeight()[Share(LOCTEXT("Animals", "Animals"), [this] { return Animals.IsValid() ? Animals->Share() : 0; }, [this](float V) { if (Animals.IsValid()) Animals->SetShare(V); })]
				+ SVerticalBox::Slot().AutoHeight()[MoopLevel()]
			]
		]
	];
}

/** A slider from nothing to 100%. */
TSharedRef<SWidget> STimePanel::Share(const FText& Name, TFunction<float()> Get, TFunction<void(float)> Set)
{
	return SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox).WidthOverride(NameWide)[SNew(STextBlock).Font(PanelFont(12)).Text(Name)]]
		+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(0, 8)
		[
			SNew(SSlider).IsFocusable(false).Value_Lambda([Get] { return Get(); }).OnValueChanged_Lambda([this, Set = MoveTemp(Set)](float Value) { Set(Value); OnUse.ExecuteIfBound(); })
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
		[
			SNew(SBox).WidthOverride(ValueWide).HAlign(HAlign_Right)[SNew(STextBlock).Font(PanelFont(12)).Text_Lambda([Get] { return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(FMath::RoundToInt(Get() * 100))); })]
		];
}

bool STimePanel::IsRefusing() const { return FPlatformTime::Seconds() < RefusedAt + Refuses; }

/** From 0 to 10, but it goes back to 0 whatever anybody does. */
TSharedRef<SWidget> STimePanel::MoopLevel()
{
	return SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox).WidthOverride(NameWide)[SNew(STextBlock).Font(PanelFont(12)).Text(LOCTEXT("Moop", "Moop level"))]]
		+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(0, 8)
		[
			SNew(SSlider).IsFocusable(false).StepSize(.1f).MouseUsesStep(true).Value_Lambda([this] { return IsRefusing() ? Moop : 0.f; })
			.OnValueChanged_Lambda([this](float Value)
			{
				Moop = FMath::RoundToFloat(Value * 10) / 10;
				RefusedAt = Moop > 0 ? FPlatformTime::Seconds() : -100;
				OnUse.ExecuteIfBound();
			})
			.OnMouseCaptureEnd_Lambda([this] { Moop = 0; })
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
		[
			SNew(SBox).WidthOverride(RefusalWide).HAlign(HAlign_Right)
			[
				SNew(STextBlock).Font_Lambda([this] { return PanelFont(12, IsRefusing() ? "Bold" : "Regular"); }).ColorAndOpacity_Lambda([this] { return IsRefusing() ? FSlateColor(FLinearColor(1, .12f, .3f)) : FSlateColor::UseForeground(); })
				.Text_Lambda([this] { return IsRefusing() ? LOCTEXT("Refused", "Invalid value") : LOCTEXT("Clean", "Clean"); })
			]
		];
}

#undef LOCTEXT_NAMESPACE
