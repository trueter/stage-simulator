#include "MadeMesh.h"

#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "MeshDescription.h"
#include "StaticMeshAttributes.h"

static const FName MadeSlot(TEXT("Made"));

TSharedPtr<FMeshDescription> ShapeOf(const TArray<FMadeCorner>& Corners, const TArray<int32>& Order)
{
	if (Corners.IsEmpty() || Order.IsEmpty()) return nullptr;
	constexpr int32 Mores = UE_ARRAY_COUNT(FMadeCorner::More);
	const TSharedPtr<FMeshDescription> Made = MakeShared<FMeshDescription>();
	FMeshDescription& Shape = *Made;
	FStaticMeshAttributes About(Shape);
	About.Register();
	Shape.ReserveNewVertices(Corners.Num());
	Shape.ReserveNewVertexInstances(Corners.Num());
	Shape.ReserveNewTriangles(Order.Num() / 3);
	const FPolygonGroupID Group = Shape.CreatePolygonGroup();
	About.GetPolygonGroupMaterialSlotNames()[Group] = MadeSlot;
	const auto Places = About.GetVertexPositions();
	const auto Facing = About.GetVertexInstanceNormals();
	const auto Along = About.GetVertexInstanceTangents();
	const auto Signs = About.GetVertexInstanceBinormalSigns();
	auto Numbers = About.GetVertexInstanceUVs();
	Numbers.SetNumChannels(Mores);
	TArray<FVertexInstanceID> All;
	All.Reserve(Corners.Num());
	for (const FMadeCorner& C : Corners)
	{
		const FVertexID Point = Shape.CreateVertex();
		Places[Point] = C.At;
		const FVertexInstanceID Corner = Shape.CreateVertexInstance(Point);
		Facing[Corner] = C.Face;
		Along[Corner] = FVector3f::CrossProduct(FMath::Abs(C.Face.Y) < .9f ? FVector3f(0, 1, 0) : FVector3f(1, 0, 0), C.Face).GetSafeNormal(); // any direction across it. Nothing here has bumps
		Signs[Corner] = 1;
		for (int32 I = 0; I < Mores; I++) Numbers.Set(Corner, I, C.More[I]);
		All.Add(Corner);
	}
	TArray<FVertexInstanceID> Three;
	for (int32 I = 0; I + 2 < Order.Num(); I += 3)
	{
		Three.Reset();
		for (int32 J = 0; J < 3; J++)
		{
			if (!All.IsValidIndex(Order[I + J])) return nullptr;
			Three.Add(All[Order[I + J]]);
		}
		Shape.CreateTriangle(Group, Three);
	}
	return Made;
}

UStaticMesh* MakeMesh(UObject* Owner, UMaterialInterface* Skin, const TSharedPtr<FMeshDescription>& Shape)
{
	if (!Shape) return nullptr;
	UStaticMesh* Mesh = NewObject<UStaticMesh>(Owner);
	FStaticMaterial Its;
	Its.MaterialInterface = Skin;
	Its.MaterialSlotName = MadeSlot;
	Mesh->GetStaticMaterials().Add(Its);
	UStaticMesh::FBuildMeshDescriptionsParams How;
	How.bFastBuild = true; // the only way outside the editor
	How.bMarkPackageDirty = false;
	How.bCommitMeshDescription = false;
	How.bBuildSimpleCollision = false;
	return Mesh->BuildFromMeshDescriptions({Shape.Get()}, How) ? Mesh : nullptr;
}

UStaticMesh* MakeMesh(UObject* Owner, UMaterialInterface* Skin, const TArray<FMadeCorner>& Corners, const TArray<int32>& Order) { return MakeMesh(Owner, Skin, ShapeOf(Corners, Order)); }
