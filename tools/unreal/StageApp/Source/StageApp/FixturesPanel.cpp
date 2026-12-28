#include "FixturesPanel.h"

#include "InputCoreTypes.h"
#include "StageData.h"
#include "StageShow.h"
#include "StageStyle.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SNullWidget.h"
#include "Widgets/Text/STextBlock.h"

#define LOCTEXT_NAMESPACE "FixturesPanel"

using Stage::LightCheck;

static constexpr float FixturesHigh = 330;

static constexpr float FixtureNames = 90; // the column on the left. "Light data" is the longest
static FText FixtureText(const std::string& Words) { return FText::FromString(UTF8_TO_TCHAR(Words.c_str())); }

void SFixturesPanel::Construct(const FArguments& Args, const FStageData& InData, AStageShow* InShow)
{
	Data = &InData;
	Show = InShow;
	Ui = Args._Ui;
	OnChoose = Args._OnChoose;
	OnLook = Args._OnLook;
	OnTyped = Args._OnTyped;
	Field = StageStyle::Field();
	Look = StageStyle::Quiet();

	ChildSlot
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[FStageUi::Heading(LOCTEXT("Arrives", "Light data"))]
		+ SVerticalBox::Slot().AutoHeight()
		[
			FStageUi::Words(TAttribute<FText>::CreateLambda([this] { return Show.IsValid() ? Show->DataWords() : FText(); }),
				TAttribute<FSlateColor>::CreateLambda([this] { return FSlateColor(Show.IsValid() && Show->Incoming().IsSending() ? StageStyle::Good : StageStyle::Soft); }))
		]
		+ SVerticalBox::Slot().AutoHeight()[Args._Incoming.IsValid() ? Args._Incoming.ToSharedRef() : SNullWidget::NullWidget]
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1)[FStageUi::Heading(LOCTEXT("Title", "Find a light"))]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Bottom).Padding(0, 0, 0, 7)
			[
				SNew(STextBlock).Font(StageStyle::Font(11)).ColorAndOpacity(StageStyle::Soft)
				.Text_Lambda([this] { return Found ? FText::Format(LOCTEXT("Found", "{0} of {1}"), FText::AsNumber(Found), FText::AsNumber(Fits.Num())) : LOCTEXT("None", "None"); })
			]
		]
		+ SVerticalBox::Slot().AutoHeight()
		[
			SAssignNew(Search, SEditableTextBox).Style(&Field).Font(StageStyle::Font(13)).HintText(LOCTEXT("Hint", "Name, u12, ch 100 or 12.100"))
			.OnTextChanged_Lambda([this](const FText& Typed) { Find(Typed); if (Ui.OnUse) Ui.OnUse(); })
			.OnKeyDownHandler_Lambda([this](const FGeometry&, const FKeyEvent& Event) // Escape does not always come through to the stage by itself
			{
				if (Event.GetKey() != EKeys::Escape) return FReply::Unhandled();
				OnTyped.ExecuteIfBound();
				return FReply::Handled();
			})
			.OnTextCommitted_Lambda([this](const FText&, ETextCommit::Type How) { if (How == ETextCommit::OnEnter) OnTyped.ExecuteIfBound(); })
		]
		+ SVerticalBox::Slot().AutoHeight()[Chosen()]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 10, 0, 0)[List()]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 10, 0, 0)
		[
			SNew(STextBlock).Font(StageStyle::Font(11)).ColorAndOpacity(StageStyle::Soft).AutoWrapText(true)
			.Text(LOCTEXT("Harmless", "What you check here changes only this picture. Nothing is sent to a light. The addresses are suggestions until the controllers are chosen."))
		]
	];
	Find(FText());
}

const Stage::Fixture* SFixturesPanel::Its() const { return Show.IsValid() ? Show->Check().Its() : nullptr; }

bool SFixturesPanel::IsTyping() const { return Search && Search->HasKeyboardFocus(); }

// ---- The list ----
TSharedRef<SWidget> SFixturesPanel::List()
{
	const TSharedRef<SVerticalBox> Out = SNew(SVerticalBox);
	SAssignNew(Rows, SScrollBox).ConsumeMouseWheel(EConsumeMouseWheel::Always).OnUserScrolled_Lambda([Use = Ui.OnUse](float) { if (Use) Use(); }); // or the stage would come closer at the end of the list
	const int32 Count = int32(Data->Fixtures.size());
	Fits.Init(true, Count);
	TArray<std::string> Groups;
	for (const Stage::Fixture& F : Data->Fixtures) Groups.AddUnique(F.Group);
	Row.SetNum(Count);
	for (const std::string& Group : Groups)
	{
		TArray<int32> Members;
		for (int32 I = 0; I < Count; I++)
			if (Data->Fixtures[size_t(I)].Group == Group) Members.Add(I);
		Rows->AddSlot().Padding(8, 8, 0, 3)
		[
			SNew(STextBlock).Font(StageStyle::Font(12, true)).Text(FixtureText(Group))
			.Visibility_Lambda([this, Members] { return Members.ContainsByPredicate([this](int32 I) { return Fits[I]; }) ? EVisibility::HitTestInvisible : EVisibility::Collapsed; })
		];
		for (const int32 I : Members)
		{
			const Stage::Fixture& F = Data->Fixtures[size_t(I)];
			const auto Colour = [this, I](const FLinearColor& Usual) { return TAttribute<FSlateColor>::CreateLambda([this, I, Usual] { return FSlateColor(Show.IsValid() && Show->Check().Light() == I ? StageStyle::On : Usual); }); };
			Rows->AddSlot()
			[
				SAssignNew(Row[I], SButton).ButtonStyle(&Look).ContentPadding(FMargin(8, 4)).IsFocusable(false).Cursor(EMouseCursor::Hand)
				.Visibility_Lambda([this, I] { return Fits[I] ? EVisibility::Visible : EVisibility::Collapsed; })
				.OnClicked_Lambda([this, I]
				{
					OnChoose.ExecuteIfBound(Show.IsValid() && Show->Check().Light() == I ? -1 : I);
					OnTyped.ExecuteIfBound();
					return FReply::Handled();
				})
				[
					SNew(SHorizontalBox)
					+ SHorizontalBox::Slot().FillWidth(1)[SNew(STextBlock).Font(StageStyle::Font(12)).Text(FixtureText(F.Name)).ColorAndOpacity(Colour(StageStyle::Ink)).OverflowPolicy(ETextOverflowPolicy::Ellipsis)]
					+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(8, 0, 4, 0)[SNew(STextBlock).Font(StageStyle::Font(12, true)).Text(FixtureText(F.Channels)).ColorAndOpacity(Colour(StageStyle::Ink))]
				]
			];
		}
	}
	Out->AddSlot().AutoHeight()
	[
		SNew(STextBlock).Font(StageStyle::Font(12)).AutoWrapText(true).Visibility_Lambda([this] { return Found ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
		.Text(LOCTEXT("Nothing", "No light has this name, universe or channel. Try \u201cu12\u201d for a universe, \u201cch 100\u201d for a channel, or \u201c12.100\u201d for both."))
	];
	Out->AddSlot().AutoHeight()[SNew(SBox).MaxDesiredHeight(FixturesHigh)[Rows.ToSharedRef()]];
	return Out;
}

void SFixturesPanel::Find(const FText& Typed)
{
	const Stage::SearchWords Words(TCHAR_TO_UTF8(*Typed.ToString()));
	Found = 0;
	for (int32 I = 0; I < Fits.Num(); I++)
	{
		Fits[I] = Words.Fit(Data->Fixtures[size_t(I)]);
		Found += Fits[I];
	}
}

void SFixturesPanel::Next(int32 By)
{
	if (!Found || !Show.IsValid()) return;
	TArray<int32> Among; // as they stand in the list, group by group
	TArray<std::string> Groups;
	for (const Stage::Fixture& F : Data->Fixtures) Groups.AddUnique(F.Group);
	for (const std::string& Group : Groups)
		for (int32 I = 0; I < Fits.Num(); I++)
			if (Fits[I] && Data->Fixtures[size_t(I)].Group == Group) Among.Add(I);
	const int32 Here = Among.Find(Show->Check().Light());
	OnChoose.ExecuteIfBound(Among[Here == INDEX_NONE ? 0 : (Here + By + Among.Num()) % Among.Num()]);
}

void SFixturesPanel::Follow()
{
	const int32 Light = Show.IsValid() ? Show->Check().Light() : -1;
	if (Row.IsValidIndex(Light) && Fits[Light]) Rows->ScrollDescendantIntoView(Row[Light], true);
}

// ---- The chosen light ----
TSharedRef<SWidget> SFixturesPanel::Fact(const FText& Name, TFunction<FText()> What)
{
	return SNew(SHorizontalBox).Visibility_Lambda([What] { return What().IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
		+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(FixtureNames)[SNew(STextBlock).Font(StageStyle::Font(12)).ColorAndOpacity(StageStyle::Soft).Text(Name)]]
		+ SHorizontalBox::Slot().FillWidth(1)[SNew(STextBlock).Font(StageStyle::Font(12)).AutoWrapText(true).Text_Lambda([What] { return What(); })];
}

TSharedRef<SWidget> SFixturesPanel::Chosen()
{
	const auto Of = [this](std::string Stage::Fixture::* Part) { return TFunction<FText()>([this, Part] { const Stage::Fixture* F = Its(); return F ? FixtureText(F->*Part) : FText(); }); };
	/** Shows only the light or its group, or everything again. */
	const auto Alone = [this](LightCheck::Alone What)
	{
		return [this, What]
		{
			if (Show.IsValid()) Show->Check().ShowAlone(Show->Check().ShownAlone() == What ? LightCheck::Alone::Nothing : What);
		};
	};
	const auto IsAlone = [this](LightCheck::Alone What) { return [this, What] { return Show.IsValid() && Show->Check().ShownAlone() == What; }; };

	const TSharedRef<SWrapBox> Checks = SNew(SWrapBox).UseAllottedSize(true).InnerSlotPadding(FVector2D(6, 6));
	Checks->AddSlot()[Ui.Act(LOCTEXT("Only", "Only this light"), Alone(LightCheck::Alone::Light), nullptr, IsAlone(LightCheck::Alone::Light))];
	Checks->AddSlot()[Ui.Act(TAttribute<FText>::CreateLambda([Group = Of(&Stage::Fixture::Group)] { return FText::Format(LOCTEXT("OnlyGroup", "Only {0}"), Group()); }), Alone(LightCheck::Alone::Group), nullptr, IsAlone(LightCheck::Alone::Group))];
	Checks->AddSlot()
	[
		FStageUi::When([this] { return Its() && Its()->CanChase(); }, Ui.Act(LOCTEXT("Chase", "Pixel chase"), [this] { if (Show.IsValid()) Show->Check().Chase(!Show->Check().IsChasing()); }, TEXT("chase"), [this] { return Show.IsValid() && Show->Check().IsChasing(); }))
	];
	Checks->AddSlot()[Ui.Act(LOCTEXT("Look", "Look at it"), [this] { OnLook.ExecuteIfBound(); }, TEXT("spot"))];

	return SNew(SVerticalBox).Visibility_Lambda([this] { return Its() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 12, 0, 6)
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1).VAlign(VAlign_Center)[SNew(STextBlock).Font(StageStyle::Font(13, true)).ColorAndOpacity(StageStyle::On).AutoWrapText(true).Text_Lambda(Of(&Stage::Fixture::Name))]
			+ SHorizontalBox::Slot().AutoWidth().Padding(6, 0, 0, 0)[Ui.Act(FText::FromString(TEXT("\u2039")), [this] { Next(-1); })]
			+ SHorizontalBox::Slot().AutoWidth().Padding(6, 0, 0, 0)[Ui.Act(FText::FromString(TEXT("\u203a")), [this] { Next(1); })]
			+ SHorizontalBox::Slot().AutoWidth().Padding(6, 0, 0, 0)[Ui.Act(LOCTEXT("Clear", "Clear"), [this] { OnChoose.ExecuteIfBound(-1); })]
		]
		+ SVerticalBox::Slot().AutoHeight()[Fact(LOCTEXT("Is", "Is"), Of(&Stage::Fixture::About))]
		+ SVerticalBox::Slot().AutoHeight()[Fact(LOCTEXT("Address", "Address"), Of(&Stage::Fixture::Address))]
		+ SVerticalBox::Slot().AutoHeight()[Fact(LOCTEXT("Channels", "Channels"), Of(&Stage::Fixture::Uses))]
		+ SVerticalBox::Slot().AutoHeight()[Fact(LOCTEXT("Group", "Group"), Of(&Stage::Fixture::Group))]
		+ SVerticalBox::Slot().AutoHeight()[Fact(LOCTEXT("Strip", "Strip"), Of(&Stage::Fixture::Strip))]
		+ SVerticalBox::Slot().AutoHeight()[Fact(LOCTEXT("Data", "Light data"), [this] { return Show.IsValid() ? Show->DataSays() : FText(); })]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 10, 0, 0)[Checks]
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SVerticalBox).Visibility_Lambda([this] { return Show.IsValid() && Show->Check().IsChasing() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
			+ SVerticalBox::Slot().AutoHeight()
			[
				Ui.Slide(LOCTEXT("Pixels", "Pixels"), [this] { return Show.IsValid() ? float((Show->Check().Pace() - LightCheck::Slowest) / (LightCheck::Fastest - LightCheck::Slowest)) : 0.f; },
					[this](float Share) { if (Show.IsValid()) Show->Check().SetPace(FMath::RoundToDouble(FMath::Lerp(LightCheck::Slowest, LightCheck::Fastest, double(Share)))); },
					[this] { return FText::Format(LOCTEXT("Pace", "{0} a s"), FText::AsNumber(FMath::RoundToInt(Show.IsValid() ? Show->Check().Pace() : 0))); })
			]
			+ SVerticalBox::Slot().AutoHeight()[SNew(STextBlock).Font(StageStyle::Font(12)).AutoWrapText(true).Text_Lambda([this] { return Show.IsValid() ? Show->ChaseSays() : FText(); })]
		];
}

#undef LOCTEXT_NAMESPACE
