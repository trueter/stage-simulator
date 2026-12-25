#include "MovedMesh.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInterface.h"

UTexture2D* MakeTable(int32 Cells, int32 Rows, const TCHAR* Name)
{
	UTexture2D* Table = UTexture2D::CreateTransient(Cells, Rows * 2, PF_A32B32G32R32F, Name);
	Table->SRGB = false;
	Table->Filter = TF_Nearest;
	Table->UpdateResource();
	return Table;
}

void SendTable(UTexture2D* Table, const std::vector<float>& Now, const std::vector<float>& Before)
{
	const uint32 Wide = uint32(Table->GetSizeX()), High = uint32(Table->GetSizeY());
	constexpr uint32 Cell = 4 * sizeof(float);
	const size_t Half = Now.size() * sizeof(float);
	if (Before.size() != Now.size() || Half * 2 != size_t(Wide) * High * Cell) return;
	uint8* Bytes = static_cast<uint8*>(FMemory::Malloc(Half * 2));
	FMemory::Memcpy(Bytes, Now.data(), Half);
	FMemory::Memcpy(Bytes + Half, Before.data(), Half);
	FUpdateTextureRegion2D* Region = new FUpdateTextureRegion2D(0, 0, 0, 0, Wide, High);
	Table->UpdateTextureRegions(0, 1, Region, Wide * Cell, Cell, Bytes, [](uint8* Old, const FUpdateTextureRegion2D* R)
	{
		FMemory::Free(Old);
		delete R;
	});
}

static UInstancedStaticMeshComponent* AddMoved(AActor* Owner, UStaticMesh* Shape, UMaterialInterface* Skin, bool bShade)
{
	UInstancedStaticMeshComponent* Out = NewObject<UInstancedStaticMeshComponent>(Owner);
	Out->SetMobility(EComponentMobility::Movable);
	Out->SetupAttachment(Owner->GetRootComponent());
	Out->SetStaticMesh(Shape);
	Out->SetMaterial(0, Skin);
	Out->SetNumCustomDataFloats(1);
	Out->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Out->SetCastShadow(bShade);
	Out->bAffectDynamicIndirectLighting = false; // Lumen would see all of them where the shape was made, in the middle of the stage
	Out->bAffectDistanceFieldLighting = false;
	if (bShade)
	{
		Out->SetRenderInMainPass(false);
		Out->SetRenderInDepthPass(false);
		Out->SetLightingChannels(false, true, false); // StageSky puts the sun on it. The lights of the stage are not, so they do not see it
	}
	Out->RegisterComponent();
	return Out;
}

UInstancedStaticMeshComponent* MakeMoved(AActor* Owner, UStaticMesh* Shape, UMaterialInterface* Skin, const FVector& Below, const FVector& Above)
{
	Shape->SetPositiveBoundsExtension(Above);
	Shape->SetNegativeBoundsExtension(-Below);
	Shape->CalculateExtendedBounds();
	return AddMoved(Owner, Shape, Skin, false);
}

UInstancedStaticMeshComponent* MakeShade(AActor* Owner, UStaticMesh* Shape, UMaterialInterface* Skin) { return AddMoved(Owner, Shape, Skin, true); }

void DrawFor(UInstancedStaticMeshComponent* Shape, const TArray<int32>& Who)
{
	Shape->ClearInstances();
	if (Who.IsEmpty()) return;
	TArray<FTransform> Places;
	Places.Init(FTransform::Identity, Who.Num());
	Shape->AddInstances(Places, false, false, false);
	for (int32 I = 0; I < Who.Num(); I++) Shape->SetCustomDataValue(I, 0, float(Who[I]), I + 1 == Who.Num());
}
