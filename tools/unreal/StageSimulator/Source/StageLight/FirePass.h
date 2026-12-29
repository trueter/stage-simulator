// Draws the fire: four symbols and two lines of words in the sky, the flames of the heart on the playa, and its sparks.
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

/** Words that burn in the sky. */
struct FFireWords
{
	FVector4f At = FVector4f(0, 1, 0, 0); // the direction to their middle, and half their height, one metre away
	float Wide = 0;  // half their width in half heights. 0: no words
	float Tall = 0;  // how far their flames reach
	float Sung = 0;  // seconds since the line has begun
	float Gone = 0;  // from 0 to 1 they go out
};

struct FFireNow
{
	static constexpr int32 Lines = 2;
	bool bSky = false, bHeart = false;
	float Time = 0; // seconds, 0 to 600
	float Unit = 0; // candela for one unit of the page's light
	float SymbolsLit = 1; // from 0 to 1 they catch fire, from 1 to 2 they go out
	FFireWords Words[Lines];
	FVector4f WordsPicture = FVector4f(1, 1, 0, 1); // how to read their pictures: how many half heights they reach to the side and up, the least distance, and how much more white is
	float WordsLatest = 1; // seconds: white in the second number of the pictures
};

class STAGELIGHT_API FFirePass : public FWorldSceneViewExtension
{
public:
	FFirePass(const FAutoRegister& Register, UWorld* World, const FFireStock& InStock) : FWorldSceneViewExtension(Register, World), Stock(InStock) {}

	void Show(const FFireNow& InNow, const UTexture2D* InNoise, const UTexture2D* InShapes, const UTexture2D* const* InWords);

	virtual void SetupViewFamily(FSceneViewFamily& Family) override {}
	virtual void SetupView(FSceneViewFamily& Family, FSceneView& View) override {}
	virtual void BeginRenderViewFamily(FSceneViewFamily& Family) override {}
	virtual void PrePostProcessPass_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View, const FPostProcessingInputs& Inputs) override;

private:
	const FFireStock Stock;
	FFireNow Now; // all this belongs to the render thread
	const FTexture* Noise = nullptr;
	const FTexture* Shapes = nullptr;
	const FTexture* Words[FFireNow::Lines] = {};
};
