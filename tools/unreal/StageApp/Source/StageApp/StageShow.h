// Shows light data on the stage: on the LEDs, and as light around them.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StageData.h"
#include "StageShow.generated.h"

class FLedLight;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class UTexture2D;

UCLASS()
class AStageShow : public AActor
{
	GENERATED_BODY()

public:
	AStageShow();

	/** Makes the lights and starts to listen. The planned colours show until the first light data arrives. */
	void Begin(const FStageData& InData);
	virtual void Tick(float Seconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

	/** One line about the light data, for people. bGood: it is arriving. */
	FText Status(bool& bGood);

	/** What the shader for all LEDs does, see StageLight/LedLight.h. */
	FString Shader() const;

private:
	void Show(const std::vector<uint8_t>& Frame);

	const FStageData* Data = nullptr;
	TUniquePtr<Stage::Receiver> Receiver;
	std::vector<uint8_t> Newest;
	TSharedPtr<FLedLight, ESPMode::ThreadSafe> OneShader; // for all lights that throw no shadow

	UPROPERTY() TObjectPtr<UTexture2D> Leds;
	UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> Lights;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Materials;
};
