// The carpets and seats on the stage, which have other patterns with some themes. The page draws those, see plain.ts, and Scripts/ground.py makes textures of them.
#pragma once

#include "CoreMinimal.h"
#include "Materials/MaterialInterface.h"
#include "UObject/StrongObjectPtr.h"

class UStaticMeshComponent;
class UWorld;

class FStageTextiles
{
public:
	/** Has to be called when the level is there. Empty if it worked, otherwise what went wrong. */
	FString Begin(UWorld* World);
	/** The patterns of a theme, or those that the stage has without one. */
	void Lay(const FString& Theme);

private:
	/** A pattern of a theme: its texture, and the meshes in the level that get it. */
	struct FPattern
	{
		FString Theme, Picture;
		TArray<FString> Meshes;
	};
	/** A carpet or a seat in the level, and what it is made of without a theme. */
	struct FPiece
	{
		FString Name;
		TWeakObjectPtr<UStaticMeshComponent> Part;
		TStrongObjectPtr<UMaterialInterface> Wool;
	};
	TArray<FPattern> Patterns;
	TArray<FPiece> Pieces;
};
