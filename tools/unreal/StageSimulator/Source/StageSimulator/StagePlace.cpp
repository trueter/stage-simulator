#include "StagePlace.h"

#include "Dom/JsonObject.h"
#include "Engine/World.h"
#include "HAL/PlatformTime.h"
#include "Kismet/GameplayStatics.h"
#include "LastPicked.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

static constexpr double AnswersFirst = .4; // seconds
static const TCHAR* const HomeLevel = TEXT("/Game/Show"), * const HomeName = TEXT("Why Not");

static int32 PlaceNow = INDEX_NONE;
static int32 LevelsSoFar = 0;
static bool bPlacesOpen = false;
static FString NextLevel; // empty if the app stays
static double LeavesAt = 0;

const TArray<FStagePlace>& FStagePlace::All()
{
	static const TArray<FStagePlace> Places = []
	{
		TArray<FStagePlace> Out;
		FString Text;
		TSharedPtr<FJsonObject> Its;
		const TArray<TSharedPtr<FJsonValue>>* List = nullptr;
		if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/places.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Its) || !Its || !Its->TryGetArrayField(TEXT("places"), List)) return Out;
		for (const TSharedPtr<FJsonValue>& V : *List)
		{
			const TSharedPtr<FJsonObject> One = V->AsObject();
			FStagePlace& Place = Out.AddDefaulted_GetRef();
			Place.Id = One->GetStringField(TEXT("id"));
			Place.Name = One->GetStringField(TEXT("name"));
			Place.About = One->GetStringField(TEXT("about"));
			Place.Level = One->GetStringField(TEXT("level"));
			Place.Folder = One->GetStringField(TEXT("folder"));
			Place.Picture = One->GetStringField(TEXT("picture"));
			Place.Wide = float(One->GetNumberField(TEXT("wide")));
			Place.bDrums = One->GetBoolField(TEXT("drums"));
		}
		return Out;
	}();
	return Places;
}

const FStagePlace* FStagePlace::Here() { return All().IsValidIndex(PlaceNow) ? &All()[PlaceNow] : nullptr; }

bool FStagePlace::AreOpen() { return bPlacesOpen; }

void FStagePlace::Open(bool bIt) { bPlacesOpen = bIt; }

FString FStagePlace::NameNow() { return Here() ? Here()->Name : FString(HomeName); }

FString FStagePlace::NameNext()
{
	const FStagePlace* To = All().FindByPredicate([](const FStagePlace& One) { return One.Level == NextLevel; });
	return To ? To->Name : FString(HomeName);
}

const FStagePlace* FStagePlace::Find(const FString& Name)
{
	return All().FindByPredicate([&Name](const FStagePlace& One) { return One.Id.Equals(Name, ESearchCase::IgnoreCase) || One.Name.Equals(Name, ESearchCase::IgnoreCase); });
}

FString FStagePlace::File(const TCHAR* Name)
{
	const FString Folder = FPaths::ProjectContentDir() / TEXT("Data");
	return Here() ? Folder / Here()->Folder / Name : Folder / Name;
}

void FStagePlace::Enter(const UWorld* World)
{
	LevelsSoFar++;
	NextLevel.Empty();
	const FString Map = UGameplayStatics::GetCurrentLevelName(World, true);
	PlaceNow = All().IndexOfByPredicate([&Map](const FStagePlace& One) { return FPackageName::GetShortName(One.Level) == Map; });
	if (Here()) Open(true); // also for an agent or a start with -StagePlace: whoever has been there finds the way back
}

void FStagePlace::Go(const FStagePlace* To)
{
	if (To == Here() || IsLeaving()) return;
	if (To) FLastPicked::Keep(FLastPicked::Theme, FString()); // one at a time under Fun, as on the page: whoever comes back finds the planned stage
	NextLevel = To ? To->Level : FString(HomeLevel);
	LeavesAt = FPlatformTime::Seconds() + AnswersFirst;
}

bool FStagePlace::IsLeaving() { return !NextLevel.IsEmpty(); }

void FStagePlace::Tick(UWorld* World)
{
	if (!IsLeaving() || LeavesAt <= 0 || FPlatformTime::Seconds() < LeavesAt) return;
	LeavesAt = 0; // once only. The engine opens it after this frame
	UGameplayStatics::OpenLevel(World, FName(*NextLevel));
}

bool FStagePlace::GoAtStart(UWorld* World)
{
	FString Wanted;
	if (!IsFirstLevel() || !FParse::Value(FCommandLine::Get(), TEXT("StagePlace="), Wanted)) return false;
	const FStagePlace* To = Find(Wanted);
	if (!To || To == Here()) return false;
	NextLevel = To->Level;
	LeavesAt = 0;
	UGameplayStatics::OpenLevel(World, FName(*NextLevel));
	return true;
}

bool FStagePlace::IsFirstLevel() { return LevelsSoFar <= 1; }
