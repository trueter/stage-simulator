// Hands error reports to Sentry's plugin. A module of its own, because the plugin is not always there, and the app has to build without it.
// Decides nothing: StageReports.h in StageSimulator knows whether anything may be sent, and nothing here runs before that.
#pragma once

#include "CoreMinimal.h"

namespace Stage::Sender
{
	/** From now on crashes are caught. Sends also a crash of the last time that could not be sent then. False if it did not work. */
	STAGEREPORTS_API bool Start(const FString& Address, const FString& Release, const FString& Environment);
	/** Nothing is caught or sent any more. */
	STAGEREPORTS_API void Stop();
	STAGEREPORTS_API bool IsOn();
	/** How things are now. It goes with every report from here on. */
	STAGEREPORTS_API void Tag(const FString& Name, const FString& Value);
	STAGEREPORTS_API void Computer(const TMap<FString, FString>& About);
	/** Something that happened, to see later what came before an error. */
	STAGEREPORTS_API void Step(const FString& What);
	/** An error that the app has noticed itself and goes on after. */
	STAGEREPORTS_API void Report(const FString& What);
}
