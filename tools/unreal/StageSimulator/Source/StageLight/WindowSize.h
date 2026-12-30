// Unreal reads the size of the window in pixels, long before there is a window that could say how many pixels its screen has for each unit. Sharp.h in StageSimulator does the rest.
#pragma once

namespace Stage
{
	/** Only on a Mac: turns the size that the app remembers into the pixels of the main screen, so that the window opens at once as it should. Has to come before Unreal reads the size. */
	void SizeWindowForScreen();
}
