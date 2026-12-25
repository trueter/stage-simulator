// Draws the spots of light that two mirror balls throw round the stage, in one step for the whole picture.
#pragma once

#include "CoreMinimal.h"
#include "SceneViewExtension.h"

/** What the balls throw now. */
struct FMirrorNow
{
	FVector Balls[2] = {FVector::ZeroVector, FVector::ZeroVector}; // centimetres
	FVector3f Light = FVector3f::ZeroVector;                       // of a spot on something white
	float Spin = 0;
};

class STAGELIGHT_API FMirrorPass : public FWorldSceneViewExtension
{
public:
	FMirrorPass(const FAutoRegister& Register, UWorld* World) : FWorldSceneViewExtension(Register, World) {}

	void Show(const FMirrorNow& InNow);

	virtual void SetupViewFamily(FSceneViewFamily& Family) override {}
	virtual void SetupView(FSceneViewFamily& Family, FSceneView& View) override {}
	virtual void BeginRenderViewFamily(FSceneViewFamily& Family) override {}
	virtual void PostRenderBasePassDeferred_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View, const FRenderTargetBindingSlots& Targets, TRDGUniformBufferRef<FSceneTextureUniformParameters> SceneTextures) override;

private:
	FMirrorNow Now; // belongs to the render thread
};
