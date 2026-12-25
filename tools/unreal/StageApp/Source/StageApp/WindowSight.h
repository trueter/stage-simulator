// Whether any part of the app's window can be seen. Only macOS tells so far; elsewhere it counts as seen.
#pragma once

#include "HAL/Platform.h"

namespace Stage
{
	/** False while the window is completely covered, hidden, in the Dock or on another desktop, or while the display is off. Call it once at the start, then from any thread. */
#if PLATFORM_MAC
	bool IsWindowInSight();
#else
	inline bool IsWindowInSight() { return true; }
#endif
}
