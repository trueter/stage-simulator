#include "StageUpdate.h"

#include "Dom/JsonObject.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "HttpModule.h"
#include "Interfaces/IHttpResponse.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageData.h"
#include "Versions.h"

static constexpr double After = 3; // seconds after the start, which has enough to do
static const TCHAR* const Releases = TEXT("https://github.com/trueter/stage-simulator/releases/latest");
static const TCHAR* const Question = TEXT("https://api.github.com/repos/trueter/stage-simulator/releases/latest");

FString FStageUpdate::Page() { return Releases; }
FString FStageUpdate::File() { return FString(Releases) + (PLATFORM_MAC ? TEXT("/download/Why-Not-Stage-Mac.zip") : TEXT("/download/Why-Not-Stage-Windows.zip")); } // the names in tools/release/parts.ts

FStageUpdate::~FStageUpdate()
{
	if (!Asking) return;
	Asking->OnProcessRequestComplete().Unbind();
	Asking->CancelRequest();
}

void FStageUpdate::Tick(bool bShowRuns)
{
	bQuiet = bShowRuns;
	if (bAsked || bShowRuns) return;
	if (Began == 0) Began = FPlatformTime::Seconds();
	if (FPlatformTime::Seconds() - Began < After) return;
	bAsked = true;
	for (const TCHAR* Test : {TEXT("StageTest"), TEXT("StageDay"), TEXT("StagePlanTest")}) // it would be in the pictures
		if (FParse::Param(FCommandLine::Get(), Test)) return;
	FString Said; // -StageNewest=9.9.9 shows the message without asking anybody, to try it
	if (FParse::Value(FCommandLine::Get(), TEXT("StageNewest="), Said)) Found(Said);
	else Check();
}

void FStageUpdate::Check()
{
	bAsked = true;
	if (Asking) return;
	Its = TEXT("asking GitHub");
	Asking = FHttpModule::Get().CreateRequest();
	Asking->SetURL(Question);
	Asking->SetVerb(TEXT("GET"));
	Asking->SetHeader(TEXT("Accept"), TEXT("application/vnd.github+json"));
	Asking->SetHeader(TEXT("User-Agent"), TEXT("Why-Not-Stage")); // Unreal's own would name the computer's system
	Asking->SetTimeout(15);
	Asking->OnProcessRequestComplete().BindSP(this, &FStageUpdate::Answered);
	Asking->ProcessRequest();
}

void FStageUpdate::Answered(FHttpRequestPtr Request, FHttpResponsePtr Response, bool bWorked)
{
	Asking.Reset();
	if (!bWorked || !Response)
	{
		Its = TEXT("GitHub cannot be reached");
		return;
	}
	TSharedPtr<FJsonObject> All;
	FString Tag;
	if (Response->GetResponseCode() != 200) Its = FString::Printf(TEXT("GitHub answered with %d"), Response->GetResponseCode());
	else if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Response->GetContentAsString()), All) || !All || !All->TryGetStringField(TEXT("tag_name"), Tag)) Its = TEXT("GitHub's answer has no version");
	else Found(Tag);
}

void FStageUpdate::Found(const FString& Tag)
{
	std::array<int, 3> N{};
	Newest.Reset();
	if (!Stage::ReadVersion(TCHAR_TO_UTF8(*FStageData::Version()), N)) Its = TEXT("this app has no version number to compare");
	else if (!Stage::IsNewer(TCHAR_TO_UTF8(*Tag), TCHAR_TO_UTF8(*FStageData::Version()))) Its = TEXT("this is the newest version");
	else if (Stage::ReadVersion(TCHAR_TO_UTF8(*Tag), N)) // only the numbers, whatever else stands there
	{
		Newest = FString::Printf(TEXT("%d.%d.%d"), N[0], N[1], N[2]);
		Its = Newest + TEXT(" is available");
	}
}

void FStageUpdate::Open(const FString& Address) { FPlatformProcess::LaunchURL(*Address, nullptr, nullptr); }
