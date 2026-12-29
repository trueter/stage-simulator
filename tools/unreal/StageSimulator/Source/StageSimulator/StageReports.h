// Sends errors and crashes to Sentry, but only after somebody has said yes in the app. docs/error-reports.md says for people what goes with them. Off until then: Sentry's code is not even started. A switch in the help changes it at any time.
// Only a release reports, not a build in between. -StageReports=<address> sends to that address instead, to try it with any build, and with it -StageCrash=20 crashes the app after 20 seconds.
#pragma once

#include "CoreMinimal.h"
#include "Usage.h"

class FStageReports
{
public:
	struct FNow
	{
		Stage::Using Using;
		FString Data;         // none, sACN or Art-Net, never who sends it
		FString Window;       // how big the picture is
		bool bAgents = false; // agents may control the app
		bool bRuns = true;    // the picture moves and is in sight, so its speed says something
	};

	FStageReports();
	/** Once in every frame. */
	void Tick(TFunctionRef<FNow()> Look);

	/** Whether this app can report at all. Without it there is neither a question nor a switch. */
	bool IsThere() const { return !Address.IsEmpty(); }
	/** Nobody has answered yet, and the app has been open for long enough to ask. The window decides whether there is room for it. */
	bool IsToAsk() const;
	/** Somebody has said yes. */
	bool IsOn() const;
	/** The answer of a person. It stays when the app opens again. */
	void Say(bool bYes);
	/** An agent presses keys or the mouse just now, and may not say yes for a person. */
	void AgentsHand(bool bIts) { bAgentsHand = bIts; }
	/** An error that the app has noticed. Each one once since the start. */
	void Report(const FString& What);
	/** In a few words, for agents. */
	FString State() const;
	/** The errors that were reported since the start. A crash is not among them. */
	const TArray<FString>& Sent() const { return Its; }

private:
	void Start();
	/** Tells Sentry a value if it is new. */
	void Tag(const TCHAR* Name, const FString& Value, bool bStep = false);

	FString Address;
	TArray<FString> Its;
	TMap<FString, FString> Told;
	double Began = 0, Looked = 0; // seconds
	uint64 FramesUntil = 0;
	bool bTest = false, bAgents = false, bAgentsHand = false, bRuns = false, bFailed = false;
};
