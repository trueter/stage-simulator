// Draws the spots of light that two mirror balls throw round the stage, and the light of the candles, in one step for the whole picture.
#pragma once

#include "CoreMinimal.h"
#include "SceneViewExtension.h"

/** What balls and candles give now. Places are in centimetres. */
struct FSparkleNow
{
	FVector Balls[2] = {FVector::ZeroVector, FVector::ZeroVector};
	FVector3f Spots = FVector3f::ZeroVector; // the light of a spot on something white
	float Spin = 0;
	FVector3f Flame = FVector3f::ZeroVector; // candela
};

class STAGELIGHT_API FSparklePass : public FWorldSceneViewExtension
{
public:
	static constexpr int32 MostCandles = 8;

	FSparklePass(const FAutoRegister& Register, UWorld* World, const TArray<FVector>& InCandles) : FWorldSceneViewExtension(Register, World), Candles(InCandles) {}

	void Show(const FSparkleNow& InNow);

	virtual void SetupViewFamily(FSceneViewFamily& Family) override {}
	virtual void SetupView(FSceneViewFamily& Family, FSceneView& View) override {}
	virtual void BeginRenderViewFamily(FSceneViewFamily& Family) override {}
	virtual void PostRenderBasePassDeferred_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View, const FRenderTargetBindingSlots& Targets, TRDGUniformBufferRef<FSceneTextureUniformParameters> SceneTextures) override;

private:
	const TArray<FVector> Candles; // they never move
	FSparkleNow Now;               // belongs to the render thread
};
