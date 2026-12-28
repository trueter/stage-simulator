#include "OldSettings.h"

#include "CoreGlobals.h"
#include "HAL/FileManager.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Paths.h"

/** Where the same file was under the old name. Empty if it was not in the folder of the project. */
static FString OldPlace(const FString& File)
{
	const FString Now = FPaths::ConvertRelativePathToFull(File), Before = Now.Replace(TEXT("/StageSimulator/Saved/"), TEXT("/StageApp/Saved/"), ESearchCase::CaseSensitive);
	return Before == Now ? FString() : Before;
}

/** Only if the new app has none of its own yet. The old one stays where it is. */
static bool IsToTake(const FString& File, const FString& Old)
{
	IFileManager& Files = IFileManager::Get();
	return !Old.IsEmpty() && !Files.FileExists(*File) && Files.FileExists(*Old);
}

void Stage::TakeOldSettings()
{
	if (GIsEditor || IsRunningCommandlet() || !GConfig) return;
	const FString Plan = FPaths::ProjectSavedDir() / TEXT("Plan.txt"), OldPlan = OldPlace(Plan); // see PlanMode.cpp
	if (IsToTake(Plan, OldPlan))
	{
		IFileManager::Get().MakeDirectory(*FPaths::GetPath(Plan), true);
		IFileManager::Get().Copy(*Plan, *OldPlan);
	}
	const FString Mine = FConfigCacheIni::GetDestIniFilename(TEXT("GameUserSettings"), nullptr, *FPaths::GeneratedConfigDir()); // GGameUserSettingsIni is only a name, not a path
	const FString Old = OldPlace(Mine); // the size of the window, and what LastPicked keeps
	if (!IsToTake(Mine, Old)) return;
	GConfig->LoadFile(Old);
	TArray<FString> Sections;
	GConfig->GetSectionNames(Old, Sections);
	for (const FString& Section : Sections) // Unreal has read its own file already, so each value goes into what it has read
	{
		TArray<FString> Lines;
		GConfig->GetSection(*Section, Lines, Old);
		for (const FString& Line : Lines)
		{
			FString Name, Rest, Value;
			if (Line.Split(TEXT("="), &Name, &Rest) && GConfig->GetString(*Section, *Name, Value, Old)) GConfig->SetString(*Section, *Name, *Value, GGameUserSettingsIni);
		}
	}
	GConfig->UnloadFile(Old);
	GConfig->Flush(false, GGameUserSettingsIni);
}
