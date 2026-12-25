// The time of day: sun, moon, sky, haze and exposure for any hour, as on the stage page.
// Scripts/level.py has put a sun, a sky light, the fog and the exposure into the level. This gives them their values.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "SkyHours.h"
#include "StageSky.generated.h"

class APostProcessVolume;
class FSkyPass;
class UDirectionalLightComponent;
class UExponentialHeightFogComponent;
class USkyLightComponent;
class UTexture2D;

UCLASS()
class AStageSky : public AActor
{
	GENERATED_BODY()

public:
	/** A clock time with a name: worth a button, or the beginning of a part of the day. */
	struct FMoment
	{
		double Hour;
		FText Name;
	};

	AStageSky();

	/** Empty if it worked, otherwise what went wrong. */
	FString Begin();
	virtual void Tick(float Seconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

	/** From 0 to 24. */
	double Hour() const { return Clock; }
	/** At once. Any number of hours: 25 is 1 o'clock. */
	void SetHour(double Hour);
	/** Within a moment, the short way round. */
	void GlideTo(double Hour);
	/** Such as 18:33. */
	FText ClockText() const;
	FText PartOfDay() const;
	const TArray<FMoment>& Moments() const { return Buttons; }

	float Clouds() const { return CloudShare; }
	float Haze() const { return HazeShare; }
	void SetClouds(float Share);
	void SetHaze(float Share);

private:
	FString Load();
	void Light();

	std::vector<Stage::Hour> Day;
	TArray<FMoment> Parts, Buttons;
	Stage::Hour Now{};
	Stage::Balance Balance{};
	double Clock = 23, From = 0, Way = 0, Glide = 1; // Glide: from 0 to 1 on the way
	double Passed = 0; // seconds that the clouds have moved
	float CandelaPerUnit = 10, CloudShare = .55f, HazeShare = .4f;
	bool bChanged = true;
	TSharedPtr<FSkyPass, ESPMode::ThreadSafe> Pass;

	UPROPERTY() TObjectPtr<UTexture2D> Noise;
	UPROPERTY() TObjectPtr<UTexture2D> Galaxy;
	UPROPERTY() TObjectPtr<UDirectionalLightComponent> Sun; // or the moon
	UPROPERTY() TObjectPtr<USkyLightComponent> Above;
	UPROPERTY() TObjectPtr<UExponentialHeightFogComponent> Air;
	UPROPERTY() TObjectPtr<APostProcessVolume> Exposure;
};
