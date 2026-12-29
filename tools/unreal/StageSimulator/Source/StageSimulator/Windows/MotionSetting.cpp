#include "../LessMotion.h"

#if __has_include("Windows/AllowWindowsPlatformTypes.h") // as in LightSockets.cpp
#include "Windows/AllowWindowsPlatformTypes.h"
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

namespace Stage
{
	/** Settings > Accessibility > Visual effects > Animation effects. Browsers look at the same switch. */
	bool SystemWantsLessMotion()
	{
		BOOL bMoves = 1;
		return SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &bMoves, 0) && !bMoves;
	}
}
