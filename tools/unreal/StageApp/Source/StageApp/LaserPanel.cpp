#include "LaserPanel.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "LaserPanel"

static constexpr float LaserPanelWide = 400;

static FSlateFontInfo LaserFont(int32 Size, const char* Weight = "Regular") { return FCoreStyle::GetDefaultFontStyle(Weight, Size); }

void SLaserPanel::Construct(const FArguments& Args, AStageLaser* InLaser)
{
	Laser = InLaser;
	OnUse = Args._OnUse;
	Panel = FSlateRoundedBoxBrush(FLinearColor(.01f, .01f, .015f, .72f), 10.f);

	const TSharedRef<SWrapBox> Patterns = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
	const TSharedRef<SWrapBox> Colours = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
	if (InLaser)
	{
		for (int32 I = 0; I < InLaser->Patterns().Num(); I++)
			Patterns->AddSlot()[Args._Button(InLaser->Patterns()[I], [this, I]
			{
				if (Laser.IsValid()) Laser->SetPattern(I);
				OnUse.ExecuteIfBound();
			}, [this, I] { return Laser.IsValid() && !Laser->IsLed() && !Laser->IsPlayed() && Laser->Pattern() == I; })];
		for (int32 I = 0; I < InLaser->Colours().Num(); I++)
			Colours->AddSlot()[Args._Button(InLaser->Colours()[I].Name, [this, I]
			{
				if (Laser.IsValid()) Laser->SetColour(I);
				OnUse.ExecuteIfBound();
			}, [this, I] { return Laser.IsValid() && !Laser->IsLed() && !Laser->IsPlayed() && Laser->Colour() == I; })];
	}

	const auto Degrees = [](double V) { return FText::Format(LOCTEXT("Degrees", "{0}\u00b0"), FText::AsNumber(FMath::RoundToInt(V))); };
	ChildSlot
	[
		SNew(SBorder).BorderImage(&Panel).Padding(FMargin(16, 12, 16, 14)).Visibility(EVisibility::SelfHitTestInvisible)
		[
			SNew(SBox).WidthOverride(LaserPanelWide)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(STextBlock).Font(LaserFont(22, "Bold")).Text(LOCTEXT("Title", "Laser"))]
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(14, 0, 0, 0)
					[
						Args._Button(LOCTEXT("On", "On"), [this]
						{
							if (Laser.IsValid()) Laser->TurnOn(!Laser->IsOn());
							OnUse.ExecuteIfBound();
						}, [this] { return Laser.IsValid() && Laser->IsOn(); })
					]
					+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(12, 0, 0, 0)
					[
						SNew(SBox).HeightOverride(34).VAlign(VAlign_Center) // two lines keep their place, so that nothing moves when there is something to say
						[
							SNew(STextBlock).Font(LaserFont(11)).ColorAndOpacity(FLinearColor(1, .8f, .4f)).AutoWrapText(true).Text_Lambda([this]
							{
								if (!Laser.IsValid()) return FText();
								if (Laser->IsAway()) return LOCTEXT("Away", "Hidden, under Show and hide");
								if (Laser->IsHeldBack()) return LOCTEXT("Held", "Dark while light data arrives, the safe light shows or other lights show alone");
								if (Laser->IsPlayed()) return LOCTEXT("Played", "The live show runs it, dark in calm parts. Pick a pattern to take over");
								return Laser->IsLed() ? LOCTEXT("Led", "The demo flight picks the pattern. Pick one to take over") : FText();
							})
						]
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 8)[Patterns]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)[Colours]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Beams", "Beams"), ELaserPart::Beams, [](double V) { return FText::AsNumber(FMath::RoundToInt(V)); })]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Spread", "Spread"), ELaserPart::Spread, Degrees)]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Tilt", "Up or down"), ELaserPart::Tilt, Degrees)]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Rotation", "Rotation"), ELaserPart::Rotation, [](double V) { return V == 0 ? LOCTEXT("Off", "Off") : FText::FromString(FString::Printf(TEXT("%+.0f\u00b0/s"), V)); })]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Speed", "Speed"), ELaserPart::Speed, [](double V) { return FText::Format(LOCTEXT("Times", "{0}\u00d7"), FText::FromString(FString::Printf(TEXT("%.1f"), V))); })]
				+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Bright", "Brightness"), ELaserPart::Bright, [](double V) { return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(FMath::RoundToInt(V * 100))); })]
			]
		]
	];
}

TSharedRef<SWidget> SLaserPanel::Slider(const FText& Name, ELaserPart Part, TFunction<FText(double)> Say)
{
	return SNew(SHorizontalBox).IsEnabled_Lambda([this, Part] { return Part != ELaserPart::Beams || (Laser.IsValid() && Laser->HasBeams()); })
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox).WidthOverride(90)[SNew(STextBlock).Font(LaserFont(12)).Text(Name)]]
		+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center).Padding(0, 8)
		[
			SNew(SSlider).IsFocusable(false)
			.Value_Lambda([this, Part]
			{
				if (!Laser.IsValid()) return 0.f;
				const AStageLaser::FRange& Limits = Laser->Range(Part);
				return float((Laser->Get(Part) - Limits.Least) / (Limits.Most - Limits.Least));
			})
			.OnValueChanged_Lambda([this, Part](float Value)
			{
				if (Laser.IsValid())
				{
					const double Wanted = FMath::Lerp(Laser->Range(Part).Least, Laser->Range(Part).Most, double(Value));
					Laser->Set(Part, Part == ELaserPart::Rotation && FMath::Abs(Wanted) < 8 ? 0 : Wanted); // off is easy to hit
				}
				OnUse.ExecuteIfBound();
			})
		]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
		[
			SNew(SBox).WidthOverride(62).HAlign(HAlign_Right)[SNew(STextBlock).Font(LaserFont(12)).Text_Lambda([this, Part, Say = MoveTemp(Say)] { return Laser.IsValid() ? Say(Laser->Get(Part)) : FText(); })]
		];
}

#undef LOCTEXT_NAMESPACE
