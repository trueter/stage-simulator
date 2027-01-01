#include "TimePanel.h"

#include "HAL/PlatformTime.h"
#include "StageAnimals.h"
#include "LightLook.h"
#include "StageCrowd.h"
#include "StagePlace.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageStyle.h"
#include "StageWorms.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SNullWidget.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "TimePanel"

static constexpr double Refuses = 1.8; // seconds until it is clean again
static constexpr double SliderBegins = 12; // the slider goes from noon to noon, so that the night is in one piece

const FStageTheme* STimePanel::Playing() const
{
	if (!Show.IsValid()) return nullptr;
	if (Worms.IsValid() && Worms->IsOn()) return &Show->Look().Dune();
	return Show->Look().Theme() != 0 ? Show->Look().Worn() : nullptr;
}

void STimePanel::Construct(const FArguments& Args, AStageSky* InSky, AStageCrowd* InCrowd, AStageAnimals* InAnimals, AStageShow* InShow, AStageWorms* InWorms)
{
	Sky = InSky;
	Crowd = InCrowd;
	Animals = InAnimals;
	Show = InShow;
	Worms = InWorms;
	Ui = Args._Ui;

	TArray<FStageUi::FChoice> Moments;
	if (InSky)
		for (const AStageSky::FMoment& Moment : InSky->Moments()) Moments.Add({Moment.Name, [this, Hour = Moment.Hour] { if (Sky.IsValid()) Sky->GlideTo(Hour); }, nullptr, nullptr, FText()});

	// Each is written in its own letters. One at a time, and pressed again it ends
	TArray<FStageUi::FChoice> Jokes;
	const auto Add = [&Jokes](const FStageTheme& Its, TFunction<void()> Press, TFunction<bool()> Lit) { Jokes.Add({Its.Name, MoveTemp(Press), MoveTemp(Lit), Its.Picture.IsEmpty() ? nullptr : *Its.Picture, Its.Name, 0, Its.Wide}); };
	if (InShow && InShow->Look().IsThere())
	{
		if (InWorms && InWorms->IsThere()) Add(InShow->Look().Dune(), [this] { if (Worms.IsValid()) Worms->IsOn() ? Worms->Stop() : Worms->Play(); }, [this] { return Worms.IsValid() && Worms->IsOn(); });
		for (int32 I = 1; I < InShow->Look().Themes().Num(); I++) Add(InShow->Look().Themes()[I], [this, I] { if (Show.IsValid()) Show->Look().Wear(Show->Look().Theme() == I ? 0 : I); }, [this, I] { return Show.IsValid() && Show->Look().Theme() == I; });
	}
	TArray<FStageUi::FChoice> Places;
	for (const FStagePlace& Place : FStagePlace::All())
	{
		const FStagePlace* To = &Place;
		Places.Add({FText::FromString(Place.Name), [To] { FStagePlace::Go(FStagePlace::Here() == To ? nullptr : To); }, [To] { return FStagePlace::Here() == To; }, Place.Picture.IsEmpty() ? nullptr : *Place.Picture, FText::FromString(Place.Name), 0, Place.Wide});
	}
	const TSharedRef<SVerticalBox> Fun = SNew(SVerticalBox);
	if (!Jokes.IsEmpty() || !FStagePlace::IsHome())
	{
		static constexpr int32 InARow = 3; // as on the page
		Fun->AddSlot().AutoHeight()[FStageUi::Heading(LOCTEXT("Fun", "Fun"))];
		for (int32 I = 0; I < Jokes.Num(); I += InARow) Fun->AddSlot().AutoHeight().Padding(0, I ? 4 : 0, 0, 0)[Ui.Group(TArray<FStageUi::FChoice>(&Jokes[I], FMath::Min(InARow, Jokes.Num() - I)))];
		if (!Places.IsEmpty())
		{
			SAssignNew(PlacesRow, SBox).Padding(FMargin(0, Jokes.IsEmpty() ? 0 : 4, 0, 0)).Visibility_Lambda([] { return FStagePlace::AreOpen() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })[Ui.Group(Places)];
			Fun->AddSlot().AutoHeight()[PlacesRow.ToSharedRef()];
		}
		Fun->AddSlot().AutoHeight().Padding(0, 6, 0, 0)[FStageUi::Words(TAttribute<FText>::CreateLambda([this]
		{
			if (const FStagePlace* Here = FStagePlace::Here()) return FText::Format(LOCTEXT("BackHome", "{0}. Press it again to come back."), FText::FromString(Here->About));
			const FStageTheme* Its = Playing();
			return Its ? FText::Format(LOCTEXT("Back", "{0} Press it again to come back."), Its->About) : LOCTEXT("Elsewhere", "For another place. The planned stage comes back when you press it again.");
		}))];
	}

	const TSharedRef<SHorizontalBox> Scale = SNew(SHorizontalBox);
	const TCHAR* Hours[] = {TEXT("12:00"), TEXT("18:00"), TEXT("0:00"), TEXT("6:00"), TEXT("12:00")};
	for (int32 I = 0; I < UE_ARRAY_COUNT(Hours); I++)
	{
		if (I) Scale->AddSlot().FillWidth(1)[SNew(SBox)];
		Scale->AddSlot().AutoWidth()[SNew(STextBlock).Font(StageStyle::Font(11)).ColorAndOpacity(StageStyle::Soft).Text(FText::FromString(Hours[I]))];
	}
	/** A slider from nothing to 100%. */
	const auto Share = [this](const FText& Name, TFunction<float()> Get, TFunction<void(float)> Set)
	{
		return Ui.Slide(Name, Get, MoveTemp(Set), [Get] { return FText::Format(LOCTEXT("Percent", "{0}%"), FText::AsNumber(FMath::RoundToInt(Get() * 100))); });
	};

	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Time", "Time of day"))]
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Bottom)[SNew(STextBlock).Font(StageStyle::Font(20, true)).ColorAndOpacity(StageStyle::Ink).Text_Lambda([this] { return Sky.IsValid() ? Sky->ClockText() : FText(); })]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Bottom).Padding(10, 0, 0, 3)[SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Soft).Text_Lambda([this] { return Sky.IsValid() ? Sky->PartOfDay() : FText(); })]
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0)
		[
			SNew(SSlider).Style(&StageStyle::Slider()).IsFocusable(false)
			.Value_Lambda([this] { const double Hour = Sky.IsValid() ? Sky->Hour() : 0; return float((Hour < SliderBegins ? Hour + 24 - SliderBegins : Hour - SliderBegins) / 24); })
			.OnValueChanged_Lambda([this](float Value)
			{
				if (Sky.IsValid()) Sky->SetHour(SliderBegins + FMath::Min(Value, .9999f) * 24); // the last noon is the first one again
				if (Ui.OnUse) Ui.OnUse();
			})
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)[Scale]
		+ SVerticalBox::Slot().AutoHeight()[Ui.Chips(Moments)]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Around", "Weather and life"))]
		+ SVerticalBox::Slot().AutoHeight()[Share(LOCTEXT("Clouds", "Clouds"), [this] { return Sky.IsValid() ? Sky->Clouds() : 0; }, [this](float V) { if (Sky.IsValid()) Sky->SetClouds(V); })]
		+ SVerticalBox::Slot().AutoHeight()[Share(LOCTEXT("Haze", "Haze"), [this] { return Sky.IsValid() ? Sky->Haze() : 0; }, [this](float V) { if (Sky.IsValid()) Sky->SetHaze(V); })]
		+ SVerticalBox::Slot().AutoHeight()[Share(LOCTEXT("People", "People"), [this] { return Crowd.IsValid() ? Crowd->Share() : 0; }, [this](float V) { if (Crowd.IsValid()) Crowd->SetShare(V); })]
		+ SVerticalBox::Slot().AutoHeight()[!InAnimals || !InAnimals->IsThere() ? SNullWidget::NullWidget : Share(LOCTEXT("Animals", "Animals"), [this] { return Animals.IsValid() ? Animals->Share() : 0; }, [this](float V) { if (Animals.IsValid()) Animals->SetShare(V); })]
		+ SVerticalBox::Slot().AutoHeight() // moop, from 0 to 10, but it goes back to 0 whatever anybody does. A word from AfrikaBurn, so only there
		[
			!FStagePlace::IsHome() ? SNullWidget::NullWidget : Ui.Slide(LOCTEXT("Moop", "Moop level"), [this] { return IsRefusing() ? Moop : 0.f; }, [this](float Value)
			{
				Moop = FMath::RoundToFloat(Value * 10) / 10;
				RefusedAt = Moop > 0 ? FPlatformTime::Seconds() : -100;
			}, [this] { return IsRefusing() ? FText() : LOCTEXT("Clean", "Clean"); })
		]
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Words(TAttribute<FText>::CreateLambda([this] { return IsRefusing() ? LOCTEXT("Refused", "Invalid value") : FText(); }), FSlateColor(StageStyle::Stop))]
		+ SVerticalBox::Slot().AutoHeight()[Fun]
	];
}

bool STimePanel::IsRefusing() const { return FPlatformTime::Seconds() < RefusedAt + Refuses; }

#undef LOCTEXT_NAMESPACE
