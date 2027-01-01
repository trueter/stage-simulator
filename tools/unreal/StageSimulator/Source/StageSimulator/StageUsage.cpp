#include "StageUsage.h"

#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "DynamicRHI.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "HAL/PlatformMemory.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "LastPicked.h"
#include "Misc/CommandLine.h"
#include "Misc/DateTime.h"
#include "Misc/Parse.h"
#include "RHI.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "StageData.h"
#include "StagePlace.h"

static constexpr double AskAfter = 60; // seconds: first people look at the stage
static const TCHAR* const System = PLATFORM_MAC ? TEXT("Mac") : PLATFORM_LINUX ? TEXT("Linux") : TEXT("Windows");

FStageUsage::FStageUsage()
{
	Began = FPlatformTime::Seconds();
	if (FLastPicked::IsATest()) return;
	bTest = FParse::Value(FCommandLine::Get(), TEXT("StageUsage="), Address);
	Token = bTest ? TEXT("test") : UTF8_TO_TCHAR(Stage::UsageToken);
	const FString& Version = FStageData::Version();
	const bool bRelease = Version.Contains(TEXT(".")) && !Version.Contains(TEXT("-")); // a build in between is called 0.1.2-5-g3880f5c, or only by its commit
	if (!bTest && !Token.IsEmpty() && bRelease) Address = UTF8_TO_TCHAR(Stage::UsageAddress);
}

bool FStageUsage::IsOn() const { return IsThere() && FLastPicked::Read(FLastPicked::Usage) == TEXT("yes"); }

bool FStageUsage::IsToAsk() const
{
	return IsThere() && (bTest || !bAgents) && FPlatformTime::Seconds() - Began > AskAfter && FLastPicked::Read(FLastPicked::Usage).IsEmpty();
}

void FStageUsage::Say(bool bYes)
{
	if (!IsThere() || (bYes && bAgentsHand && !bTest)) return;
	FLastPicked::Keep(FLastPicked::Usage, bYes ? TEXT("yes") : TEXT("no")); // the watch stays: off and on again is still one start
}

FString FStageUsage::State() const
{
	if (!IsThere()) return TEXT("this app does not count anything");
	if (IsOn()) return bAgents && !bTest ? TEXT("on, but not while agents may control the app") : TEXT("on");
	return FLastPicked::Read(FLastPicked::Usage).IsEmpty() ? TEXT("off, nobody has been asked yet or nobody has answered") : TEXT("off");
}

void FStageUsage::Tick(TFunctionRef<FNow()> Look)
{
	const double Time = FPlatformTime::Seconds();
	if (Since > 0 && !bMeasured) // every frame counts here, not only one in a second
	{
		Frames++;
		SlowFrames += (Time - LastFrame) * 1000 > Stage::SlowFrame;
		LastFrame = Time;
	}
	if (!IsThere() || Time - Looked < 1) return;
	Looked = Time;
	const FNow Now = Look();
	bAgents = Now.bAgents;
	if (!IsOn() || (bAgents && !bTest) || Now.ThereAfter < 0) return;
	if (!Watch)
	{
		Watch = MakeUnique<Stage::UsageWatch>(Now.Using);
		const TSharedRef<FJsonObject> About = MakeShared<FJsonObject>();
		if (FStagePlace::IsFirstLevel()) About->SetNumberField(TEXT("seconds"), FMath::RoundToDouble(Now.ThereAfter * 10) / 10);
		About->SetStringField(TEXT("mode"), UTF8_TO_TCHAR(Now.Using.Mode.c_str()));
		About->SetStringField(TEXT("who"), UTF8_TO_TCHAR(Now.Using.Who.c_str()));
		About->SetStringField(TEXT("theme"), UTF8_TO_TCHAR(Now.Using.Theme.c_str()));
		AddComputer(*About);
		Send(Stage::UsageOpened, About);
	}
	for (const auto& [Event, Value] : Watch->Look(Now.Using))
	{
		const TSharedRef<FJsonObject> About = MakeShared<FJsonObject>();
		if (const std::string Name = Stage::UsageValue(Event); !Name.empty()) About->SetStringField(UTF8_TO_TCHAR(Name.c_str()), UTF8_TO_TCHAR(Value.c_str()));
		Send(Event.c_str(), About);
	}

	if (bMeasured || Time - Began < Stage::FramesAfter) return;
	if (!Now.bRuns) Since = 0; // from the beginning, once the picture moves again
	else if (Since == 0)
	{
		Since = LastFrame = Time;
		Frames = SlowFrames = 0;
	}
	else if (Time - Since >= Stage::FramesLong)
	{
		bMeasured = true;
		const TSharedRef<FJsonObject> About = MakeShared<FJsonObject>();
		About->SetNumberField(TEXT("frames"), FMath::RoundToDouble(Frames / (Time - Since)));
		About->SetNumberField(TEXT("slow"), FMath::RoundToDouble(100. * SlowFrames / FMath::Max(Frames, 1)));
		FVector2D Size(0, 0);
		if (GEngine && GEngine->GameViewport) GEngine->GameViewport->GetViewportSize(Size);
		About->SetNumberField(TEXT("megapixels"), FMath::RoundToDouble(Size.X * Size.Y / 1e5) / 10);
		AddComputer(*About);
		Send(Stage::UsageSpeed, About);
	}
}

void FStageUsage::AddComputer(FJsonObject& About)
{
	About.SetStringField(TEXT("graphics"), GRHIAdapterName);
	About.SetStringField(TEXT("graphicsBy"), GDynamicRHI ? GDynamicRHI->GetName() : TEXT("unknown"));
	About.SetNumberField(TEXT("memory"), Stage::UsageMemory(double(FPlatformMemory::GetConstants().TotalPhysical)));
}

void FStageUsage::Send(const char* Event, const TSharedRef<FJsonObject>& About)
{
	About->SetStringField(TEXT("from"), TEXT("app"));
	About->SetStringField(TEXT("stage"), FStagePlace::NameNow());
	About->SetStringField(TEXT("version"), FStageData::Version());
	About->SetStringField(TEXT("system"), System);
	About->SetStringField(TEXT("systemVersion"), UTF8_TO_TCHAR(Stage::UsageSystemVersion(PLATFORM_WINDOWS, TCHAR_TO_UTF8(*FPlatformMisc::GetOSVersion())).c_str()));
	// As on the page: PostHog makes a number for the day out of the internet address and these two, and keeps none of them
	About->SetBoolField(TEXT("$cookieless_mode"), true);
	About->SetBoolField(TEXT("$process_person_profile"), false);
	About->SetBoolField(TEXT("$geoip_disable"), true);
	About->SetStringField(TEXT("$host"), TEXT("app"));
	About->SetStringField(TEXT("$raw_user_agent"), FString(TEXT("Stage-Simulator ")) + System);

	const TSharedRef<FJsonObject> One = MakeShared<FJsonObject>(), All = MakeShared<FJsonObject>();
	One->SetStringField(TEXT("event"), UTF8_TO_TCHAR(Event));
	One->SetStringField(TEXT("distinct_id"), TEXT("$posthog_cookieless"));
	One->SetStringField(TEXT("timestamp"), FDateTime::UtcNow().ToIso8601());
	One->SetObjectField(TEXT("properties"), About);
	All->SetStringField(TEXT("api_key"), Token);
	All->SetArrayField(TEXT("batch"), {MakeShared<FJsonValueObject>(One)});
	FString Text;
	FJsonSerializer::Serialize(All, TJsonWriterFactory<>::Create(&Text));

	const FHttpRequestRef Request = FHttpModule::Get().CreateRequest(); // nobody waits for the answer: without internet the app is the same
	Request->SetURL(Address);
	Request->SetVerb(TEXT("POST"));
	Request->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
	Request->SetHeader(TEXT("User-Agent"), TEXT("Stage-Simulator")); // Unreal's own would name the computer's system
	Request->SetTimeout(15);
	Request->SetContentAsString(Text);
	Request->ProcessRequest();
	Its.Add(UTF8_TO_TCHAR(Event));
}
