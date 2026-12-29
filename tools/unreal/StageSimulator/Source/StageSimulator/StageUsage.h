// Sends usage numbers to PostHog, but only after somebody has said yes in the app. docs/usage.md says for people what they are. Off until then, and a switch in the help changes it at any time.
// Only a release counts, not a build in between. -StageUsage=http://127.0.0.1:8099 sends to that address instead, to try it with any build.
#pragma once

#include "CoreMinimal.h"
#include "Usage.h"

class FJsonObject;

class FStageUsage
{
public:
	struct FNow
	{
		Stage::Using Using;
		double ThereAfter = -1; // seconds from the start until the stage was there, less than 0 while it is not
		bool bAgents = false;   // agents may control the app, so what happens may not be a person's doing
		bool bRuns = true;      // the picture moves and is in sight, so its speed says something
	};

	FStageUsage();
	/** Once in every frame. */
	void Tick(TFunctionRef<FNow()> Look);

	/** Whether this app can count at all. Without it there is neither a question nor a switch. */
	bool IsThere() const { return !Address.IsEmpty(); }
	/** Nobody has answered yet, and the app has been open for long enough to ask. The window decides whether there is room for it. */
	bool IsToAsk() const;
	/** Somebody has said yes. */
	bool IsOn() const;
	/** The answer of a person. It stays when the app opens again. */
	void Say(bool bYes);
	/** An agent presses keys or the mouse just now, and may not say yes for a person. */
	void AgentsHand(bool bIts) { bAgentsHand = bIts; }
	/** In a few words, for agents. */
	FString State() const;
	/** The events that were sent since the start. */
	const TArray<FString>& Sent() const { return Its; }

private:
	/** What the computer is, for the events that say how fast something was. */
	static void AddComputer(FJsonObject& About);
	void Send(const char* Event, const TSharedRef<FJsonObject>& About);

	FString Address, Token;
	TArray<FString> Its;
	TUniquePtr<Stage::UsageWatch> Watch;
	double Began = 0, Looked = 0, Since = 0, LastFrame = 0; // seconds
	int32 Frames = 0, SlowFrames = 0;
	bool bTest = false, bAgents = false, bAgentsHand = false, bMeasured = false;
};
