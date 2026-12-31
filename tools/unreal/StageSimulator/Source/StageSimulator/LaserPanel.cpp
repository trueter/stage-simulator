#include "LaserPanel.h"

#include "StageStyle.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SBoxPanel.h"

#define LOCTEXT_NAMESPACE "LaserPanel"

void SLaserPanel::Construct(const FArguments& Args, AStageLaser* InLaser)
{
	Laser = InLaser;
	Ui = Args._Ui;
	if (!InLaser) return;
	TArray<FText> Colours;
	for (int32 I = 0; I < InLaser->Colours().Num(); I++) Colours.Add(InLaser->Colours()[I].Name);
	const auto Degrees = [](double V) { return FText::Format(LOCTEXT("Degrees", "{0}\u00b0"), FText::AsNumber(FMath::RoundToInt(V))); };
	const TSharedRef<SWidget> Rest = SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Beams", "Beams"), ELaserPart::Beams, [](double V) { return FText::AsNumber(FMath::RoundToInt(V)); })]
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Spread", "Spread"), ELaserPart::Spread, Degrees)]
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Tilt", "Up or down"), ELaserPart::Tilt, Degrees)]
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Rotation", "Rotation"), ELaserPart::Rotation, [](double V) { return V == 0 ? LOCTEXT("Off", "Off") : FText::FromString(FString::Printf(TEXT("%+.0f\u00b0/s"), V)); })]
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Speed", "Speed"), ELaserPart::Speed, [](double V) { return FText::Format(LOCTEXT("Times", "{0}\u00d7"), FText::FromString(FString::Printf(TEXT("%.1f"), V))); })]
		+ SVerticalBox::Slot().AutoHeight()[Slider(LOCTEXT("Bright", "Brightness"), ELaserPart::Bright, [](double V) { return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(FMath::RoundToInt(V * 100))); })];
	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[Ui.Switch(LOCTEXT("On", "Laser"), [this] { return Laser.IsValid() && Laser->IsOn(); }, [this](bool bIt) { if (Laser.IsValid()) Laser->TurnOn(bIt); }, TEXT("laser"))]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Words(TAttribute<FText>::CreateLambda([this] { return Laser.IsValid() ? Laser->Dark() : FText(); }), FSlateColor(StageStyle::Wait))]
		+ SVerticalBox::Slot().AutoHeight()
		[
			FStageUi::When([this] { return Laser.IsValid() && Laser->CanFollow(); },
				Ui.Switch(LOCTEXT("Follows", "Follows the show"), [this] { return Laser.IsValid() && Laser->Follows(); }, [this](bool bIt) { if (Laser.IsValid()) Laser->Follow(bIt); }))
		]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Drop(LOCTEXT("Pattern", "Pattern"), InLaser->Patterns(), [this] { return IsFree() ? Laser->Pattern() : INDEX_NONE; }, [this](int32 I) { if (Laser.IsValid()) Laser->SetPattern(I); }, LOCTEXT("TheShows", "The show's"))]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Drop(LOCTEXT("Colour", "Colour"), Colours, [this] { return IsFree() ? Laser->Colour() : INDEX_NONE; }, [this](int32 I) { if (Laser.IsValid()) Laser->SetColour(I); }, LOCTEXT("TheShows", "The show's"))]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Fold(LOCTEXT("Rest", "Beams and movement"), nullptr, Rest)]
	];
}

TSharedRef<SWidget> SLaserPanel::Slider(const FText& Name, ELaserPart Part, TFunction<FText(double)> Say)
{
	return SNew(SBox).IsEnabled_Lambda([this, Part] { return Part != ELaserPart::Beams || (Laser.IsValid() && Laser->HasBeams()); })
	[
		Ui.Slide(Name, [this, Part]
		{
			if (!Laser.IsValid()) return 0.f;
			const AStageLaser::FRange& Limits = Laser->Range(Part);
			return float((Laser->Get(Part) - Limits.Least) / (Limits.Most - Limits.Least));
		}, [this, Part](float Value)
		{
			if (!Laser.IsValid()) return;
			const double Wanted = FMath::Lerp(Laser->Range(Part).Least, Laser->Range(Part).Most, double(Value));
			Laser->Set(Part, Part == ELaserPart::Rotation && FMath::Abs(Wanted) < 8 ? 0 : Wanted); // off is easy to hit
		}, [this, Part, Say = MoveTemp(Say)] { return Laser.IsValid() ? Say(Laser->Get(Part)) : FText(); })
	];
}

#undef LOCTEXT_NAMESPACE
