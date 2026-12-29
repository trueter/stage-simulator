// The parts that every panel is made of, as on the page: one of a few choices, a dropdown, a switch, a button, a slider, a heading. What is chosen or on is orange, and nothing moves when it changes.
#pragma once

#include "CoreMinimal.h"
#include "Input/Reply.h"
#include "Layout/Visibility.h"
#include "Modes.h"
#include "Widgets/SWidget.h"

/** Copied into each panel. */
struct FStageUi
{
	/** The panel at the right, in units of the window: how wide it is, the room inside it, and how far it is from the edges. Planning puts the modes at the same place. */
	static constexpr float Wide = 400, Around = 12, FromEdge = 20;

	/** After every press: a hand is here. */
	TFunction<void()> OnUse;
	/** The keys go back there. */
	TWeakPtr<SWidget> Home;

	struct FChoice
	{
		TAttribute<FText> Name;
		TFunction<void()> Press;
		TFunction<bool()> Lit;
		const TCHAR* Icon = nullptr; // a name from packages/viewer/src/icons.ts
		TAttribute<FText> Tip;
		int32 Digit = 0; // with Command, or Control on Windows, it does the same, and the tooltip says so
		float Wide = 0;  // more than 0: Icon is the name itself as a picture, 24 high and so wide, and stands in its place
	};
	enum class EFace : uint8
	{
		Filled, // orange while it is the one
		Framed, // an orange edge, as the tabs
		White,  // the modes, the first level of all
		Paper   // the same on the white page of Planning and Wiring
	};

	FReply Done() const;
	/** Closes the dropdown that is open. False if there was none. */
	static bool CloseList();
	/** One of a few, in one row. */
	TSharedRef<SWidget> Group(const TArray<FChoice>& All, EFace Face = EFace::Filled, bool bStacked = false) const;
	/** The modes, for Group. */
	static TArray<FChoice> Modes(TFunction<void(Stage::Mode)> Go, TFunction<Stage::Mode()> Now);
	/** One of many short ones, which takes as many rows as it needs. */
	TSharedRef<SWidget> Chips(const TArray<FChoice>& All) const;
	/** One of many, or one that is rarely changed. Never for what is pressed during a show. */
	TSharedRef<SWidget> Drop(const FText& Name, const TArray<FText>& Names, TFunction<int32()> Now, TFunction<void(int32)> Choose) const;
	/** The same with names that change. */
	TSharedRef<SWidget> Drop(const FText& Name, TFunction<TArray<FText>()> Names, TFunction<int32()> Now, TFunction<void(int32)> Choose) const;
	/** On or off. */
	TSharedRef<SWidget> Switch(const FText& Name, TFunction<bool()> Is, TFunction<void(bool)> Turn, const TCHAR* Icon = nullptr, const FText& Key = FText()) const;
	/** Does something. Lit: it is on just now. */
	TSharedRef<SWidget> Act(const TAttribute<FText>& Name, TFunction<void()> Press, const TCHAR* Icon = nullptr, TFunction<bool()> Lit = nullptr, const FText& Tip = FText()) const;
	/** The same without words. */
	TSharedRef<SWidget> Sign(const TCHAR* Icon, const FText& Tip, TFunction<void()> Press, TFunction<bool()> Lit = nullptr) const;
	/** Some of them side by side, equally wide. */
	TSharedRef<SWidget> Row(const TArray<TSharedRef<SWidget>>& All) const;
	/** Get and Set go from 0 to 1. */
	TSharedRef<SWidget> Slide(const FText& Name, TFunction<float()> Get, TFunction<void(float)> Set, TFunction<FText()> Says) const;
	/** Opens and closes with a press on its name. Now: what is chosen in it, for when it is closed. */
	TSharedRef<SWidget> Fold(const FText& Name, TFunction<FText()> Now, const TSharedRef<SWidget>& Inside) const;

	static TSharedRef<SWidget> Heading(const FText& Name);
	/** What explains. */
	static TSharedRef<SWidget> Words(const TAttribute<FText>& Text, const TAttribute<FSlateColor>& Colour);
	static TSharedRef<SWidget> Words(const TAttribute<FText>& Text);
	/** In the colour of the words beside it, unless it has its own. */
	static TSharedRef<SWidget> Icon(const TCHAR* Name, float Size = 16);
	static TSharedRef<SWidget> Icon(const TCHAR* Name, float Size, const TAttribute<FSlateColor>& Colour);
	static TSharedRef<SWidget> Icon(const TCHAR* Name, const FVector2D& Size, const TAttribute<FSlateColor>& Colour);
	/** Shows something only while it is needed. */
	static TSharedRef<SWidget> When(TFunction<bool()> Is, const TSharedRef<SWidget>& Its);
	/** What a button says while the pointer rests on it, in our colours. */
	static TSharedPtr<class IToolTip> Hint(const TAttribute<FText>& Text);
	/** A key as people say it: Command on a Mac, Control elsewhere. */
	static FText WithCommand(int32 Digit);

private:
	TSharedRef<SWidget> Choice(const FChoice& One, EFace Face, bool bStacked, float Sides = 4) const; // Sides: room beside the words
};
