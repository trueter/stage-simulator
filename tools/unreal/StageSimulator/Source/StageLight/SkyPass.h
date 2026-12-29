// Draws the sky of the stage page, with its mountains, behind everything.
#pragma once

#include "CoreMinimal.h"
#include "RenderGraphResources.h"
#include "SceneViewExtension.h"
#include "SkyHours.h"

#include <atomic>

class UTexture2D;

/** What stays the same all day. sky.ts has worked it out, and Shaders/Sky.ush says what each number means. */
struct FSkyStock
{
	TArray<FVector4f> Stars, Ranges;
	TArray<uint32> StarCells;
	TArray<float> Outline;
	int32 StarCellCount = 0;
	float Highest = 0;
	FVector3f Galaxy[3];
	FVector2f North, East;
};

/** What the sky looks like now. */
struct FSkyNow
{
	Stage::Hour Hour;
	float Candela = 10;
	float Clouds = 0, Drift = 0;
};

class STAGELIGHT_API FSkyPass : public FWorldSceneViewExtension
{
public:
	FSkyPass(const FAutoRegister& Register, UWorld* World, FSkyStock&& Stock);

	/** The textures have to stay alive as long as this does. */
	void Show(const FSkyNow& Now, const UTexture2D* Noise, const UTexture2D* Galaxy);

	/** Whether the last picture had this sky. */
	bool IsShown() const { return bShown; }

	virtual void SetupViewFamily(FSceneViewFamily& Family) override {}
	virtual void SetupView(FSceneViewFamily& Family, FSceneView& View) override {}
	virtual void BeginRenderViewFamily(FSceneViewFamily& Family) override {}
	virtual void PostRenderBasePassDeferred_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View, const FRenderTargetBindingSlots& Targets, TRDGUniformBufferRef<FSceneTextureUniformParameters> SceneTextures) override;

private:
	FSkyStock Stock;
	// These belong to the render thread
	FSkyNow Now;
	const FTexture *Noise = nullptr, *Galaxy = nullptr;
	TRefCountPtr<FRDGPooledBuffer> StarsThere, CellsThere, RangesThere, OutlineThere;
	std::atomic<bool> bShown{false};
};
