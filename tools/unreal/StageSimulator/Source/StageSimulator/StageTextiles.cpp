#include "StageTextiles.h"

#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialParameters.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

FString FStageTextiles::Begin(UWorld* World)
{
	FString Text;
	TArray<TSharedPtr<FJsonValue>> All;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/textiles.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All)) return TEXT("Data/textiles.json is missing or cannot be read");
	for (const TSharedPtr<FJsonValue>& V : All)
	{
		const TSharedPtr<FJsonObject> Its = V->AsObject();
		FPattern& One = Patterns.AddDefaulted_GetRef();
		One.Theme = Its->GetStringField(TEXT("theme"));
		One.Picture = Its->GetStringField(TEXT("picture"));
		for (const TSharedPtr<FJsonValue>& Mesh : Its->GetArrayField(TEXT("meshes"))) One.Meshes.Add(Mesh->AsString());
	}
	for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
	{
		UStaticMeshComponent* Part = It->GetStaticMeshComponent();
		if (!Part->GetStaticMesh()) continue;
		FString Name = Part->GetStaticMesh()->GetName(); // rug_front_1_216, see page.ts
		int32 Last = INDEX_NONE;
		if (Name.FindLastChar(TEXT('_'), Last)) Name.LeftInline(Last);
		if (Patterns.ContainsByPredicate([&Name](const FPattern& One) { return One.Meshes.Contains(Name); })) Pieces.Add({Name, Part, TStrongObjectPtr<UMaterialInterface>(Part->GetMaterial(0))});
	}
	return FString();
}

void FStageTextiles::Lay(const FString& Theme)
{
	for (const FPiece& Piece : Pieces)
	{
		UStaticMeshComponent* Part = Piece.Part.Get();
		UMaterialInterface* Skin = Piece.Wool.Get();
		if (!Part || !Skin) continue;
		const FPattern* Its = Patterns.FindByPredicate([&Theme, &Piece](const FPattern& One) { return One.Theme == Theme && One.Meshes.Contains(Piece.Name); });
		if (UTexture2D* Texture = Its ? LoadObject<UTexture2D>(nullptr, *FString::Printf(TEXT("/Game/Sky/%s.%s"), *Its->Picture, *Its->Picture)) : nullptr)
		{
			UMaterialInstanceDynamic* Dyed = UMaterialInstanceDynamic::Create(Skin, Part); // the same wool with another picture
			TArray<FMaterialParameterInfo> Slots;
			TArray<FGuid> Ids;
			Skin->GetAllTextureParameterInfo(Slots, Ids);
			for (const FMaterialParameterInfo& Slot : Slots) // as texture_of in Scripts/ground.py
				if (Slot.Name.ToString().Replace(TEXT(" "), TEXT("")).Replace(TEXT("_"), TEXT("")).Contains(TEXT("basecolor"))) Dyed->SetTextureParameterValueByInfo(Slot, Texture);
			Skin = Dyed;
		}
		Part->SetMaterial(0, Skin);
	}
}
