// The light of all LEDs in one drawing step, instead of one step for every light.
#pragma once

#include "CoreMinimal.h"
#include "LedGrid.h"
#include "RenderGraphResources.h"
#include "SceneViewExtension.h"

#include <atomic>

struct FLedPlace
{
	FVector At = FVector::ZeroVector; // centimetres
	float Reach = 0, Size = 0;
};

class STAGELIGHT_API FLedLight : public FWorldSceneViewExtension
{
public:
	/** Unreal's own lights for the same LEDs have to be on this lighting channel, besides the normal one. While the shader is on it takes over from them. */
	static constexpr int32 Channel = 2;

	FLedLight(const FAutoRegister& Register, UWorld* World, const TArray<FLedPlace>& Places);

	static bool IsOn();
	static void TurnOn(bool bOn);

	/** What every light gives now, in the order of the places: red, green and blue in candela. */
	void Show(const TArray<FVector3f>& Candela);

	/** One line about the last picture, for the result of a test. */
	FString About() const;

	virtual void SetupViewFamily(FSceneViewFamily& Family) override {}
	virtual void SetupView(FSceneViewFamily& Family, FSceneView& View) override {}
	virtual void BeginRenderViewFamily(FSceneViewFamily& Family) override {}
	virtual void PostRenderBasePassDeferred_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View, const FRenderTargetBindingSlots& Targets, TRDGUniformBufferRef<FSceneTextureUniformParameters> SceneTextures) override;

private:
	Stage::Grid Grid;
	TArray<FVector4f> Lights;                                // as LedPlaces in LedLight.ush
	TArray<float> Sizes;
	TArray<FVector4f> Colours;                               // as LedColours. Belongs to the render thread
	TRefCountPtr<FRDGPooledBuffer> LightsThere, CellsThere;  // the same on the graphics chip, kept from picture to picture
	enum class EState { Off, NoSurfaces, On };
	std::atomic<EState> State{EState::Off};
	std::atomic<int32> Hidden{0};
};
