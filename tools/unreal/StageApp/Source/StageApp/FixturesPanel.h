// For whoever patches the lights: what DMX shows, as on the page. Says which light data arrives, finds a light by name, universe or channel, shows it alone, runs a pixel along it, and says whether its light data arrives. Fixtures.h does the work.
#pragma once

#include "CoreMinimal.h"
#include "StageUi.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class AStageShow;
struct FStageData;
namespace Stage { struct Fixture; }

class SFixturesPanel : public SCompoundWidget
{
public:
	DECLARE_DELEGATE_OneParam(FChooses, int32);

	SLATE_BEGIN_ARGS(SFixturesPanel) {}
		SLATE_ARGUMENT(FStageUi, Ui)
		/** Somebody chooses a light, or none with -1. */
		SLATE_EVENT(FChooses, OnChoose)
		/** Somebody wants to look at the chosen light. */
		SLATE_EVENT(FSimpleDelegate, OnLook)
		/** The keys can go back to the stage. */
		SLATE_EVENT(FSimpleDelegate, OnTyped)
		/** The switch for the view of InputView.h, which stands at the other side of the window. */
		SLATE_ARGUMENT(TSharedPtr<SWidget>, Incoming)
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
	TSharedRef<SWidget> Chosen();
	/** What a light is, as a name and what stands beside it. */
	TSharedRef<SWidget> Fact(const FText& Name, TFunction<FText()> What);

	const FStageData* Data = nullptr;
	TWeakObjectPtr<AStageShow> Show;
	FStageUi Ui;
	FSimpleDelegate OnLook, OnTyped;
	FChooses OnChoose;
	TSharedPtr<class SEditableTextBox> Search;
	TSharedPtr<class SScrollBox> Rows;
	TArray<TSharedPtr<SWidget>> Row; // one for each light
	TArray<bool> Fits;               // whether it is among those that were found
	int32 Found = 0;
	FButtonStyle Look;
	FEditableTextBoxStyle Field;
};
