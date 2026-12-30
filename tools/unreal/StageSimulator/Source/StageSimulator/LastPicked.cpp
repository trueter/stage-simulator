#include "LastPicked.h"

#include "CoreGlobals.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Parse.h"
#include "StagePlace.h"

static const TCHAR* const PickedSection = TEXT("LastPicked"); // in GameUserSettings.ini, beside the size of the window

/** Names that mean something else at another stage are kept apart. Those of the stage that the app belongs to stay where they always were. */
static FString SectionOf(const TCHAR* What)
{
	if (const FStagePlace* Here = FStagePlace::Here())
		for (const TCHAR* Own : {FLastPicked::View, FLastPicked::Demo, FLastPicked::ViewStars, FLastPicked::DemoStars, FLastPicked::HiddenParts})
			if (FCString::Strcmp(What, Own) == 0) return FString(PickedSection) + TEXT(".") + Here->Id;
	return PickedSection;
}

bool FLastPicked::IsATest()
{
	for (const TCHAR* Test : {TEXT("StageTest"), TEXT("StageDay"), TEXT("StagePlanTest")})
		if (FParse::Param(FCommandLine::Get(), Test)) return true;
	return false;
}

FString FLastPicked::Read(const TCHAR* What)
{
	FString Value;
	if (GConfig && !IsATest()) GConfig->GetString(*SectionOf(What), What, Value, GGameUserSettingsIni);
	return Value;
}

void FLastPicked::Keep(const TCHAR* What, const FString& Value)
{
	if (!GConfig || IsATest() || Read(What) == Value) return;
	GConfig->SetString(*SectionOf(What), What, *Value, GGameUserSettingsIni);
	GConfig->Flush(false, GGameUserSettingsIni);
}

void FLastPicked::Forget()
{
	if (!GConfig || IsATest()) return;
	GConfig->EmptySection(PickedSection, GGameUserSettingsIni);
	for (const FStagePlace& One : FStagePlace::All()) GConfig->EmptySection(*(FString(PickedSection) + TEXT(".") + One.Id), GGameUserSettingsIni);
	GConfig->Flush(false, GGameUserSettingsIni);
}
