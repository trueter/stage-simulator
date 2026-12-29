#include "SkyPass.h"

#include "Engine/Texture2D.h"
#include "FXRenderingUtils.h"
#include "GlobalShader.h"
#include "PixelShaderUtils.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "RHIStaticStates.h"
#include "SceneView.h"
#include "ShaderParameterStruct.h"
#include "TextureResource.h"

static constexpr float PageHeight = 900; // pixels. Stars are as large as on a stage page of this height, whatever the size of the window

class FSkyPS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FSkyPS);
	SHADER_USE_PARAMETER_STRUCT(FSkyPS, FGlobalShader);

	BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceDepth)
		SHADER_PARAMETER_TEXTURE(Texture2D, SkyNoiseTexture)
		SHADER_PARAMETER_SAMPLER(SamplerState, SkyNoiseSampler)
		SHADER_PARAMETER_TEXTURE(Texture2D, SkyGalaxyTexture)
		SHADER_PARAMETER_SAMPLER(SamplerState, SkyGalaxySampler)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, SkyStars)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, SkyStarCells)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, SkyRanges)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float>, SkyOutline)
		SHADER_PARAMETER(int32, SkyStarCellCount)
		SHADER_PARAMETER(int32, SkyRangeFirst)
		SHADER_PARAMETER(int32, SkyRangeCount)
		SHADER_PARAMETER(float, SkyHighest)
		SHADER_PARAMETER(float, SkyGreen)
		SHADER_PARAMETER(float, SkySnow)
		SHADER_PARAMETER(FVector3f, SkyGalaxyX)
		SHADER_PARAMETER(FVector3f, SkyGalaxyY)
		SHADER_PARAMETER(FVector3f, SkyGalaxyZ)
		SHADER_PARAMETER(FVector2f, SkyNorth)
		SHADER_PARAMETER(FVector2f, SkyEast)
		SHADER_PARAMETER(FVector3f, SkyZenith)
		SHADER_PARAMETER(FVector3f, SkyNear)
		SHADER_PARAMETER(FVector3f, SkyFar)
		SHADER_PARAMETER(FVector3f, SkySun)
		SHADER_PARAMETER(FVector3f, SkySunDir)
		SHADER_PARAMETER(FVector3f, SkyMoonDir)
		SHADER_PARAMETER(FVector3f, SkyTurnX)
		SHADER_PARAMETER(FVector3f, SkyTurnY)
		SHADER_PARAMETER(FVector3f, SkyTurnZ)
		SHADER_PARAMETER(float, SkySunStrength)
		SHADER_PARAMETER(float, SkyClear)
		SHADER_PARAMETER(float, SkyNight)
		SHADER_PARAMETER(float, SkyMilky)
		SHADER_PARAMETER(float, SkyStarlight)
		SHADER_PARAMETER(float, SkyClouds)
		SHADER_PARAMETER(float, SkyDrift)
		SHADER_PARAMETER(float, SkyPixel)
		SHADER_PARAMETER(float, SkyStarPixel)
		SHADER_PARAMETER(float, SkyEye)
		SHADER_PARAMETER(float, SkyCandela)
		RENDER_TARGET_BINDING_SLOTS()
	END_SHADER_PARAMETER_STRUCT()

	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FSkyPS, "/Stage/Sky.usf", "MainPS", SF_Pixel);

static FVector3f Vector(const Stage::Three& V) { return FVector3f(V.X, V.Y, V.Z); }

/** Sent to the graphics chip once and then kept there. */
template <class T>
static FRDGBufferSRVRef Kept(FRDGBuilder& GraphBuilder, TRefCountPtr<FRDGPooledBuffer>& There, const TCHAR* Name, const TArray<T>& Data)
{
	if (There) return GraphBuilder.CreateSRV(GraphBuilder.RegisterExternalBuffer(There));
	const FRDGBufferRef Made = CreateStructuredBuffer(GraphBuilder, Name, sizeof(T), Data.Num(), Data.GetData(), uint64(sizeof(T)) * Data.Num());
	There = GraphBuilder.ConvertToExternalBuffer(Made);
	return GraphBuilder.CreateSRV(Made);
}

FSkyPass::FSkyPass(const FAutoRegister& Register, UWorld* World, FSkyStock&& InStock) : FWorldSceneViewExtension(Register, World), Stock(MoveTemp(InStock)) {}

void FSkyPass::Show(const FSkyNow& InNow, const UTexture2D* InNoise, const UTexture2D* InGalaxy)
{
	const FTexture *NewNoise = InNoise ? InNoise->GetResource() : nullptr, *NewGalaxy = InGalaxy ? InGalaxy->GetResource() : nullptr;
	ENQUEUE_RENDER_COMMAND(StageSkyNow)([Self = StaticCastSharedRef<FSkyPass>(AsShared()), InNow, NewNoise, NewGalaxy](FRHICommandListImmediate&)
	{
		Self->Now = InNow;
		Self->Noise = NewNoise;
		Self->Galaxy = NewGalaxy;
	});
}

/** Unreal has drawn all surfaces, and comes to the light and the haze next. */
void FSkyPass::PostRenderBasePassDeferred_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View, const FRenderTargetBindingSlots& Targets, TRDGUniformBufferRef<FSceneTextureUniformParameters> SceneTextures)
{
	const FRDGTextureRef Picture = Targets.Output[0].GetTexture(), Depth = Targets.DepthStencil.GetTexture();
	bShown = Picture && Depth && Noise && Galaxy && Noise->TextureRHI && Galaxy->TextureRHI;
	if (!bShown) return;

	const FIntRect Rect = UE::FXRenderingUtils::GetRawViewRectUnsafe(View);
	const float Steep = float(View.ViewMatrices.GetViewToClip().M[1][1]); // 1 / the tangent of half the angle from top to bottom
	const Stage::Hour& H = Now.Hour;

	FSkyPS::FParameters* Parameters = GraphBuilder.AllocParameters<FSkyPS::FParameters>();
	Parameters->View = View.ViewUniformBuffer;
	Parameters->SurfaceDepth = Depth;
	Parameters->SkyNoiseTexture = Noise->TextureRHI;
	Parameters->SkyNoiseSampler = TStaticSamplerState<SF_Trilinear, AM_Wrap, AM_Wrap>::GetRHI();
	Parameters->SkyGalaxyTexture = Galaxy->TextureRHI;
	Parameters->SkyGalaxySampler = TStaticSamplerState<SF_Bilinear, AM_Wrap, AM_Clamp>::GetRHI();
	Parameters->SkyStars = Kept(GraphBuilder, StarsThere, TEXT("Stage.SkyStars"), Stock.Stars);
	Parameters->SkyStarCells = Kept(GraphBuilder, CellsThere, TEXT("Stage.SkyStarCells"), Stock.StarCells);
	Parameters->SkyRanges = Kept(GraphBuilder, RangesThere, TEXT("Stage.SkyRanges"), Stock.Ranges);
	Parameters->SkyOutline = Kept(GraphBuilder, OutlineThere, TEXT("Stage.SkyOutline"), Stock.Outline);
	Parameters->SkyStarCellCount = Stock.StarCellCount;
	Parameters->SkyRangeFirst = Now.Place.First;
	Parameters->SkyRangeCount = Now.Place.Count;
	Parameters->SkyHighest = Now.Place.Highest;
	Parameters->SkyGreen = Now.Place.Green;
	Parameters->SkySnow = Now.Place.Snow;
	Parameters->SkyGalaxyX = Stock.Galaxy[0];
	Parameters->SkyGalaxyY = Stock.Galaxy[1];
	Parameters->SkyGalaxyZ = Stock.Galaxy[2];
	Parameters->SkyNorth = Stock.North;
	Parameters->SkyEast = Stock.East;
	Parameters->SkyZenith = Vector(H.Zenith);
	Parameters->SkyNear = Vector(H.Near);
	Parameters->SkyFar = Vector(H.Far);
	Parameters->SkySun = Vector(H.Sun);
	Parameters->SkySunDir = Vector(H.SunDir).GetSafeNormal();
	Parameters->SkyMoonDir = Vector(H.MoonDir).GetSafeNormal();
	Parameters->SkyTurnX = Vector(H.TurnX);
	Parameters->SkyTurnY = Vector(H.TurnY);
	Parameters->SkyTurnZ = Vector(H.TurnZ);
	Parameters->SkySunStrength = H.SunStrength;
	Parameters->SkyClear = H.Clear;
	Parameters->SkyNight = H.Night;
	Parameters->SkyMilky = H.Milky;
	Parameters->SkyStarlight = H.Stars;
	Parameters->SkyClouds = Now.Clouds;
	Parameters->SkyDrift = Now.Drift;
	Parameters->SkyPixel = 2 / (Steep * FMath::Max(Rect.Height(), 1));
	Parameters->SkyStarPixel = 2 / (Steep * PageHeight);
	Parameters->SkyEye = float(View.ViewMatrices.GetViewOrigin().Z / 100);
	Parameters->SkyCandela = Now.Candela;
	Parameters->RenderTargets[0] = FRenderTargetBinding(Picture, ERenderTargetLoadAction::ELoad);

	const TShaderMapRef<FSkyPS> Shader(GetGlobalShaderMap(View.GetFeatureLevel()));
	FPixelShaderUtils::AddFullscreenPass(GraphBuilder, GetGlobalShaderMap(View.GetFeatureLevel()), RDG_EVENT_NAME("StageSky"), Shader, Parameters, Rect, TStaticBlendState<CW_RGB>::GetRHI());
}
