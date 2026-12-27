// Asks at the start whether there is a newer release. It only says so: nothing is loaded or changed until somebody asks for it.
// An app that Velopack has packed can load it and replace itself (Updater). Any other opens the download in the browser.
#pragma once

#include "CoreMinimal.h"
#include "Interfaces/IHttpRequest.h"
#include "Updater.h"

class FStageUpdate : public TSharedFromThis<FStageUpdate>
{
public:
	~FStageUpdate();

	/** Once in every frame. It waits while light data arrives or somebody plays live, so that nothing disturbs a show. */
	void Tick(bool bShowRuns);
	/** Asks now, also if it has asked before. Without internet it stays silent, and only State() says why. */
	void Check();

	/** Whether to say it now: there is a newer one, nobody has put it off, and no show runs. */
	bool IsToSay() const { return !Newest.IsEmpty() && !bPutOff && !bQuiet; }
	/** Not again until the next start. */
	void PutOff() { bPutOff = true; }
	/** Such as 0.1.2, or empty if there is none newer than this app. */
	const FString& Newer() const { return Newest; }
	/** In a few words, for agents. */
	const FString& State() const { return Its; }

	/** The app can replace itself. */
	bool CanReplace() const { return Updater && Updater->IsThere(); }
	/** One step further: loads the new version, or, once that is done, closes the app and starts the new one. Gives back what is wrong. */
	FString Go();
	/** The words of the button for that, such as "Update (29 MB)", "41%" or "Restart now". */
	FText GoWords() const;

	/** The words behind the app's name, so that it can start again as it did this time. */
	static TArray<FString> Words();

	/** What is new in it. */
	static FString Page();
	/** The file for this system. */
	static FString File();
	/** Opens one of the two in the browser. */
	static void Open(const FString& Address);

private:
	void Answered(FHttpRequestPtr Request, FHttpResponsePtr Response, bool bWorked);
	void Found(const FString& Tag);
	void Follow();

	FHttpRequestPtr Asking;
	TUniquePtr<Stage::Updater> Updater;
	Stage::Updater::Status Last;
	FString Newest, Its = TEXT("not asked yet");
	double Began = 0;
	bool bAsked = false, bPutOff = false, bQuiet = false;
};
