#include "LaserPass.h"

#include "CommonRenderResources.h"
#include "Engine/Texture2D.h"
#include "FXRenderingUtils.h"
#include "GlobalShader.h"
#include "HAL/IConsoleManager.h"
#include "PipelineStateCache.h"
#include "PostProcess/PostProcessInputs.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "RenderUtils.h"
#include "RHIStaticStates.h"
#include "SceneTexturesConfig.h"
#include "SceneView.h"
#include "ShaderParameterStruct.h"
#include "TextureResource.h"

static constexpr float PageRows = 900; // a beam is never thinner than some lines of a window as high as that

static TAutoConsoleVariable<int32> LaserGlows(TEXT("stage.LaserGlow"), 1, TEXT("0 leaves out the glow of the haze round the laser, to find out what it costs."), ECVF_RenderThreadSafe);

BEGIN_SHADER_PARAMETER_STRUCT(FLaserParameters, )
	SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
	SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceDepth)
	SHADER_PARAMETER_ARRAY(FVector4f, LaserEnds, [Stage::MostBeams])
	SHADER_PARAMETER_ARRAY(FVector4f, LaserColours, [Stage::MostBeams])
	SHADER_PARAMETER(FVector3f, LaserFrom)
	SHADER_PARAMETER(FVector3f, LaserEye)
	SHADER_PARAMETER(int32, LaserCount)
	SHADER_PARAMETER(int32, LaserIsSheet)
	SHADER_PARAMETER(float, LaserRows)
	SHADER_PARAMETER(float, LaserAspect)
	SHADER_PARAMETER(float, LaserTime)
	SHADER_PARAMETER(float, LaserInDust)
	SHADER_PARAMETER(float, LaserOnThings)
	SHADER_PARAMETER(FVector3f, LaserGlow)
	SHADER_PARAMETER_TEXTURE(Texture2D, LaserNoiseTexture)
	SHADER_PARAMETER_SAMPLER(SamplerState, LaserNoiseSampler)
	RENDER_TARGET_BINDING_SLOTS()
END_SHADER_PARAMETER_STRUCT()

class FLaserVS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FLaserVS);
	SHADER_USE_PARAMETER_STRUCT(FLaserVS, FGlobalShader);
	using FParameters = FLaserParameters;
	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FLaserVS, "/Stage/Laser.usf", "MainVS", SF_Vertex);

class FLaserPS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FLaserPS);
	SHADER_USE_PARAMETER_STRUCT(FLaserPS, FGlobalShader);
	using FParameters = FLaserParameters;
	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FLaserPS, "/Stage/Laser.usf", "MainPS", SF_Pixel);

class FLaserHazeVS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FLaserHazeVS);
	SHADER_USE_PARAMETER_STRUCT(FLaserHazeVS, FGlobalShader);
	using FParameters = FLaserParameters;
	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FLaserHazeVS, "/Stage/Laser.usf", "HazeVS", SF_Vertex);

class FLaserHazePS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FLaserHazePS);
	SHADER_USE_PARAMETER_STRUCT(FLaserHazePS, FGlobalShader);
	using FParameters = FLaserParameters;
	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FLaserHazePS, "/Stage/Laser.usf", "HazePS", SF_Pixel);

void FLaserPass::Show(FLaserNow&& InNow, const UTexture2D* InNoise)
{
	const FTexture* NewNoise = InNoise ? InNoise->GetResource() : nullptr;
	ENQUEUE_RENDER_COMMAND(StageLaserNow)([Self = StaticCastSharedRef<FLaserPass>(AsShared()), Its = MoveTemp(InNow), NewNoise](FRHICommandListImmediate&)
	{
		Self->Now = Its;
		Self->Noise = NewNoise;
	});
}

/** Adds what the two shaders draw to the picture. */
template <class FCorners, class FPixels>
static void AddLight(FRHICommandList& List, const TShaderMapRef<FCorners>& Corners, const TShaderMapRef<FPixels>& Pixels, const FLaserParameters& Parameters, uint32 Triangles)
{
	FGraphicsPipelineStateInitializer State;
	List.ApplyCachedRenderTargets(State);
	State.BlendState = TStaticBlendState<CW_RGB, BO_Add, BF_One, BF_One>::GetRHI();
	State.RasterizerState = TStaticRasterizerState<FM_Solid, CM_None>::GetRHI();
	State.DepthStencilState = TStaticDepthStencilState<false, CF_Always>::GetRHI(); // the shader looks at the depth itself
	State.PrimitiveType = PT_TriangleList;
	State.BoundShaderState.VertexDeclarationRHI = GEmptyVertexDeclaration.VertexDeclarationRHI;
	State.BoundShaderState.VertexShaderRHI = Corners.GetVertexShader();
	State.BoundShaderState.PixelShaderRHI = Pixels.GetPixelShader();
	SetGraphicsPipelineState(List, State, 0);
	SetShaderParameters(List, Corners, Corners.GetVertexShader(), Parameters);
	SetShaderParameters(List, Pixels, Pixels.GetPixelShader(), Parameters);
	List.SetStreamSource(0, nullptr, 0);
	List.DrawPrimitive(0, Triangles, 1);
}

/** Everything else is in the picture already, the haze too: it would dim a beam by what lies behind it. The sharpening of the picture comes next, and the glow round bright things. */
void FLaserPass::PrePostProcessPass_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View, const FPostProcessingInputs& Inputs)
{
	const int32 Count = FMath::Min(int32(Now.Beams.size()), Stage::MostBeams);
	if (!Count || !Inputs.SceneTextures) return;
	const FRDGTextureRef Picture = (*Inputs.SceneTextures)->SceneColorTexture, Depth = (*Inputs.SceneTextures)->SceneDepthTexture;
	if (!Picture || !Depth) return;

	const FIntRect Window = UE::FXRenderingUtils::GetRawViewRectUnsafe(View);
	const FVector Eye = View.ViewMatrices.GetViewOrigin() / 100;
	FLaserParameters* Parameters = GraphBuilder.AllocParameters<FLaserParameters>();
	Parameters->View = View.ViewUniformBuffer;
	Parameters->SurfaceDepth = Depth;
	for (int32 I = 0; I < Count; I++)
	{
		const Stage::LaserBeam& Beam = Now.Beams[size_t(I)];
		Parameters->LaserEnds[I] = FVector4f(float(Beam.End[0]), float(Beam.End[1]), float(Beam.End[2]), Beam.bStops ? 1.f : 0.f);
		Parameters->LaserColours[I] = FVector4f(Beam.Colour[0], Beam.Colour[1], Beam.Colour[2], 0);
	}
	Parameters->LaserFrom = Now.From;
	Parameters->LaserEye = FVector3f(float(Eye.X), float(Eye.Z), float(Eye.Y));
	Parameters->LaserCount = Count;
	Parameters->LaserIsSheet = Now.bSheet ? 1 : 0;
	Parameters->LaserRows = PageRows;
	Parameters->LaserAspect = float(Window.Width()) / float(FMath::Max(1, Window.Height()));
	Parameters->LaserTime = Now.Time;
	Parameters->LaserInDust = Now.InDust;
	Parameters->LaserOnThings = Now.OnThings;
	const bool bGlows = LaserGlows.GetValueOnRenderThread() != 0 && Now.Glow.GetMax() > 0 && Noise && Noise->TextureRHI;
	Parameters->LaserGlow = Now.Glow;
	Parameters->LaserNoiseTexture = bGlows ? Noise->TextureRHI : GWhiteTexture->TextureRHI;
	Parameters->LaserNoiseSampler = TStaticSamplerState<SF_Bilinear, AM_Wrap, AM_Wrap>::GetRHI();
	Parameters->RenderTargets[0] = FRenderTargetBinding(Picture, ERenderTargetLoadAction::ELoad);

	const FGlobalShaderMap* Shaders = GetGlobalShaderMap(View.GetFeatureLevel());
	const TShaderMapRef<FLaserVS> Corners(Shaders);
	const TShaderMapRef<FLaserPS> Pixels(Shaders);
	const TShaderMapRef<FLaserHazeVS> HazeCorners(Shaders);
	const TShaderMapRef<FLaserHazePS> HazePixels(Shaders);
	const uint32 Triangles = uint32((Now.bSheet ? Count - 1 : 2 * Count) + 2 * Count); // the spots come last
	GraphBuilder.AddPass(RDG_EVENT_NAME("StageLaser"), Parameters, ERDGPassFlags::Raster, [Parameters, Corners, Pixels, HazeCorners, HazePixels, Window, Triangles, bGlows](FRHICommandList& List)
	{
		List.SetViewport(float(Window.Min.X), float(Window.Min.Y), 0, float(Window.Max.X), float(Window.Max.Y), 1);
		if (bGlows) AddLight(List, HazeCorners, HazePixels, *Parameters, 1);
		AddLight(List, Corners, Pixels, *Parameters, Triangles);
	});
}
