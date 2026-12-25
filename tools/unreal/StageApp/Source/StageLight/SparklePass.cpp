#include "SparklePass.h"

#include "FXRenderingUtils.h"
#include "GlobalShader.h"
#include "HAL/IConsoleManager.h"
#include "PixelShaderUtils.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "RHIStaticStates.h"
#include "SceneView.h"
#include "ShaderParameterStruct.h"
#include "Surfaces.h"

static constexpr float CandleReach = 375; // centimetres, as far as Shaders/Candle.ush gives light

static TAutoConsoleVariable<int32> SparkleShown(TEXT("stage.Sparkle"), 1, TEXT("0 leaves out the spots of the mirror balls and the light of the candles, to find out what they cost."), ECVF_RenderThreadSafe);

class FSparklePS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FSparklePS);
	SHADER_USE_PARAMETER_STRUCT(FSparklePS, FGlobalShader);

	BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceNormal)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceKind)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfacePaint)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceDepth)
		SHADER_PARAMETER(FVector3f, SparkleFirst)
		SHADER_PARAMETER(FVector3f, SparkleSecond)
		SHADER_PARAMETER(FVector3f, SparkleSpots)
		SHADER_PARAMETER(float, SparkleSpin)
		SHADER_PARAMETER_ARRAY(FVector4f, SparkleCandles, [FSparklePass::MostCandles])
		SHADER_PARAMETER(int32, SparkleCandleCount)
		SHADER_PARAMETER(FVector4f, SparkleCandlesReach)
		SHADER_PARAMETER(FVector3f, SparkleFlame)
		RENDER_TARGET_BINDING_SLOTS()
	END_SHADER_PARAMETER_STRUCT()

	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FSparklePS, "/Stage/Sparkle.usf", "MainPS", SF_Pixel);

void FSparklePass::Show(const FSparkleNow& InNow)
{
	ENQUEUE_RENDER_COMMAND(StageSparkleNow)([Self = StaticCastSharedRef<FSparklePass>(AsShared()), InNow](FRHICommandListImmediate&) { Self->Now = InNow; });
}

/** Unreal has drawn all surfaces, and comes to the lights next. */
void FSparklePass::PostRenderBasePassDeferred_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View, const FRenderTargetBindingSlots& Targets, TRDGUniformBufferRef<FSceneTextureUniformParameters> SceneTextures)
{
	if (!SparkleShown.GetValueOnRenderThread() || (Now.Spots.IsZero() && Now.Flame.IsZero())) return;
	const FRDGTextureRef Picture = Targets.Output[0].GetTexture(), Depth = Targets.DepthStencil.GetTexture();
	const FRDGTextureRef Normal = FindSurface(Targets, TEXT("GBufferA")), Kind = FindSurface(Targets, TEXT("GBufferB")), Paint = FindSurface(Targets, TEXT("GBufferC"));
	if (!Picture || !Depth || !Normal || !Kind || !Paint) return;

	const FVector FromHere = View.ViewMatrices.GetPreViewTranslation();
	FSparklePS::FParameters* Parameters = GraphBuilder.AllocParameters<FSparklePS::FParameters>();
	Parameters->View = View.ViewUniformBuffer;
	Parameters->SurfaceNormal = Normal;
	Parameters->SurfaceKind = Kind;
	Parameters->SurfacePaint = Paint;
	Parameters->SurfaceDepth = Depth;
	Parameters->SparkleFirst = FVector3f(Now.Balls[0] + FromHere);
	Parameters->SparkleSecond = FVector3f(Now.Balls[1] + FromHere);
	Parameters->SparkleSpots = Now.Spots;
	Parameters->SparkleSpin = Now.Spin;
	Parameters->SparkleCandleCount = FMath::Min(Candles.Num(), MostCandles);
	for (int32 I = 0; I < Parameters->SparkleCandleCount; I++) Parameters->SparkleCandles[I] = FVector4f(FVector3f(Candles[I] + FromHere), 0);
	const FBox All(Candles);
	Parameters->SparkleCandlesReach = FVector4f(FVector3f(All.GetCenter() + FromHere), Now.Flame.IsZero() ? 0 : float(All.GetExtent().Size()) + CandleReach);
	Parameters->SparkleFlame = Now.Flame;
	Parameters->RenderTargets[0] = FRenderTargetBinding(Picture, ERenderTargetLoadAction::ELoad);

	const TShaderMapRef<FSparklePS> Shader(GetGlobalShaderMap(View.GetFeatureLevel()));
	FPixelShaderUtils::AddFullscreenPass(GraphBuilder, GetGlobalShaderMap(View.GetFeatureLevel()), RDG_EVENT_NAME("StageSparkle"), Shader, Parameters, UE::FXRenderingUtils::GetRawViewRectUnsafe(View),
		TStaticBlendState<CW_RGB, BO_Add, BF_One, BF_One>::GetRHI());
}
