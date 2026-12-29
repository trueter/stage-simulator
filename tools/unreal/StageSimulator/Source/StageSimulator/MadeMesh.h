// Meshes that the app makes by itself from numbers, when it starts.
#pragma once

#include "CoreMinimal.h"

class UMaterialInterface;
class UStaticMesh;
struct FMeshDescription;

struct FMadeCorner
{
	FVector3f At;   // centimetres
	FVector3f Face; // the direction that it faces, 1 long
	FVector2f More[2] = {FVector2f(0, 0), FVector2f(0, 0)}; // numbers for the material, where other meshes have their place on a texture. As the colour of a corner they would be rounded
};

/** Order: three corners for each triangle, counter-clockwise as somebody in front of it sees them. Nothing if it does not work. */
UStaticMesh* MakeMesh(UObject* Owner, UMaterialInterface* Skin, const TArray<FMadeCorner>& Corners, const TArray<int32>& Order);

/** The first half of that, which may run beside the picture. */
TSharedPtr<FMeshDescription> ShapeOf(const TArray<FMadeCorner>& Corners, const TArray<int32>& Order);
/** The second half. Only Unreal's main thread may do it. */
UStaticMesh* MakeMesh(UObject* Owner, UMaterialInterface* Skin, const TSharedPtr<FMeshDescription>& Shape);
