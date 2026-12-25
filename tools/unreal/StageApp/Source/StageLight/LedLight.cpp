#include "LedLight.h"

#include "FXRenderingUtils.h"
#include "GlobalShader.h"
#include "HAL/IConsoleManager.h"
#include "HideLights.h"
#include "PixelShaderUtils.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "SceneView.h"
#include "ShaderParameterStruct.h"

static TAutoConsoleVariable<int32> LedShader(TEXT("stage.LedShader"), 0, TEXT("1: one shader gives the light of all LEDs that throw no shadow. 0: each of them is one of Unreal's own lights."), ECVF_RenderThreadSafe);

static constexpr double CellSize = 100; // centimetres

class FLedLightPS : public FGlobalShader
{
	DECLARE_GLOBAL_SHADER(FLedLightPS);
	SHADER_USE_PARAMETER_STRUCT(FLedLightPS, FGlobalShader);

	BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceNormal)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceKind)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfacePaint)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SurfaceDepth)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, LedPlaces)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, LedColours)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, LedCells)
		SHADER_PARAMETER(FIntVector, LedCellCount)
		SHADER_PARAMETER(float, LedCellsPerCm)
		SHADER_PARAMETER(FVector3f, LedCorner)
		RENDER_TARGET_BINDING_SLOTS()
	END_SHADER_PARAMETER_STRUCT()

	static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters) { return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM5); }
};
IMPLEMENT_GLOBAL_SHADER(FLedLightPS, "/Stage/LedLight.usf", "MainPS", SF_Pixel);

FLedLight::FLedLight(const FAutoRegister& Register, UWorld* World, const TArray<FLedPlace>& Places) : FWorldSceneViewExtension(Register, World)
{
	std::vector<Stage::GridLight> All;
	for (const FLedPlace& P : Places) All.push_back({{P.At.X, P.At.Y, P.At.Z}, P.Reach});
	Grid = Stage::MakeGrid(All, CellSize);
	for (const FLedPlace& P : Places)
	{
		const FVector At = P.At - FVector(Grid.Corner[0], Grid.Corner[1], Grid.Corner[2]);
		Lights.Emplace(float(At.X), float(At.Y), float(At.Z), 1 / FMath::Square(P.Reach));
		Sizes.Add(P.Size);
	}
}

bool FLedLight::IsOn() { return LedShader.GetValueOnAnyThread() != 0; }
void FLedLight::TurnOn(bool bOn) { LedShader->Set(bOn ? 1 : 0, ECVF_SetByCode); }

void FLedLight::Show(const TArray<FVector3f>& Candela)
{
	check(Candela.Num() == Sizes.Num());
	TArray<FVector4f> New;
	New.Reserve(Candela.Num());
	for (int32 I = 0; I < Candela.Num(); I++) New.Emplace(Candela[I] * 10000.f, Sizes[I]); // Unreal divides by square centimetres, and candela mean metres
	ENQUEUE_RENDER_COMMAND(StageLedColours)([Self = StaticCastSharedRef<FLedLight>(AsShared()), New = MoveTemp(New)](FRHICommandListImmediate&) mutable { Self->Colours = MoveTemp(New); });
}

FString FLedLight::About() const
{
	switch (State.load())
	{
	case EState::On: return FString::Printf(TEXT("LED shader: on, %d lights in one step. Unreal left out %d steps"), Lights.Num(), Hidden.load());
	case EState::NoSurfaces: return TEXT("LED shader: asked for, but Unreal keeps its surfaces in another way here, so each light has its own step");
	default: return TEXT("LED shader: off, each light has its own step");
	}
}

static FRDGTextureRef Find(const FRenderTargetBindingSlots& Targets, const TCHAR* Name)
{
	for (int32 I = 0; I < Targets.Output.Num(); I++)
	{
		const FRDGTextureRef Texture = Targets.Output[I].GetTexture();
		if (Texture && !FCString::Strcmp(Texture->Name, Name)) return Texture;
	}
	return nullptr;
}

/** Sent to the graphics chip once and then kept there. */
static FRDGBufferRef Keep(FRDGBuilder& GraphBuilder, TRefCountPtr<FRDGPooledBuffer>& There, const TCHAR* Name, uint32 Stride, uint32 Count, const void* Data)
{
	if (There) return GraphBuilder.RegisterExternalBuffer(There);
	const FRDGBufferRef Made = CreateStructuredBuffer(GraphBuilder, Name, Stride, Count, Data, uint64(Stride) * Count);
	There = GraphBuilder.ConvertToExternalBuffer(Made);
	return Made;
}

/** Unreal has drawn all surfaces, with what shines by itself, and comes to the lights next. */
void FLedLight::PostRenderBasePassDeferred_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View, const FRenderTargetBindingSlots& Targets, TRDGUniformBufferRef<FSceneTextureUniformParameters> SceneTextures)
{
	if (LedShader.GetValueOnRenderThread() == 0 || Colours.IsEmpty())
	{
		State = EState::Off;
		return;
	}
	const FRDGTextureRef Picture = Targets.Output[0].GetTexture(), Depth = Targets.DepthStencil.GetTexture();
	const FRDGTextureRef Normal = Find(Targets, TEXT("GBufferA")), Kind = Find(Targets, TEXT("GBufferB")), Paint = Find(Targets, TEXT("GBufferC"));
	if (!Picture || !Depth || !Normal || !Kind || !Paint) // for example with Substrate's own way to keep surfaces. Better slow than dark
	{
		State = EState::NoSurfaces;
		return;
	}

	FLedLightPS::FParameters* Parameters = GraphBuilder.AllocParameters<FLedLightPS::FParameters>();
	Parameters->View = View.ViewUniformBuffer;
	Parameters->SurfaceNormal = Normal;
	Parameters->SurfaceKind = Kind;
	Parameters->SurfacePaint = Paint;
	Parameters->SurfaceDepth = Depth;
	Parameters->LedPlaces = GraphBuilder.CreateSRV(Keep(GraphBuilder, LightsThere, TEXT("Stage.LedPlaces"), sizeof(FVector4f), Lights.Num(), Lights.GetData()));
	Parameters->LedColours = GraphBuilder.CreateSRV(CreateStructuredBuffer(GraphBuilder, TEXT("Stage.LedColours"), sizeof(FVector4f), Colours.Num(), Colours.GetData(), Colours.Num() * sizeof(FVector4f)));
	Parameters->LedCells = GraphBuilder.CreateSRV(Keep(GraphBuilder, CellsThere, TEXT("Stage.LedCells"), sizeof(uint32), uint32(Grid.Cells.size()), Grid.Cells.data()));
	Parameters->LedCellCount = FIntVector(Grid.Count[0], Grid.Count[1], Grid.Count[2]);
	Parameters->LedCellsPerCm = float(1 / Grid.Cell);
	Parameters->LedCorner = FVector3f(FVector(Grid.Corner[0], Grid.Corner[1], Grid.Corner[2]) + View.ViewMatrices.GetPreViewTranslation());
	Parameters->RenderTargets[0] = FRenderTargetBinding(Picture, ERenderTargetLoadAction::ELoad);

	const TShaderMapRef<FLedLightPS> Shader(GetGlobalShaderMap(View.GetFeatureLevel()));
	FPixelShaderUtils::AddFullscreenPass(GraphBuilder, GetGlobalShaderMap(View.GetFeatureLevel()), RDG_EVENT_NAME("StageLedLight %d lights", Lights.Num()), Shader, Parameters, UE::FXRenderingUtils::GetRawViewRectUnsafe(View),
		TStaticBlendState<CW_RGB, BO_Add, BF_One, BF_One>::GetRHI());

	Hidden = HideLights(View, Channel);
	State = EState::On;
}
