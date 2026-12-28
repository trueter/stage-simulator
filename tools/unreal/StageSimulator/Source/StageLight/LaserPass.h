// Draws the laser: its beams or its sheet of light in the dust, a spot wherever a beam lands, and the glow of the haze round it.
#pragma once

#include "CoreMinimal.h"
#include "LaserBeams.h"
#include "SceneViewExtension.h"

class FTexture;
class UTexture2D;

/** What the laser does now. Places are in metres as on the page, see LaserBeams.h. */
struct FLaserNow
{
	std::vector<Stage::LaserBeam> Beams; // none: the laser is off
	FVector3f From = FVector3f::ZeroVector;
	bool bSheet = false;
	float Time = 0;
	float InDust = 0, OnThings = 0; // the light of a beam, and of a spot
	FVector3f Glow = FVector3f::ZeroVector; // and of the haze round the laser
};

class STAGELIGHT_API FLaserPass : public FWorldSceneViewExtension
{
public:
	FLaserPass(const FAutoRegister& Register, UWorld* World) : FWorldSceneViewExtension(Register, World) {}

	/** InNoise: the page's, in which the haze drifts. */
	void Show(FLaserNow&& InNow, const UTexture2D* InNoise);

	virtual void SetupViewFamily(FSceneViewFamily& Family) override {}
	virtual void SetupView(FSceneViewFamily& Family, FSceneView& View) override {}
	virtual void BeginRenderViewFamily(FSceneViewFamily& Family) override {}
	virtual void PrePostProcessPass_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View, const FPostProcessingInputs& Inputs) override;

private:
	FLaserNow Now; // both belong to the render thread
	const FTexture* Noise = nullptr;
};
