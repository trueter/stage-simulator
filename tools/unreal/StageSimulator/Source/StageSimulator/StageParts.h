// The parts of the stage that can be hidden, as under Setup > Show and hide on the page: trees, tent, people and so on. By hand, which stays when the app opens again, or by a view that they would be in the way of.
#pragma once

#include "CoreMinimal.h"

class AActor;
class UWorld;

struct FStagePart
{
	FString Name, Group;
	TArray<FString> Meshes; // the meshes in the level that belong to it. Empty: something that the app itself draws
};

class FStageParts
{
public:
	/** Has to be called when the level is there. Hides again what a hand had hidden before the app was closed. */
	void Begin(UWorld* World, const TArray<FStagePart>& InParts);
	int32 Num() const { return All.Num(); }
	const FString& Name(int32 Number) const { return All[Number].Name; }
	const FString& Group(int32 Number) const { return All[Number].Group; }
	/** By its name, or -1. */
	int32 Find(const FString& Wanted) const;
	bool IsHidden(int32 Number) const { return All.IsValidIndex(Number) && All[Number].bHidden; }
	bool IsHidden(const TCHAR* Wanted) const { return IsHidden(Find(Wanted)); }
	/** Not only because the view would have it in the way. */
	bool IsHiddenByHand(int32 Number) const { return IsHidden(Number) && !All[Number].bByView; }
	bool HidesAny() const { return All.ContainsByPredicate([](const FPart& One) { return One.bHidden; }); }
	/** By hand. */
	void Hide(int32 Number, bool bIt);
	/** What the view before has hidden shows again, and these go. */
	void HideForView(const TArray<FString>& Names);
	/** The theme takes these off the stage, and the others are back. What a hand or a view hides is kept beside that. */
	void DoWithout(const TArray<FString>& Names);
	/** Whether the theme does without it. */
	bool IsGone(int32 Number) const { return All.IsValidIndex(Number) && All[Number].bGone; }
	bool IsGone(const TCHAR* Wanted) const { return IsGone(Find(Wanted)); }

private:
	void Set(int32 Number, bool bIt);
	struct FPart;
	static void Draw(const FPart& One);
	struct FPart
	{
		FString Name, Group;
		bool bHidden = false, bByView = false, bGone = false;
		TArray<TWeakObjectPtr<AActor>> Its;
	};
	TArray<FPart> All;
};
