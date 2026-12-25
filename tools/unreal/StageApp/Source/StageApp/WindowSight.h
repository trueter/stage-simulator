// Whether any part of the app's window can be seen. macOS only.
#pragma once

namespace Stage
{
	/** False while the window is completely covered, hidden, in the Dock or on another desktop, or while the display is off. Call it once at the start, then from any thread. */
	bool IsWindowInSight();
}
