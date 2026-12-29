// Puts windows in front of one that is called like Unreal's, for app.test.ts. Windows only.
// Prints a line for every case: what it is, and whether the window can be seen.
#include "../Source/StageSimulator/WindowSight.h"
#include <windows.h>
#include <cstdio>
#include <initializer_list>

static HWND Open(const wchar_t* Kind, int X, int Y, int Wide, int Tall, DWORD Style = 0)
{
	const HWND Out = CreateWindowExW(Style, Kind, L"", WS_POPUP | WS_VISIBLE, X, Y, Wide, Tall, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
	SetWindowPos(Out, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
	return Out;
}

static void Say(const char* Case)
{
	for (const DWORD Until = GetTickCount() + 300; GetTickCount() < Until; Sleep(10))
		for (MSG M; PeekMessageW(&M, nullptr, 0, 0, PM_REMOVE);) DispatchMessageW(&M);
	std::printf("%s: %d\n", Case, Stage::IsWindowInSight());
}

int main()
{
	for (const wchar_t* Kind : {L"UnrealWindow", L"Other"})
	{
		WNDCLASSW About = {};
		About.lpfnWndProc = DefWindowProcW;
		About.hInstance = GetModuleHandleW(nullptr);
		About.lpszClassName = Kind;
		RegisterClassW(&About);
	}
	Say("no window yet");
	const HWND Mine = Open(L"UnrealWindow", 100, 100, 300, 200);
	Say("alone");
	const HWND Left = Open(L"Other", 90, 90, 160, 220);
	Say("half covered");
	const HWND Right = Open(L"Other", 250, 90, 160, 220);
	Say("covered by two");
	SetWindowPos(Right, nullptr, 251, 90, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
	Say("a gap between them");
	DestroyWindow(Left);
	DestroyWindow(Right);
	const HWND Glass = Open(L"Other", 0, 0, 600, 500, WS_EX_LAYERED);
	SetLayeredWindowAttributes(Glass, 0, 120, LWA_ALPHA);
	Say("behind glass");
	SetLayeredWindowAttributes(Glass, 0, 255, LWA_ALPHA);
	Say("behind glass that is solid");
	SetWindowPos(Mine, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
	Say("in front again");
	SetWindowPos(Mine, nullptr, -5000, 100, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
	Say("off the screen");
	SetWindowPos(Mine, nullptr, 100, 100, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
	ShowWindow(Mine, SW_HIDE);
	Say("hidden");
	ShowWindow(Mine, SW_SHOWNA);
	Say("shown");
	ShowWindow(Mine, SW_MINIMIZE);
	Say("in the taskbar");
}
