// Asks GitHub at the start whether there is a newer release. It only says so: nothing is downloaded or changed by itself.
#pragma once

#include "CoreMinimal.h"
#include "Interfaces/IHttpRequest.h"

class FStageUpdate : public TSharedFromThis<FStageUpdate>
{
public:
	~FStageUpdate();

	/** Once in every frame. It waits while light data arrives, so that nothing disturbs a show. */
	void Tick(bool bShowRuns);
	/** Asks now, also if it has asked before. Without internet it stays silent, and only State() says why. */
	void Check();

	/** Whether to say it now: there is a newer one, nobody has put it off, and no light data arrives. */
	bool IsToSay() const { return !Newest.IsEmpty() && !bPutOff && !bQuiet; }
	/** Not again until the next start. */
	void PutOff() { bPutOff = true; }
	/** Such as 0.1.2, or empty if there is none newer than this app. */
	const FString& Newer() const { return Newest; }
	/** In a few words, for agents. */
	const FString& State() const { return Its; }

	/** What is new in it. */
	static FString Page();
	/** The file for this system. */
	static FString File();
	/** Opens one of the two in the browser. */
	static void Open(const FString& Address);

private:
	void Answered(FHttpRequestPtr Request, FHttpResponsePtr Response, bool bWorked);
	void Found(const FString& Tag);

	FHttpRequestPtr Asking;
	FString Newest, Its = TEXT("not asked yet");
	double Began = 0;
	bool bAsked = false, bPutOff = false, bQuiet = false;
};
