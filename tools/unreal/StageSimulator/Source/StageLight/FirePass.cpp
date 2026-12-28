#include "FirePass.h"

#include "CommonRenderResources.h"
#include "Engine/Texture2D.h"
#include "FXRenderingUtils.h"
#include "GlobalShader.h"
#include "PipelineStateCache.h"
#include "PostProcess/PostProcessInputs.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "RHIStaticStates.h"
#include "SceneTexturesConfig.h"
#include "SceneView.h"
#include "ShaderParameterStruct.h"
#include "TextureResource.h"

static constexpr uint32 Sparks = 160;
static constexpr uint32 Triangles = 2 * (FFireStock::Symbols + 1) + 12 + 2 * Sparks; // as Fire.usf counts them

BEGIN_SHADER_PARAMETER_STRUCT(FFireParameters, )
	SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
	SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceDepth)
	SHADER_PARAMETER_TEXTURE(Texture2D, FireNoiseTexture)
	SHADER_PARAMETER_SAMPLER(SamplerState, FireNoiseSampler)
	SHADER_PARAMETER_TEXTURE(Texture2D, FireShapesTexture)
	SHADER_PARAMETER_SAMPLER(SamplerState, FireShapesSampler)
	SHADER_PARAMETER(FVector4f, FireShapesAbout)
	SHADER_PARAMETER_TEXTURE(Texture2D, FireWordsTexture)
	SHADER_PARAMETER(FVector4f, FireWordsAbout)
	SHADER_PARAMETER_ARRAY(FVector4f, FireSymbols, [FFireStock::Symbols + 1])
	SHADER_PARAMETER(FVector4f, FireTalls)
	SHADER_PARAMETER(FVector4f, FireWords)
	SHADER_PARAMETER(FVector3f, FireEye)
	SHADER_PARAMETER(FVector3f, FirePlace)
	SHADER_PARAMETER(float, FireSize)
	SHADER_PARAMETER(float, FireHigh)
	SHADER_PARAMETER(float, FireTime)
	SHADER_PARAMETER(float, FireUnit)
	SHADER_PARAMETER(float, FireRows)
	SHADER_PARAMETER(float, FireAspect)
	SHADER_PARAMETER(int32, FireHasSky)
	SHADER_PARAMETER(int32, FireHasWords)
	SHADER_PARAMETER(int32, FireHasHeart)
	RENDER_TARGET_BINDING_SLOTS()
END_SHADER_PARAMETER_STRUCT()

class FFireVS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FFireVS);
	SHADER_USE_PARAMETER_STRUCT(FFireVS, FGlobalShader);
	using FParameters = FFireParameters;
	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FFireVS, "/Stage/Fire.usf", "MainVS", SF_Vertex);

class FFirePS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FFirePS);
	SHADER_USE_PARAMETER_STRUCT(FFirePS, FGlobalShader);
	using FParameters = FFireParameters;
	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FFirePS, "/Stage/Fire.usf", "MainPS", SF_Pixel);

void FFirePass::Show(const FFireNow& InNow, const UTexture2D* InNoise, const UTexture2D* InShapes, const UTexture2D* InWords)
{
	const FTexture *NewNoise = InNoise ? InNoise->GetResource() : nullptr, *NewShapes = InShapes ? InShapes->GetResource() : nullptr, *NewWords = InWords ? InWords->GetResource() : nullptr;
	ENQUEUE_RENDER_COMMAND(StageFireNow)([Self = StaticCastSharedRef<FFirePass>(AsShared()), InNow, NewNoise, NewShapes, NewWords](FRHICommandListImmediate&)
	{
		Self->Now = InNow;
		Self->Noise = NewNoise;
		Self->Shapes = NewShapes;
		Self->Words = NewWords;
	});
}

/** At the same moment as the laser, see LaserPass.cpp. Flames hide some of what is behind them, so that they show by day too. */
void FFirePass::PrePostProcessPass_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View, const FPostProcessingInputs& Inputs)
{
	const bool bWords = Now.bWords && Words && Words->TextureRHI;
	if ((!Now.bSky && !Now.bHeart && !bWords) || !Inputs.SceneTextures || !Noise || !Shapes || !Noise->TextureRHI || !Shapes->TextureRHI) return;
	const FRDGTextureRef Picture = (*Inputs.SceneTextures)->SceneColorTexture, Depth = (*Inputs.SceneTextures)->SceneDepthTexture;
	if (!Picture || !Depth) return;

	const FIntRect Window = UE::FXRenderingUtils::GetRawViewRectUnsafe(View);
	const FVector Eye = View.ViewMatrices.GetViewOrigin() / 100;
	FFireParameters* Parameters = GraphBuilder.AllocParameters<FFireParameters>();
	Parameters->View = View.ViewUniformBuffer;
	Parameters->SurfaceDepth = Depth;
	Parameters->FireNoiseTexture = Noise->TextureRHI;
	Parameters->FireNoiseSampler = TStaticSamplerState<SF_Bilinear, AM_Wrap, AM_Wrap>::GetRHI();
	Parameters->FireShapesTexture = Shapes->TextureRHI;
	Parameters->FireShapesSampler = TStaticSamplerState<SF_Bilinear, AM_Clamp, AM_Clamp>::GetRHI();
	Parameters->FireShapesAbout = Stock.Shapes;
	Parameters->FireWordsTexture = bWords ? Words->TextureRHI : Shapes->TextureRHI; // there has to be one
	Parameters->FireWordsAbout = Now.WordsPicture;
	for (int32 I = 0; I < FFireStock::Symbols; I++) Parameters->FireSymbols[I] = Stock.Symbol[I];
	Parameters->FireSymbols[FFireStock::Symbols] = Now.WordsAt;
	Parameters->FireWords = FVector4f(Now.WordsTall, Now.WordsWide, Now.WordsLit, Now.SymbolsLit);
	Parameters->FireTalls = FVector4f(Stock.Tall[0], Stock.Tall[1], Stock.Tall[2], Stock.Tall[3]);
	Parameters->FireEye = FVector3f(float(Eye.X), float(Eye.Z), float(Eye.Y));
	Parameters->FirePlace = Stock.Place;
	Parameters->FireSize = Stock.Size;
	Parameters->FireHigh = Stock.High;
	Parameters->FireTime = Now.Time;
	Parameters->FireUnit = Now.Unit;
	Parameters->FireRows = float(FMath::Max(1, Window.Height()));
	Parameters->FireAspect = float(Window.Width()) / float(FMath::Max(1, Window.Height()));
	Parameters->FireHasSky = Now.bSky ? 1 : 0;
	Parameters->FireHasWords = bWords ? 1 : 0;
	Parameters->FireHasHeart = Now.bHeart ? 1 : 0;
	Parameters->RenderTargets[0] = FRenderTargetBinding(Picture, ERenderTargetLoadAction::ELoad);

	const FGlobalShaderMap* Shaders = GetGlobalShaderMap(View.GetFeatureLevel());
	const TShaderMapRef<FFireVS> Corners(Shaders);
	const TShaderMapRef<FFirePS> Pixels(Shaders);
	GraphBuilder.AddPass(RDG_EVENT_NAME("StageFire"), Parameters, ERDGPassFlags::Raster, [Parameters, Corners, Pixels, Window](FRHICommandList& List)
	{
		List.SetViewport(float(Window.Min.X), float(Window.Min.Y), 0, float(Window.Max.X), float(Window.Max.Y), 1);
		FGraphicsPipelineStateInitializer State;
		List.ApplyCachedRenderTargets(State);
		State.BlendState = TStaticBlendState<CW_RGB, BO_Add, BF_One, BF_InverseSourceAlpha>::GetRHI();
		State.RasterizerState = TStaticRasterizerState<FM_Solid, CM_None>::GetRHI();
		State.DepthStencilState = TStaticDepthStencilState<false, CF_Always>::GetRHI(); // the shader looks at the depth itself
		State.PrimitiveType = PT_TriangleList;
		State.BoundShaderState.VertexDeclarationRHI = GEmptyVertexDeclaration.VertexDeclarationRHI;
		State.BoundShaderState.VertexShaderRHI = Corners.GetVertexShader();
		State.BoundShaderState.PixelShaderRHI = Pixels.GetPixelShader();
		SetGraphicsPipelineState(List, State, 0);
		SetShaderParameters(List, Corners, Corners.GetVertexShader(), *Parameters);
		SetShaderParameters(List, Pixels, Pixels.GetPixelShader(), *Parameters);
		List.SetStreamSource(0, nullptr, 0);
		List.DrawPrimitive(0, Triangles, 1);
	});
}
