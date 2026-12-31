// Whether any part of the app's window can be seen. Mac/WindowSight.mm and Windows/WindowSight.cpp find out. On Linux it always counts as seen.
#pragma once

namespace Stage
{
	/** False while the window is completely covered, hidden, in the Dock or the taskbar, or on another desktop; on a Mac also while the display is off. Call it once at the start, then from any thread, as often as you like. */
	bool IsWindowInSight();
}
