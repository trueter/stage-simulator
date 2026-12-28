// The video that the light demos project on the inner side of the tent, as on the stage page. TentPanel.h lets people change how bright it is.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StageTent.generated.h"

class AStageShow;
class AStageSky;
class UMaterialInstanceDynamic;
class URectLightComponent;

UCLASS()
class AStageTent : public AActor
{
	GENERATED_BODY()

public:
	AStageTent();
	/** Empty if it worked, otherwise what went wrong. */
	FString Begin(AStageShow* InShow, AStageSky* InSky);
	virtual void Tick(float Seconds) override;

	/** Whether there is a tent to show it on. */
	bool IsThere() const { return Cloth != nullptr; }
	/** How bright, 1 being what the light demo wants. */
	double Bright() const { return Wanted; }
	double Most() const { return Loudest; }
	/** Stays within its range, and on its steps. */
	void SetBright(double Value);
	/** Why there is none now, or empty. */
	FText Dark() const;
	/** What everything under the tent gets of it, in the numbers of the page. For the mirror balls. */
	FLinearColor Under() const { return Spill; }
	/** What the LEDs give everything under the tent, in the numbers of the page. StageSparkle.cpp works it out for the mirror balls and hands it on. */
	void SetLeds(const FLinearColor& Value) { Leds = Value; }

private:
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	double Wanted = 1, Least = 0, Loudest = 1, Step = 1;
	double Dusk = 0, Full = 0, Pace = 0, Share = 0; // TENT in packages/lights/src/tent.ts
	double Flowed = 0;
	FLinearColor Spill = FLinearColor(0, 0, 0), Leds = FLinearColor(0, 0, 0);

	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Cloth;
	/** The light that the video and the LEDs throw down on carpets, floor and people. Unreal's bounced light alone leaves them nearly black. */
	UPROPERTY() TObjectPtr<URectLightComponent> Down;
};
