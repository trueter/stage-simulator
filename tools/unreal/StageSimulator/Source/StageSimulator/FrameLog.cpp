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
#include "ProcessorTime.h"
#include "RenderTimer.h"
#include "UObject/UObjectGlobals.h"

static constexpr int32 Lead = 3, Trail = 2; // frames before and after a drop that are written too

/** The three programs that took most of the processors since the call before, such as "Xcode 210%; Notion 35%". Looks at every program, so not for the thread that draws. */
static FString BusiestPrograms()
{
	static TMap<uint32, double> Before;
	static double At = 0;
	const double Now = FPlatformTime::Seconds();
	TMap<uint32, double> After;
	TArray<TPair<double, FString>> Most;
	for (const Stage::FProgram& Program : Stage::OtherPrograms())
	{
		After.Add(Program.Id, Program.Seconds);
		if (const double* Known = Before.Find(Program.Id)) Most.Emplace((Program.Seconds - *Known) / (Now - At) * 100, UTF8_TO_TCHAR(Program.Name.c_str()));
	}
	Algo::Sort(Most, [](const TPair<double, FString>& A, const TPair<double, FString>& B) { return A.Key > B.Key; });
	FString Out;
	for (int32 I = 0; I < FMath::Min(3, Most.Num()); I++) Out += FString::Printf(TEXT("%s%s %.0f%%"), I ? TEXT("; ") : TEXT(""), *Most[I].Value.Replace(TEXT(","), TEXT(" ")), Most[I].Key);
	Before = MoveTemp(After);
	At = Now;
	return Out;
}

void FFrameLog::Start()
{
	if (bOn) return;
#if PLATFORM_MAC
	const FString Folder = FString(FPlatformProcess::UserHomeDir()) / TEXT("Library/Logs/Stage Simulator");
#else
	const FString Folder = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir()) / TEXT("Logs");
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
	Stage::ComputerTicks(Busy, Ticks);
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
		uint64_t NowBusy = 0, NowTicks = 0;
		Stage::ComputerTicks(NowBusy, NowTicks);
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
