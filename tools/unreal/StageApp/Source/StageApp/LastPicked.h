// What somebody picked last, kept until the app opens again, as the page keeps it in the browser: the view, the light demo and the most flashes in a second.
#pragma once

#include "CoreMinimal.h"

class FLastPicked
{
public:
	static constexpr const TCHAR* View = TEXT("View");
	static constexpr const TCHAR* Demo = TEXT("Demo");
	static constexpr const TCHAR* Flashes = TEXT("Flashes");

	/** Empty if nobody has picked anything, and in a test, which always begins the same way. */
	static FString Read(const TCHAR* What);
	/** Does nothing in a test. */
	static void Keep(const TCHAR* What, const FString& Value);
};
