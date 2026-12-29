#include "StageParts.h"

#include "LastPicked.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"

void FStageParts::Begin(UWorld* World, const TArray<FStagePart>& InParts)
{
	TMap<FString, int32> Of;
	for (const FStagePart& One : InParts)
	{
		for (const FString& Mesh : One.Meshes) Of.Add(Mesh, All.Num());
		FPart& Mine = All.AddDefaulted_GetRef();
		Mine.Name = One.Name;
		Mine.Group = One.Group;
	}
	for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
	{
		const UStaticMesh* Mesh = It->GetStaticMeshComponent()->GetStaticMesh();
		if (!Mesh) continue;
		FString Its = Mesh->GetName(); // tent_roof_216, see page.ts
		int32 Last = INDEX_NONE;
		if (Its.FindLastChar(TEXT('_'), Last)) Its.LeftInline(Last);
		if (const int32* Found = Of.Find(Its)) All[*Found].Its.Add(*It);
	}
	TArray<FString> Before;
	FLastPicked::Read(FLastPicked::HiddenParts).ParseIntoArray(Before, TEXT("|"));
	for (const FString& Name : Before) Set(Find(Name), true);
}

int32 FStageParts::Find(const FString& Wanted) const
{
	return All.IndexOfByPredicate([&Wanted](const FPart& One) { return One.Name.Equals(Wanted, ESearchCase::IgnoreCase); });
}

void FStageParts::Hide(int32 Number, bool bIt)
{
	if (!All.IsValidIndex(Number)) return;
	Set(Number, bIt);
	TArray<FString> Gone;
	for (int32 I = 0; I < All.Num(); I++)
		if (IsHiddenByHand(I)) Gone.Add(All[I].Name);
	FLastPicked::Keep(FLastPicked::HiddenParts, FString::Join(Gone, TEXT("|")));
}

void FStageParts::Set(int32 Number, bool bIt)
{
	if (!All.IsValidIndex(Number)) return;
	FPart& One = All[Number];
	One.bByView = false; // a hand has the last word
	if (One.bHidden == bIt) return;
	One.bHidden = bIt;
	Draw(One);
}

void FStageParts::Draw(const FPart& One)
{
	for (const TWeakObjectPtr<AActor>& Its : One.Its)
		if (Its.IsValid()) Its->SetActorHiddenInGame(One.bHidden || One.bGone);
}

void FStageParts::DoWithout(const TArray<FString>& Names)
{
	for (FPart& One : All)
	{
		const bool bWanted = Names.Contains(One.Name);
		if (One.bGone == bWanted) continue;
		One.bGone = bWanted;
		Draw(One);
	}
}

void FStageParts::HideForView(const TArray<FString>& Names)
{
	for (int32 I = 0; I < All.Num(); I++)
	{
		const bool bWanted = Names.Contains(All[I].Name);
		if (All[I].bHidden == bWanted || (All[I].bHidden && !All[I].bByView)) continue; // what a hand has hidden stays so
		Set(I, bWanted);
		All[I].bByView = bWanted;
	}
}
