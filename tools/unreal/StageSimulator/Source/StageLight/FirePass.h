// Draws the fire: four symbols in the sky, the flames of the heart on the playa, and its sparks.
#pragma once

#include "CoreMinimal.h"
#include "SceneViewExtension.h"

class FTexture;
class UTexture2D;

/** What never changes, from fire.ts. Places are in metres as on the page. */
struct FFireStock
{
	static constexpr int32 Symbols = 4;
	FVector4f Symbol[Symbols];                 // the direction to its middle, and half its height, one metre away
	float Tall[Symbols] = {};                  // how far its flames reach
	FVector4f Shapes = FVector4f(1, 1, 0, 1);  // how to read their picture
	FVector3f Place = FVector3f::ZeroVector;   // the middle of the heart on the ground
	float High = 0, Size = 0;
};

struct FFireNow
{
	bool bSky = false, bHeart = false;
	float Time = 0; // seconds, 0 to 600
	float Unit = 0; // candela for one unit of the page's light
};

class STAGELIGHT_API FFirePass : public FWorldSceneViewExtension
{
public:
	FFirePass(const FAutoRegister& Register, UWorld* World, const FFireStock& InStock) : FWorldSceneViewExtension(Register, World), Stock(InStock) {}

	void Show(const FFireNow& InNow, const UTexture2D* InNoise, const UTexture2D* InShapes);

	virtual void SetupViewFamily(FSceneViewFamily& Family) override {}
	virtual void SetupView(FSceneViewFamily& Family, FSceneView& View) override {}
	virtual void BeginRenderViewFamily(FSceneViewFamily& Family) override {}
	virtual void PrePostProcessPass_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View, const FPostProcessingInputs& Inputs) override;

private:
	const FFireStock Stock;
	FFireNow Now; // all this belongs to the render thread
	const FTexture* Noise = nullptr;
	const FTexture* Shapes = nullptr;
};
