// Draws the laser: its beams or its sheet of light in the dust, and a spot wherever a beam lands.
#pragma once

#include "CoreMinimal.h"
#include "LaserBeams.h"
#include "SceneViewExtension.h"

/** What the laser does now. Places are in metres as on the page, see LaserBeams.h. */
struct FLaserNow
{
	std::vector<Stage::LaserBeam> Beams; // none: the laser is off
	FVector3f From = FVector3f::ZeroVector;
	bool bSheet = false;
	float Time = 0;
	float InDust = 0, OnThings = 0; // the light of a beam, and of a spot
};

class STAGELIGHT_API FLaserPass : public FWorldSceneViewExtension
{
public:
	FLaserPass(const FAutoRegister& Register, UWorld* World) : FWorldSceneViewExtension(Register, World) {}

	void Show(FLaserNow&& InNow);

	virtual void SetupViewFamily(FSceneViewFamily& Family) override {}
	virtual void SetupView(FSceneViewFamily& Family, FSceneView& View) override {}
	virtual void BeginRenderViewFamily(FSceneViewFamily& Family) override {}
	virtual void PrePostProcessPass_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View, const FPostProcessingInputs& Inputs) override;

private:
	FLaserNow Now; // belongs to the render thread
};
