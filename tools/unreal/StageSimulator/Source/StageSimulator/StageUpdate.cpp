#include "StageUpdate.h"

#include "Dom/JsonObject.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "HttpModule.h"
#include "Interfaces/IHttpResponse.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageData.h"
#include "Versions.h"

#define LOCTEXT_NAMESPACE "StageUpdate"

static constexpr double After = 3; // seconds after the start, which has enough to do
static const TCHAR* const Releases = TEXT("https://github.com/trueter/stage-simulator/releases/latest");
static const TCHAR* const Question = TEXT("https://api.github.com/repos/trueter/stage-simulator/releases/latest");

FString FStageUpdate::Page() { return Releases; }
FString FStageUpdate::File() // the names in tools/release/parts.ts
{
	if (PLATFORM_LINUX) return Page(); // a release has no file for Linux yet
	return FString(Releases) + (PLATFORM_MAC ? TEXT("/download/Stage-Simulator-Mac.zip") : TEXT("/download/Stage-Simulator-Windows.zip"));
}

FStageUpdate::~FStageUpdate()
{
	if (!Asking) return;
	Asking->OnProcessRequestComplete().Unbind();
	Asking->CancelRequest();
}

void FStageUpdate::Tick(bool bShowRuns)
{
	bQuiet = bShowRuns;
	Follow();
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
	if (!Updater)
	{
		FString From = TEXT("https://github.com/trueter/stage-simulator"); // -StageUpdates=<folder or address> takes them from elsewhere, to try it
		FParse::Value(FCommandLine::Get(), TEXT("StageUpdates="), From);
		const FString Library = FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("ThirdParty/Velopack") / (PLATFORM_MAC ? TEXT("velopack.dylib") : TEXT("velopack.dll")));
		Updater = MakeUnique<Stage::Updater>(TCHAR_TO_UTF8(*Library), TCHAR_TO_UTF8(*From));
	}
	if (CanReplace())
	{
		Updater->Check();
		return;
	}
	Its = TEXT("asking GitHub");
	Asking = FHttpModule::Get().CreateRequest();
	Asking->SetURL(Question);
	Asking->SetVerb(TEXT("GET"));
	Asking->SetHeader(TEXT("Accept"), TEXT("application/vnd.github+json"));
	Asking->SetHeader(TEXT("User-Agent"), TEXT("Stage-Simulator")); // Unreal's own would name the computer's system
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

/** Puts what the updater does into words. */
void FStageUpdate::Follow()
{
	using EStep = Stage::Updater::Step;
	if (!CanReplace()) return;
	Last = Updater->Now();
	const FString Version = UTF8_TO_TCHAR(Last.Version.c_str());
	if (Last.At != EStep::Nothing && Last.At != EStep::Checking) Newest = Version;
	switch (Last.At)
	{
	case EStep::Nothing: break;
	case EStep::Checking: Its = TEXT("asking GitHub"); break;
	case EStep::Newest: Its = TEXT("this is the newest version"); break;
	case EStep::Found: Its = FString::Printf(TEXT("%s is available, %.0f MB to load, %s"), *Version, Last.Bytes / 1e6, Last.bOnlyChanges ? TEXT("only what has changed") : TEXT("the whole app")); break;
	case EStep::Loading: Its = FString::Printf(TEXT("loading %s, %d%%"), *Version, Last.Percent); break;
	case EStep::Loaded: Its = Version + TEXT(" is loaded, and starts when the app restarts"); break;
	case EStep::Failed: Its = FString(TEXT("it did not work: ")) + UTF8_TO_TCHAR(Last.Problem.c_str()); break;
	}
}

TArray<FString> FStageUpdate::Words()
{
	TArray<FString> Out;
	FString Word;
	for (const TCHAR* Rest = FCommandLine::GetOriginal(); FParse::Token(Rest, Word, false);)
		if (Word.StartsWith(TEXT("-")) && Word != TEXT("-installed")) Out.Add(Word); // Unreal adds that one itself, and it would be one more each time
	return Out;
}

FString FStageUpdate::Go()
{
	using EStep = Stage::Updater::Step;
	if (Newest.IsEmpty()) return TEXT("There is no newer version, or nobody has asked yet");
	if (!CanReplace()) return TEXT("This app cannot replace itself. The status has the address of the download");
	if (bQuiet) return TEXT("Light data arrives, or somebody plays live. Not during a show");
	if (Last.At == EStep::Found || Last.At == EStep::Failed) Updater->Load();
	else if (Last.At == EStep::Loaded)
	{
		std::vector<std::string> Same; // the new one starts as this one did
		for (const FString& Word : Words()) Same.emplace_back(TCHAR_TO_UTF8(*Word));
		if (!Updater->Replace(MoveTemp(Same))) return UTF8_TO_TCHAR(Updater->Now().Problem.c_str());
		FPlatformMisc::RequestExit(false); // Velopack waits for that
	}
	return FString();
}

FText FStageUpdate::GoWords() const
{
	using EStep = Stage::Updater::Step;
	if (!CanReplace()) return LOCTEXT("Download", "Download");
	if (Last.At == EStep::Loading && Last.bOnlyChanges && Last.Percent >= 70) return LOCTEXT("Building", "Putting it together"); // the download is over, and Velopack gives no numbers for the rest
	if (Last.At == EStep::Loading) return FText::Format(LOCTEXT("Loading", "{0}%"), FText::AsNumber(Last.Percent));
	if (Last.At == EStep::Loaded) return LOCTEXT("Restart", "Restart now");
	if (Last.At == EStep::Failed) return LOCTEXT("Again", "Did not work. Try again");
	return FText::Format(LOCTEXT("Update", "Update ({0} MB)"), FText::AsNumber(FMath::Max(1, FMath::RoundToInt(Last.Bytes / 1e6))));
}

void FStageUpdate::Open(const FString& Address) { FPlatformProcess::LaunchURL(*Address, nullptr, nullptr); }

#undef LOCTEXT_NAMESPACE
