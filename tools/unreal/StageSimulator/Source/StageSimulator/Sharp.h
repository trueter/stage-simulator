// A Retina display has several pixels for each unit in which macOS measures a window, usually 2 x 2. Letters and buttons use all of them, the 3D picture does not, because that would cost too much.
// Unreal counts windows in pixels, so their size has to be worked out too. Where the app does not ask for the high resolution, as on Windows, the factor is 1 and nothing changes.
#pragma once

#include "CoreMinimal.h"

namespace Stage
{
	/** Pixels for each unit of the window, along one side, on the screen where the window is. */
	float ScreenFactor();
	/** The pixels of a window that looks this large. */
	FIntPoint PixelsOf(const FIntPoint& Units);
	/** The 3D picture gets one pixel for each unit of the window. Does something only if the window has come to another kind of screen, so call it as often as you like. */
	void KeepPictureSmall();
	/** Only on a Mac: remembers the size of the window. At the start it repairs that size if WindowSize.cpp in StageLight could not know it, such as on a second screen of another kind. Call it with every frame. */
	void KeepWindowSize();
}
