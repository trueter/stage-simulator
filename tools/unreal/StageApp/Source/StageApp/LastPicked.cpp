#include "LastPicked.h"

#include "CoreGlobals.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Parse.h"

static const TCHAR* const PickedSection = TEXT("LastPicked"); // in GameUserSettings.ini, beside the size of the window

bool FLastPicked::IsATest()
{
	for (const TCHAR* Test : {TEXT("StageTest"), TEXT("StageDay"), TEXT("StagePlanTest")})
		if (FParse::Param(FCommandLine::Get(), Test)) return true;
	return false;
}

FString FLastPicked::Read(const TCHAR* What)
{
	FString Value;
	if (GConfig && !IsATest()) GConfig->GetString(PickedSection, What, Value, GGameUserSettingsIni);
	return Value;
}

void FLastPicked::Keep(const TCHAR* What, const FString& Value)
{
	if (!GConfig || IsATest() || Read(What) == Value) return;
	GConfig->SetString(PickedSection, What, *Value, GGameUserSettingsIni);
	GConfig->Flush(false, GGameUserSettingsIni);
}

void FLastPicked::Forget()
{
	if (!GConfig || IsATest()) return;
	GConfig->EmptySection(PickedSection, GGameUserSettingsIni);
	GConfig->Flush(false, GGameUserSettingsIni);
}
