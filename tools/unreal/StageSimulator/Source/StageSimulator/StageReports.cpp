#include "StageReports.h"

#include "DynamicRHI.h"
#include "HAL/PlatformMemory.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"
#include "LastPicked.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Modules/ModuleManager.h"
#include "Reports.h"
#include "RHI.h"
#include "StageData.h"
#if STAGE_REPORTS
#include "Sender.h"
#endif

static constexpr double AskAfter = 60; // seconds, as for usage numbers, so that both are one question

FStageReports::FStageReports()
{
	Began = FPlatformTime::Seconds();
#if STAGE_REPORTS
	if (FLastPicked::IsATest()) return;
	bTest = FParse::Value(FCommandLine::Get(), TEXT("StageReports="), Address);
	const FString& Version = FStageData::Version();
	const bool bRelease = Version.Contains(TEXT(".")) && !Version.Contains(TEXT("-")); // a build in between is called 0.1.2-5-g3880f5c, or only by its commit
	if (!bTest && bRelease) Address = UTF8_TO_TCHAR(Stage::ReportsAddress);
	if (IsOn()) Start(); // at once, so that a crash while the stage is loading counts too
#endif
}

bool FStageReports::IsOn() const { return IsThere() && FLastPicked::Read(FLastPicked::Reports) == TEXT("yes"); }

bool FStageReports::IsToAsk() const
{
	return IsThere() && (bTest || !bAgents) && FPlatformTime::Seconds() - Began > AskAfter && FLastPicked::Read(FLastPicked::Reports).IsEmpty();
}

void FStageReports::Say(bool bYes)
{
	if (!IsThere() || (bYes && bAgentsHand && !bTest)) return;
	FLastPicked::Keep(FLastPicked::Reports, bYes ? TEXT("yes") : TEXT("no"));
	if (bYes) Start();
#if STAGE_REPORTS
	else Stage::Sender::Stop();
#endif
}

FString FStageReports::State() const
{
	if (!IsThere()) return TEXT("this app does not report errors");
	if (IsOn()) return bFailed ? TEXT("on, but Sentry's code did not start") : TEXT("on");
	return FLastPicked::Read(FLastPicked::Reports).IsEmpty() ? TEXT("off, nobody has been asked yet or nobody has answered") : TEXT("off");
}

void FStageReports::Start()
{
#if STAGE_REPORTS
	if (Stage::Sender::IsOn()) return;
	FModuleManager::Get().LoadModule(TEXT("StageReports"));
	const FString& Version = FStageData::Version();
	bFailed = !Stage::Sender::Start(Address, TEXT("stage-simulator@") + Version, bTest ? TEXT("test") : TEXT("release"));
	if (bFailed) return;
	Told.Reset();
	Tag(TEXT("from"), TEXT("app"));
	Tag(TEXT("stage"), TEXT("Why Not"));
	Tag(TEXT("version"), Version);
	Tag(TEXT("system"), PLATFORM_MAC ? TEXT("Mac") : TEXT("Windows"));
	Tag(TEXT("systemVersion"), UTF8_TO_TCHAR(Stage::UsageSystemVersion(PLATFORM_WINDOWS, TCHAR_TO_UTF8(*FPlatformMisc::GetOSVersion())).c_str()));
	Tag(TEXT("graphics"), GRHIAdapterName);
	Tag(TEXT("graphicsBy"), GDynamicRHI ? GDynamicRHI->GetName() : TEXT("unknown"));
	Tag(TEXT("memory"), FString::FromInt(Stage::UsageMemory(double(FPlatformMemory::GetConstants().TotalPhysical))));
	const FString Before = FLastPicked::Read(FLastPicked::Version);
	if (!Before.IsEmpty() && Before != Version) Tag(TEXT("updated"), TEXT("yes")); // an error at the first start after an update may come from the update
	FLastPicked::Keep(FLastPicked::Version, Version);
#endif
}

void FStageReports::Tag(const TCHAR* Name, const FString& Value, bool bStep)
{
#if STAGE_REPORTS
	FString* const Last = Told.Find(Name);
	if (Last && *Last == Value) return;
	const bool bFirst = !Last;
	Told.Add(Name, Value);
	Stage::Sender::Tag(Name, Value);
	if (bStep && !bFirst) Stage::Sender::Step(FString(Name) + TEXT(": ") + Value);
#endif
}

void FStageReports::Tick(TFunctionRef<FNow()> Look)
{
#if STAGE_REPORTS
	const double Time = FPlatformTime::Seconds();
	if (!IsThere() || Time - Looked < 1) return;
	const double Long = Time - Looked;
	const uint64 Frames = GFrameCounter - FramesUntil;
	const bool bWhole = Looked > 0 && bRuns;
	Looked = Time;
	FramesUntil = GFrameCounter;
	const FNow Now = Look();
	bAgents = Now.bAgents;
	bRuns = Now.bRuns;
	if (!Stage::Sender::IsOn()) return;
	Tag(TEXT("mode"), UTF8_TO_TCHAR(Now.Using.Mode.c_str()), true);
	Tag(TEXT("who"), UTF8_TO_TCHAR(Now.Using.Who.c_str()), true);
	Tag(TEXT("theme"), UTF8_TO_TCHAR(Now.Using.Theme.c_str()), true);
	Tag(TEXT("data"), Now.Data, true);
	Tag(TEXT("agents"), Now.bAgents ? TEXT("yes") : TEXT("no"));
	if (bWhole && bRuns) Tag(TEXT("frames"), UTF8_TO_TCHAR(Stage::FramesStep(double(Frames) / Long)));
	if (const FString* Window = Told.Find(TEXT("window")); !Window || *Window != Now.Window)
	{
		Told.Add(TEXT("window"), Now.Window);
		FTextureMemoryStats Memory;
		RHIGetTextureMemoryStats(Memory);
		Stage::Sender::Computer({{TEXT("driver"), GRHIAdapterUserDriverVersion}, {TEXT("graphics memory"), Memory.DedicatedVideoMemory > 0 ? FString::FromInt(Stage::UsageMemory(double(Memory.DedicatedVideoMemory))) + TEXT(" GB") : FString(TEXT("shared"))}, {TEXT("window"), Now.Window}});
	}

	float CrashAt = 0;
	if (bTest && FParse::Value(FCommandLine::Get(), TEXT("StageCrash="), CrashAt) && Time - Began > CrashAt)
	{
		volatile int32* Nowhere = nullptr;
		*Nowhere = 1;
	}
#endif
}

void FStageReports::Report(const FString& What)
{
#if STAGE_REPORTS
	const FString Text = UTF8_TO_TCHAR(Stage::WithoutPaths(TCHAR_TO_UTF8(*What)).c_str());
	if (Text.IsEmpty() || !Stage::Sender::IsOn() || Its.Contains(Text)) return;
	Stage::Sender::Report(Text);
	Its.Add(Text);
#endif
}
