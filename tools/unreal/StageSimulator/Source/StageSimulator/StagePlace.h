// The other stages under Fun, such as the Playground, and which one the app shows now. Each has a level of its own and a folder of its own in Content/Data, see places.ts.
// Going to one is a change of the level: everything on the stage ends and begins again. What Why Not has alone, such as the laser, the tent and plan mode, stays there.
#pragma once

#include "CoreMinimal.h"

struct FStagePlace
{
	FString Id, Name, About;
	FString Level;       // such as /Game/Show_playground
	FString Folder;      // in Content/Data
	FString Picture;     // its name in its own letters, in Content/Data/Icons, or empty
	float Wide = 0;      // of the picture, which is 24 high
	bool bDrums = false; // the keys 1 to 6 play them

	/** All but the stage that the app belongs to. */
	static const TArray<FStagePlace>& All();
	/** The one that shows now. Nothing on the stage that the app belongs to. */
	static const FStagePlace* Here();
	static bool IsHome() { return !Here(); }
	/** Whether Fun shows them: once somebody has typed the secret keys or has been at one, until the app is closed. */
	static bool AreOpen();
	static void Open(bool bIt);
	/** The name of what shows now. */
	static FString NameNow();
	/** The one with this name or id, or nothing. */
	static const FStagePlace* Find(const FString& Name);
	/** A file about the stage that shows now, such as stage.json, with its whole path. */
	static FString File(const TCHAR* Name);
	/** The game says so when a level begins. */
	static void Enter(const UWorld* World);
	/** Goes there a moment later, so that whoever asked still gets an answer. To: nothing goes back home. */
	static void Go(const FStagePlace* To);
	/** Whether the app is about to go. */
	static bool IsLeaving();
	/** The name of where it goes then. */
	static FString NameNext();
	/** In every frame. */
	static void Tick(UWorld* World);
	/** -StagePlace=playground, for tests. Once only, at the start. Whether the app goes there. */
	static bool GoAtStart(UWorld* World);
	/** Whether this level is the first one since the app has started. */
	static bool IsFirstLevel();
};
