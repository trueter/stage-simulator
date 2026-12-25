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
#include <tlhelp32.h>
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

static uint64_t Ticks(const FILETIME& T) { return uint64_t(T.dwHighDateTime) << 32 | T.dwLowDateTime; } // of 100 nanoseconds

static double SecondsOf(HANDLE Program)
{
	FILETIME Began, Ended, System, User;
	return GetProcessTimes(Program, &Began, &Ended, &System, &User) ? double(Ticks(System) + Ticks(User)) / 1e7 : 0;
}

double Stage::ProcessorTime() { return SecondsOf(GetCurrentProcess()); }

void Stage::ComputerTicks(uint64_t& Busy, uint64_t& All)
{
	FILETIME Idle, System, User;
	if (!GetSystemTimes(&Idle, &System, &User)) return;
	All = Ticks(System) + Ticks(User); // Windows counts the idle time as time of the system
	Busy = All - Ticks(Idle);
}

std::vector<Stage::FProgram> Stage::OtherPrograms()
{
	std::vector<FProgram> Out;
	const HANDLE List = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
	if (List == INVALID_HANDLE_VALUE) return Out;
	PROCESSENTRY32W Entry;
	Entry.dwSize = sizeof(Entry);
	for (BOOL bMore = Process32FirstW(List, &Entry); bMore; bMore = Process32NextW(List, &Entry))
	{
		if (Entry.th32ProcessID == GetCurrentProcessId()) continue;
		const HANDLE Program = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, Entry.th32ProcessID);
		if (!Program) continue;
		char Name[MAX_PATH * 3] = {};
		WideCharToMultiByte(CP_UTF8, 0, Entry.szExeFile, -1, Name, sizeof(Name), nullptr, nullptr);
		Out.push_back({uint32_t(Entry.th32ProcessID), Name, SecondsOf(Program)});
		CloseHandle(Program);
	}
	CloseHandle(List);
	return Out;
}

#else

#include <sys/resource.h>
#ifdef __APPLE__
#include <libproc.h>
#include <mach/mach.h>
#include <mach/mach_time.h>
#include <unistd.h>
#endif

double Stage::ProcessorTime()
{
	rusage Used;
	getrusage(RUSAGE_SELF, &Used);
	return Used.ru_utime.tv_sec + Used.ru_stime.tv_sec + (Used.ru_utime.tv_usec + Used.ru_stime.tv_usec) / 1e6;
}

#ifdef __APPLE__

void Stage::ComputerTicks(uint64_t& Busy, uint64_t& All)
{
	host_cpu_load_info Load;
	mach_msg_type_number_t Size = HOST_CPU_LOAD_INFO_COUNT;
	if (host_statistics(mach_host_self(), HOST_CPU_LOAD_INFO, reinterpret_cast<host_info_t>(&Load), &Size) != KERN_SUCCESS) return;
	Busy = uint64_t(Load.cpu_ticks[CPU_STATE_USER]) + Load.cpu_ticks[CPU_STATE_SYSTEM] + Load.cpu_ticks[CPU_STATE_NICE];
	All = Busy + Load.cpu_ticks[CPU_STATE_IDLE];
}

std::vector<Stage::FProgram> Stage::OtherPrograms()
{
	static const mach_timebase_info_data_t Base = [] { mach_timebase_info_data_t B; mach_timebase_info(&B); return B; }();
	std::vector<int> All(4096);
	const int Count = proc_listallpids(All.data(), int(All.size() * sizeof(int)));
	std::vector<FProgram> Out;
	for (int I = 0; I < Count && I < int(All.size()); I++)
	{
		rusage_info_v2 Used;
		if (All[I] == getpid() || proc_pid_rusage(All[I], RUSAGE_INFO_V2, reinterpret_cast<rusage_info_t*>(&Used)) != 0) continue;
		char Name[128] = {};
		proc_name(All[I], Name, sizeof(Name));
		Out.push_back({uint32_t(All[I]), Name, double(Used.ri_user_time + Used.ri_system_time) * Base.numer / Base.denom / 1e9});
	}
	return Out;
}

#else // only for the tests

void Stage::ComputerTicks(uint64_t&, uint64_t&) {}
std::vector<Stage::FProgram> Stage::OtherPrograms() { return {}; }

#endif

#endif
