#include "MirrorPass.h"

#include "FXRenderingUtils.h"
#include "GlobalShader.h"
#include "PixelShaderUtils.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "RHIStaticStates.h"
#include "SceneView.h"
#include "ShaderParameterStruct.h"
#include "Surfaces.h"

class FMirrorPS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FMirrorPS);
	SHADER_USE_PARAMETER_STRUCT(FMirrorPS, FGlobalShader);

	BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceNormal)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceKind)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfacePaint)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceDepth)
		SHADER_PARAMETER(FVector3f, MirrorFirst)
		SHADER_PARAMETER(FVector3f, MirrorSecond)
		SHADER_PARAMETER(FVector3f, MirrorSpots)
		SHADER_PARAMETER(float, MirrorSpin)
		RENDER_TARGET_BINDING_SLOTS()
	END_SHADER_PARAMETER_STRUCT()

	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FMirrorPS, "/Stage/Mirror.usf", "MainPS", SF_Pixel);

void FMirrorPass::Show(const FMirrorNow& InNow)
{
	ENQUEUE_RENDER_COMMAND(StageMirrorNow)([Self = StaticCastSharedRef<FMirrorPass>(AsShared()), InNow](FRHICommandListImmediate&) { Self->Now = InNow; });
}

/** Unreal has drawn all surfaces, and comes to the lights next. */
void FMirrorPass::PostRenderBasePassDeferred_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View, const FRenderTargetBindingSlots& Targets, TRDGUniformBufferRef<FSceneTextureUniformParameters> SceneTextures)
{
	if (Now.Light.IsNearlyZero(.01f)) return; // by day, or when all lights are off
	const FRDGTextureRef Picture = Targets.Output[0].GetTexture(), Depth = Targets.DepthStencil.GetTexture();
	const FRDGTextureRef Normal = FindSurface(Targets, TEXT("GBufferA")), Kind = FindSurface(Targets, TEXT("GBufferB")), Paint = FindSurface(Targets, TEXT("GBufferC"));
	if (!Picture || !Depth || !Normal || !Kind || !Paint) return;

	const FVector FromHere = View.ViewMatrices.GetPreViewTranslation();
	FMirrorPS::FParameters* Parameters = GraphBuilder.AllocParameters<FMirrorPS::FParameters>();
	Parameters->View = View.ViewUniformBuffer;
	Parameters->SurfaceNormal = Normal;
	Parameters->SurfaceKind = Kind;
	Parameters->SurfacePaint = Paint;
	Parameters->SurfaceDepth = Depth;
	Parameters->MirrorFirst = FVector3f(Now.Balls[0] + FromHere);
	Parameters->MirrorSecond = FVector3f(Now.Balls[1] + FromHere);
	Parameters->MirrorSpots = Now.Light;
	Parameters->MirrorSpin = Now.Spin;
	Parameters->RenderTargets[0] = FRenderTargetBinding(Picture, ERenderTargetLoadAction::ELoad);

	const TShaderMapRef<FMirrorPS> Shader(GetGlobalShaderMap(View.GetFeatureLevel()));
	FPixelShaderUtils::AddFullscreenPass(GraphBuilder, GetGlobalShaderMap(View.GetFeatureLevel()), RDG_EVENT_NAME("StageMirrorSpots"), Shader, Parameters, UE::FXRenderingUtils::GetRawViewRectUnsafe(View),
		TStaticBlendState<CW_RGB, BO_Add, BF_One, BF_One>::GetRHI());
}
