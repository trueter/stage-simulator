// Windows does not tell a program that its window is covered, so this looks at the windows in front of it. Knows nothing about Unreal, so Tests/sight.cpp can check it without.
#include "../WindowSight.h"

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
#include <dwmapi.h>
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

#include <atomic>
#include <cwchar>

namespace Stage
{
	/** There, but not on this desktop, as with a sleeping app or a second desktop. */
	static bool IsCloaked(HWND Window)
	{
		DWORD Cloaked = 0;
		return SUCCEEDED(DwmGetWindowAttribute(Window, DWMWA_CLOAKED, &Cloaked, sizeof(Cloaked))) && Cloaked;
	}

	static bool IsShown(HWND Window) { return IsWindowVisible(Window) && !IsIconic(Window) && !IsCloaked(Window); }

	/** Where the window is, without the shadow round it. */
	static RECT PlaceOf(HWND Window)
	{
		RECT Out = {};
		if (FAILED(DwmGetWindowAttribute(Window, DWMWA_EXTENDED_FRAME_BOUNDS, &Out, sizeof(Out))) || IsRectEmpty(&Out)) GetWindowRect(Window, &Out);
		return Out;
	}

	/** Nothing shines through it. When in doubt it does, because full speed for nothing is better than a slow window that somebody looks at. */
	static bool IsSolid(HWND Window)
	{
		const LONG_PTR Style = GetWindowLongPtrW(Window, GWL_EXSTYLE);
		if (Style & WS_EX_TRANSPARENT) return false;
		if (Style & WS_EX_LAYERED)
		{
			BYTE Alpha = 0;
			DWORD Kind = 0;
			if (!GetLayeredWindowAttributes(Window, nullptr, &Alpha, &Kind) || (Kind & LWA_COLORKEY) || !(Kind & LWA_ALPHA) || Alpha < 255) return false;
		}
		const HRGN Shape = CreateRectRgn(0, 0, 0, 0);
		const bool bShaped = GetWindowRgn(Window, Shape) != ERROR; // cut out, with round corners or holes
		DeleteObject(Shape);
		return !bShaped;
	}

	/** What is left of a window when everything in front of it is taken away. */
	static bool CanBeSeen(HWND Window)
	{
		const HRGN Left = CreateRectRgn(0, 0, 0, 0);
		const RECT Mine = PlaceOf(Window);
		struct FScreens { HRGN Left; RECT Mine; } Screens = {Left, Mine};
		EnumDisplayMonitors(nullptr, nullptr, [](HMONITOR, HDC, RECT* Screen, LPARAM To) -> BOOL
		{
			const FScreens& All = *reinterpret_cast<const FScreens*>(To);
			RECT Part;
			if (IntersectRect(&Part, Screen, &All.Mine))
			{
				const HRGN More = CreateRectRgnIndirect(&Part);
				CombineRgn(All.Left, All.Left, More, RGN_OR);
				DeleteObject(More);
			}
			return 1;
		}, reinterpret_cast<LPARAM>(&Screens));

		RECT Rest;
		int Steps = 0; // the order can change meanwhile, which must not keep us here for ever
		for (HWND Front = GetWindow(Window, GW_HWNDPREV); Front && Steps < 2000 && GetRgnBox(Left, &Rest) != NULLREGION; Front = GetWindow(Front, GW_HWNDPREV), Steps++)
		{
			if (!IsShown(Front) || !IsSolid(Front)) continue;
			const RECT Place = PlaceOf(Front);
			const HRGN Less = CreateRectRgnIndirect(&Place);
			CombineRgn(Left, Left, Less, RGN_DIFF);
			DeleteObject(Less);
		}
		const bool bSeen = GetRgnBox(Left, &Rest) != NULLREGION;
		DeleteObject(Left);
		return bSeen;
	}

	/** One of the windows that Unreal has opened for this app is enough. */
	static bool Look()
	{
		struct FFound { bool bAny, bSeen; } Found = {false, false};
		EnumWindows([](HWND Window, LPARAM To) -> BOOL
		{
			FFound& Out = *reinterpret_cast<FFound*>(To);
			DWORD Program = 0;
			wchar_t Kind[32] = {};
			GetWindowThreadProcessId(Window, &Program);
			if (Program != GetCurrentProcessId() || !GetClassNameW(Window, Kind, 32) || std::wcscmp(Kind, L"UnrealWindow") != 0) return 1;
			Out.bAny = true;
			Out.bSeen = IsShown(Window) && CanBeSeen(Window);
			return !Out.bSeen;
		}, reinterpret_cast<LPARAM>(&Found));
		return Found.bSeen || !Found.bAny;
	}

	bool IsWindowInSight()
	{
		static std::atomic<ULONGLONG> Next{0};
		static std::atomic<bool> bInSight{true};
		const ULONGLONG Now = GetTickCount64();
		ULONGLONG Due = Next;
		if (Now >= Due && Next.compare_exchange_strong(Due, Now + 250)) bInSight = Look(); // four times a second, by one thread
		return bInSight;
	}
}
