// Meshes that a material bends, such as the people and the sandworms: one shape, drawn once for each of those who have it. The material finds its numbers in a table, a picture with a row for each of them.
// Below the rows of now are those of the frame before. From both, Unreal knows how every corner has moved, or it would smear them.
#pragma once

#include "CoreMinimal.h"
#include <vector>

class AActor;
class UInstancedStaticMeshComponent;
class UMaterialInterface;
class UStaticMesh;
class UTexture2D;

/** Cells: so many in a row, with four numbers each. */
UTexture2D* MakeTable(int32 Cells, int32 Rows, const TCHAR* Name);
void SendTable(UTexture2D* Table, const std::vector<float>& Now, const std::vector<float>& Before);

/** Nobody has it yet. The material takes every corner to where somebody is, so Unreal must not think that the shape is where it was made. Below and Above: the corners of the box in which it can be, in centimetres. */
UInstancedStaticMeshComponent* MakeMoved(AActor* Owner, UStaticMesh* Shape, UMaterialInterface* Skin, const FVector& Below, const FVector& Above);
/** The shadow of a shape from MakeMoved: what the sun or the moon draws of it, and nobody else. MakeMoved gives none, because then every light on the stage that throws shadows would draw all of it in all six directions, in every frame. That took a Mac 2 ms for the people. */
UInstancedStaticMeshComponent* MakeShade(AActor* Owner, UStaticMesh* Shape, UMaterialInterface* Skin);
/** Draws a shape once for each of these rows of the table. */
void DrawFor(UInstancedStaticMeshComponent* Shape, const TArray<int32>& Who);
