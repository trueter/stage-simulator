#include "StageShow.h"

#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/Texture2D.h"
#include "EngineUtils.h"
#include "LedLight.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "RHITypes.h"

#define LOCTEXT_NAMESPACE "StageShow"

/** As in tuning.py. */
static const TStaticArray<float, 256>& Linear()
{
	static const TStaticArray<float, 256> Table = []
	{
		TStaticArray<float, 256> Out;
		for (int32 I = 0; I < 256; I++) Out[I] = FMath::Pow(I / 255.f, 2.2f);
		return Out;
	}();
	return Table;
}

AStageShow::AStageShow()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void AStageShow::Begin(const FStageData& InData)
{
	Data = &InData;

	Leds = UTexture2D::CreateTransient(Data->Wide, Data->Tall, PF_B8G8R8A8, TEXT("LEDs"));
	Leds->SRGB = true;
	Leds->AddressX = Leds->AddressY = TA_Clamp;
	Leds->UpdateResource();

	// StageApp/Scripts/level.py gave every shining surface a material whose name starts with Live_
	TMap<UMaterialInterface*, UMaterialInstanceDynamic*> Made;
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
	{
		UStaticMeshComponent* Mesh = It->GetStaticMeshComponent();
		for (int32 I = 0; I < Mesh->GetNumMaterials(); I++)
		{
			UMaterialInterface* Old = Mesh->GetMaterial(I);
			if (!Old || !Old->GetName().StartsWith(TEXT("Live_"))) continue;
			UMaterialInstanceDynamic*& New = Made.FindOrAdd(Old);
			if (!New)
			{
				New = UMaterialInstanceDynamic::Create(Old, this);
				New->SetTextureParameterValue(TEXT("LEDs"), Leds);
				Materials.Add(New);
			}
			Mesh->SetMaterial(I, New);
		}
	}

	TArray<FLedPlace> Places;
	for (const FStageLight& L : Data->Lights)
	{
		UPointLightComponent* Part = NewObject<UPointLightComponent>(this, FName(*L.Name));
		Part->SetMobility(EComponentMobility::Movable);
		Part->SetupAttachment(RootComponent);
		Part->SetRelativeLocation(L.At);
		Part->IntensityUnits = ELightUnits::Candelas;
		Part->Intensity = 0;
		Part->SourceRadius = L.Size;
		Part->AttenuationRadius = L.Reach;
		Part->CastShadows = L.bShadow;
		if (!L.bShadow)
		{
			Part->LightingChannels.bChannel2 = true; // FLedLight::Channel
			Places.Add({L.At, L.Reach, L.Size});
		}
		Part->RegisterComponent();
		Lights.Add(Part);
	}
	UE_LOG(LogTemp, Display, TEXT("STAGE %d lights, %d shining materials"), Lights.Num(), Materials.Num());

	OneShader = FSceneViewExtensions::NewExtension<FLedLight>(GetWorld(), Places);

	Show(Data->Plan);
	Stage::Options Options;
	FString Interface; // -StageInterface=127.0.0.1 keeps a test on this Mac
	if (FParse::Value(FCommandLine::Get(), TEXT("StageInterface="), Interface)) Options.Interface = TCHAR_TO_UTF8(*Interface);
	Receiver = MakeUnique<Stage::Receiver>(Data->Runs, Data->Size, Options);
}

void AStageShow::EndPlay(const EEndPlayReason::Type Reason)
{
	Receiver.Reset(); // waits for its thread
	OneShader.Reset();
	Super::EndPlay(Reason);
}

void AStageShow::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (Receiver && Receiver->Newest(Newest)) Show(Newest);
}

void AStageShow::Show(const std::vector<uint8_t>& Frame)
{
	const int32 Pitch = Data->Wide * 4;
	uint8* Picture = static_cast<uint8*>(FMemory::MallocZeroed(Pitch * Data->Tall));
	for (const FStageDots& D : Data->Dots)
	{
		uint8* To = Picture + D.Row * Pitch + D.Column * 4;
		const uint8_t* From = Frame.data() + D.From;
		for (int32 I = 0; I < D.Count; I++, To += 4, From += 3)
		{
			To[0] = From[2];
			To[1] = From[1];
			To[2] = From[0];
			To[3] = 255;
		}
	}
	FUpdateTextureRegion2D* Region = new FUpdateTextureRegion2D(0, 0, 0, 0, Data->Wide, Data->Tall);
	Leds->UpdateTextureRegions(0, 1, Region, Pitch, 4, Picture, [](uint8* Bytes, const FUpdateTextureRegion2D* R)
	{
		FMemory::Free(Bytes);
		delete R;
	});

	const TStaticArray<float, 256>& Value = Linear();
	TArray<FVector3f> Candela;
	for (int32 I = 0; I < Lights.Num(); I++)
	{
		const FStageLight& L = Data->Lights[I];
		float Rgb[3] = {};
		for (const FStageLight::FPart& P : L.Parts)
			for (int32 C = 0; C < 3; C++)
			{
				float Sum = 0;
				for (int32 K = P.From + C; K < P.To; K += 3) Sum += Value[Frame[K]];
				Rgb[C] += Sum * 3 / (P.To - P.From) * P.Share;
			}
		if (!L.bShadow) Candela.Emplace(Rgb[0] * L.Candela, Rgb[1] * L.Candela, Rgb[2] * L.Candela);
		// Unreal's own light too while the shader is on: bounced light and haze come from it
		const float Top = FMath::Max3(Rgb[0], Rgb[1], Rgb[2]);
		Lights[I]->SetIntensity(L.Candela * Top);
		if (Top > 0) Lights[I]->SetLightColor(FLinearColor(Rgb[0] / Top, Rgb[1] / Top, Rgb[2] / Top), true);
	}
	OneShader->Show(Candela);
}

FString AStageShow::Shader() const { return OneShader ? OneShader->About() : FString(); }

FText AStageShow::Status(bool& bGood)
{
	bGood = false;
	if (!Receiver) return FText::GetEmpty();
	const Stage::Status S = Receiver->Now();
	if (!S.Problem.empty()) return FText::Format(LOCTEXT("Problem", "Cannot receive light data. {0}"), FText::FromString(UTF8_TO_TCHAR(S.Problem.c_str())));
	if (S.Quiet < 0) return LOCTEXT("None", "No light data yet, so you see the planned colours. Send sACN or Art-Net from MadMapper.");
	if (S.Quiet > 2) return FText::Format(LOCTEXT("Quiet", "The light data stopped {0} seconds ago. You see the last light."), FText::AsNumber(int32(S.Quiet)));
	bGood = true;
	const FText From = S.ArtNet && S.Sacn ? LOCTEXT("Both", "sACN and Art-Net at the same time") : S.ArtNet ? LOCTEXT("ArtNet", "Art-Net") : LOCTEXT("Sacn", "sACN");
	return FText::Format(LOCTEXT("Live", "Live: {0}, {1} of {2} universes"), From, S.Arriving, S.Used);
}

#undef LOCTEXT_NAMESPACE
