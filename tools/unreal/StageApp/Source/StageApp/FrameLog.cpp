#include "FrameLog.h"

#include "Algo/Sort.h"
#include "Async/Async.h"
#include "DynamicRHI.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "PipelineStateCache.h"
#include "RenderTimer.h"
#include "UObject/UObjectGlobals.h"

#if PLATFORM_MAC
#include <libproc.h>
#include <mach/mach.h>
#include <mach/mach_time.h>
#include <unistd.h>
#endif

static constexpr int32 Lead = 3, Trail = 2; // frames before and after a drop that are written too

/** Ticks of all processors since the start of the computer: busy ones, and all. */
static void ComputerTicks(uint64& Busy, uint64& All)
{
#if PLATFORM_MAC
	host_cpu_load_info Load;
	mach_msg_type_number_t Size = HOST_CPU_LOAD_INFO_COUNT;
	if (host_statistics(mach_host_self(), HOST_CPU_LOAD_INFO, reinterpret_cast<host_info_t>(&Load), &Size) != KERN_SUCCESS) return;
	Busy = uint64(Load.cpu_ticks[CPU_STATE_USER]) + Load.cpu_ticks[CPU_STATE_SYSTEM] + Load.cpu_ticks[CPU_STATE_NICE];
	All = Busy + Load.cpu_ticks[CPU_STATE_IDLE];
#endif
}

/** The three programs that took most of the processors since the call before, such as "Xcode 210%; Notion 35%". Looks at every program, so not for the thread that draws. */
static FString BusiestPrograms()
{
	FString Out;
#if PLATFORM_MAC
	static TMap<int32, uint64> Before;
	static double At = 0;
	static mach_timebase_info_data_t Base = [] { mach_timebase_info_data_t B; mach_timebase_info(&B); return B; }();
	TArray<int32> All;
	All.SetNumZeroed(4096);
	All.SetNum(FMath::Clamp(proc_listallpids(All.GetData(), All.Num() * sizeof(int32)), 0, All.Num()));
	const double Now = FPlatformTime::Seconds();
	TMap<int32, uint64> After;
	TArray<TPair<double, int32>> Most;
	for (const int32 Program : All)
	{
		rusage_info_v2 Used;
		if (Program == getpid() || proc_pid_rusage(Program, RUSAGE_INFO_V2, reinterpret_cast<rusage_info_t*>(&Used)) != 0) continue; // programs of the system may stay unknown
		const uint64 Spent = Used.ri_user_time + Used.ri_system_time;
		After.Add(Program, Spent);
		if (const uint64* Known = Before.Find(Program)) Most.Emplace(double(Spent - *Known) * Base.numer / Base.denom / 1e9 / (Now - At) * 100, Program);
	}
	Algo::Sort(Most, [](const TPair<double, int32>& A, const TPair<double, int32>& B) { return A.Key > B.Key; });
	for (int32 I = 0; I < FMath::Min(3, Most.Num()); I++)
	{
		char Name[128] = {};
		proc_name(Most[I].Value, Name, sizeof(Name));
		Out += FString::Printf(TEXT("%s%s %.0f%%"), I ? TEXT("; ") : TEXT(""), *FString(UTF8_TO_TCHAR(Name)).Replace(TEXT(","), TEXT(" ")), Most[I].Key);
	}
	Before = MoveTemp(After);
	At = Now;
#endif
	return Out;
}

void FFrameLog::Start()
{
	if (bOn) return;
#if PLATFORM_MAC
	const FString Folder = FString(FPlatformProcess::UserHomeDir()) / TEXT("Library/Logs/Why Not Stage");
#else
	const FString Folder = FPaths::ProjectSavedDir() / TEXT("Logs");
#endif
	IFileManager::Get().MakeDirectory(*Folder, true);
	Path = Folder / FString::Printf(TEXT("frames %s.csv"), *FDateTime::Now().ToString(TEXT("%Y-%m-%d %H.%M.%S")));
	Waiting = TEXT("clock,second,kind,frame ms,usual ms,game ms,render ms,rhi ms,graphics chip ms,light ms,clean-up ms,shaders compiling,computer cpu %,camera moves,window seen,view,light,why,busiest programs in the last seconds\n");
	Recent.Reset();
	Sum.Reset();
	Before.Reset();
	Usual = 0;
	Found = FoundInSum = After = 0;
	Began = Written = Summed = FPlatformTime::Seconds();
	Last = 0;
	CleanStart = FCoreUObjectDelegates::GetPreGarbageCollectDelegate().AddLambda([this] { CleanBegan = FPlatformTime::Seconds(); });
	CleanEnd = FCoreUObjectDelegates::GetPostGarbageCollect().AddLambda([this] { CleanMs += (FPlatformTime::Seconds() - CleanBegan) * 1000; });
	ComputerTicks(Busy, Ticks);
	bOn = true;
}

void FFrameLog::Stop()
{
	if (!bOn) return;
	bOn = false;
	FCoreUObjectDelegates::GetPreGarbageCollectDelegate().Remove(CleanStart);
	FCoreUObjectDelegates::GetPostGarbageCollect().Remove(CleanEnd);
	Write();
}

void FFrameLog::Write()
{
	if (Waiting.IsEmpty()) return;
	// On another thread: writing to a disk can take as long as a frame. One after the other, so that the lines stay in order
	static TFuture<void> Before_;
	if (Before_.IsValid() && !Before_.IsReady())
	{
		if (bOn) return; // a slow disk: next time
		Before_.Wait();
	}
	Before_ = Async(EAsyncExecution::ThreadPool, [File = Path, Text = MoveTemp(Waiting)] { FFileHelper::SaveStringToFile(Text, *File, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM, &IFileManager::Get(), FILEWRITE_Append); });
	Waiting.Reset();
	if (!bOn) Before_.Wait();
}

/** The most likely reason, in the order in which one hides the other. */
FString FFrameLog::Reason(const FTimes& T, float Usual, const FFrameFacts& Facts)
{
	const float Extra = (T.Whole - Usual) * .5f; // it has to explain half of what the frame took longer
	if (T.Clean > Extra) return TEXT("Unreal cleaned up its memory");
	if (T.Shaders > 0) return TEXT("shaders were being compiled");
	if (T.Light > Extra) return TEXT("new colours for the lights");
	if (T.Gpu > Usual + Extra) return TEXT("the graphics chip took longer");
	if (T.Game > Usual + Extra) return TEXT("the app itself took longer");
	if (T.Render > Usual + Extra || T.Rhi > Usual + Extra) return TEXT("handing the picture to the graphics chip took longer");
	return TEXT("the app waited: the display or other programs");
}

void FFrameLog::Row(const TCHAR* Kind, const FTimes& T, const FFrameFacts& Facts, const FString& Why)
{
	Waiting += FString::Printf(TEXT("%s,%.3f,%s,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f,%d,%.0f,%s,%s,%s,%s,%s,%s\n"), *FDateTime::Now().ToString(TEXT("%H:%M:%S")), T.At - Began, Kind, T.Whole, Usual, T.Game, T.Render, T.Rhi, T.Gpu, T.Light, T.Clean, T.Shaders, Computer,
		Facts.bMoving ? TEXT("yes") : TEXT("no"), Facts.bInSight ? TEXT("yes") : TEXT("no"), *Facts.View.Replace(TEXT(","), TEXT(" ")), *Facts.Light.Replace(TEXT(","), TEXT(" ")), *Why, *Programs);
}

void FFrameLog::Frame(const FFrameFacts& Facts)
{
	if (!bOn) return;
	FTimes T;
	T.At = FPlatformTime::Seconds();
	const double Passed = Last > 0 ? T.At - Last : 0;
	Last = T.At;
	T.Whole = float(Passed * 1000);
	// Unreal knows these only for the frame before, or for one a little earlier
	T.Game = FPlatformTime::ToMilliseconds(GGameThreadTime);
	T.Render = FPlatformTime::ToMilliseconds(GRenderThreadTime);
	T.Rhi = FPlatformTime::ToMilliseconds(GRHIThreadTime);
	T.Gpu = FPlatformTime::ToMilliseconds(RHIGetGPUFrameCycles());
	T.Light = float(Facts.LightMs);
	T.Clean = float(CleanMs);
	T.Shaders = PipelineStateCache::GetNumActivePipelinePrecompileTasks();
	CleanMs = 0;

	if (Facts.bInSight != bWasInSight || Facts.bPaused != bWasPaused) // another speed on purpose
	{
		bWasInSight = Facts.bInSight;
		bWasPaused = Facts.bPaused;
		Row(TEXT("change"), T, Facts, Facts.bPaused ? TEXT("paused") : Facts.bInSight ? TEXT("full speed") : TEXT("covered: 30 frames a second at most"));
		Recent.Reset();
		Before.Reset();
		Usual = 0;
		After = 0;
	}
	else if (T.Whole > 0)
	{
		if (Usual > 0 && T.Whole > FMath::Max(Usual * 1.8f, Usual + 6))
		{
			if (!After)
				for (const FTimes& B : Before) Row(TEXT("before"), B, Facts, FString());
			Row(TEXT("DROP"), T, Facts, Reason(T, Usual, Facts));
			Found++;
			FoundInSum++;
			After = Trail;
		}
		else if (After)
		{
			After--;
			Row(TEXT("after"), T, Facts, FString());
			Before.Reset();
		}
		Before.Add(T);
		if (Before.Num() > Lead) Before.RemoveAt(0);
		Sum.Add(T.Whole);
		Recent.Add(T.Whole);
		if (Recent.Num() >= 120) // about once a second
		{
			Algo::Sort(Recent);
			Usual = Recent[Recent.Num() / 2];
			Recent.Reset();
		}
	}

	if (T.At - Written > 1)
	{
		uint64 NowBusy = 0, NowTicks = 0;
		ComputerTicks(NowBusy, NowTicks);
		if (NowTicks > Ticks) Computer = 100.f * float(NowBusy - Busy) / float(NowTicks - Ticks);
		Busy = NowBusy;
		Ticks = NowTicks;
		Written = T.At;
		if (!Look.IsValid() || Look.IsReady())
		{
			if (Look.IsValid()) Programs = Look.Get();
			Look = Async(EAsyncExecution::ThreadPool, &BusiestPrograms);
		}
		if (T.At - Summed > 10 && Sum.Num())
		{
			Algo::Sort(Sum);
			T.Whole = Sum[Sum.Num() / 2];
			Row(TEXT("10 seconds"), T, Facts, FString::Printf(TEXT("%d frames; slowest %.1f ms; %d drops"), Sum.Num(), Sum.Last(), FoundInSum));
			Sum.Reset();
			FoundInSum = 0;
			Summed = T.At;
		}
		Write();
	}
}
