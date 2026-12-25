#include "ProcessorTime.h"

#ifdef _WIN32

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

double Stage::ProcessorTime()
{
	FILETIME Began, Ended, System, User;
	if (!GetProcessTimes(GetCurrentProcess(), &Began, &Ended, &System, &User)) return 0;
	const auto Seconds = [](const FILETIME& T) { return (T.dwHighDateTime * 4294967296. + T.dwLowDateTime) / 1e7; }; // counted in 100 nanoseconds
	return Seconds(System) + Seconds(User);
}

#else

#include <sys/resource.h>

double Stage::ProcessorTime()
{
	rusage Used;
	getrusage(RUSAGE_SELF, &Used);
	return Used.ru_utime.tv_sec + Used.ru_stime.tv_sec + (Used.ru_utime.tv_usec + Used.ru_stime.tv_usec) / 1e6;
}

#endif
