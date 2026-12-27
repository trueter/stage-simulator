// The panel for whoever patches the lights, as Fixtures on the page: finds a light by name, universe or channel, shows it alone, runs a pixel along it, and says whether its light data arrives. Fixtures.h does the work.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class AStageShow;
struct FStageData;
namespace Stage { struct Fixture; }

class SFixturesPanel : public SCompoundWidget
{
public:
	/** Makes a button that looks like all the others. Lit: whether it is on. */
	using FMakeButton = TFunction<TSharedRef<SWidget>(const TAttribute<FText>& Words, TFunction<void()> Press, TFunction<bool()> Lit)>;
	DECLARE_DELEGATE_OneParam(FChooses, int32);

	SLATE_BEGIN_ARGS(SFixturesPanel) {}
		SLATE_ARGUMENT(FMakeButton, Button)
		/** Somebody presses a button. */
		SLATE_EVENT(FSimpleDelegate, OnUse)
		/** Somebody chooses a light, or none with -1. */
		SLATE_EVENT(FChooses, OnChoose)
		/** Somebody wants to look at the chosen light. */
		SLATE_EVENT(FSimpleDelegate, OnLook)
		/** The keys can go back to the stage. */
		SLATE_EVENT(FSimpleDelegate, OnTyped)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, const FStageData& InData, AStageShow* InShow);
	/** The search has the keys now. */
	bool IsTyping() const;
	/** Another light is chosen: the list goes there. */
	void Follow();

private:
	void Find(const FText& Typed);
	/** To the next light of those that were found, or the one before. */
	void Next(int32 By);
	const Stage::Fixture* Its() const;
	TSharedRef<SWidget> List();
	TSharedRef<SWidget> Chosen(const FMakeButton& Button);
	/** What a light is, as a name and what stands beside it. */
	TSharedRef<SWidget> Fact(const FText& Name, TFunction<FText()> What);

	const FStageData* Data = nullptr;
	TWeakObjectPtr<AStageShow> Show;
	FSimpleDelegate OnUse, OnLook, OnTyped;
	FChooses OnChoose;
	TSharedPtr<class SEditableTextBox> Search;
	TSharedPtr<class SScrollBox> Rows;
	TArray<TSharedPtr<SWidget>> Row; // one for each light
	TArray<bool> Fits;               // whether it is among those that were found
	int32 Found = 0;
	FSlateBrush Panel;
	FButtonStyle Look;
	FEditableTextBoxStyle Field;
};
