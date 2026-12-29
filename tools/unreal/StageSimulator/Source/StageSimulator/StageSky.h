// The time of day: sun, moon, sky, haze and exposure for any hour, as on the stage page.
// Scripts/level.py has put a sun, a sky light, the fog and the exposure into the level. This gives them their values.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "SkyHours.h"
#include "SkyPass.h"
#include "StageSky.generated.h"

class APostProcessVolume;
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
	bool IsGliding() const { return Glide < 1; }
	/** Such as 18:33. */
	FText ClockText() const;
	FText PartOfDay() const;
	const TArray<FMoment>& Moments() const { return Buttons; }

	/** Sun, moon and sky as they are now, in the page's light, and how many candela one unit of that light is. */
	const Stage::Hour& Light() const { return Now; }
	float Candela() const { return Balance.Candela; }
	/** 0 by day, 1 at night. */
	float Night() const { return Now.Night; }
	/** How high up the camera is: 0 anywhere near the stage, 1 where the whole city lies below. */
	float High() const { return Up; }
	/** The compass direction of an arrow over the plain, in radians: 0 is north, a quarter turn is east. */
	double Compass(const FVector& Ahead) const { return FMath::Atan2(Ahead.X * East.X + Ahead.Y * East.Y, Ahead.X * North.X + Ahead.Y * North.Y); }

	float Clouds() const { return CloudShare; }
	float Haze() const { return HazeShare; }
	/** Another sky with other mountains: that of a theme by its name, if it has one, or else that of the festival. The moments and the parts of the day stay as they are, as on the page. */
	void StandIn(const FString& Theme);
	/** The page's noise, for whatever else drifts. */
	const UTexture2D* NoisePicture() const { return Noise; }
	void SetClouds(float Share);
	void SetHaze(float Share);

private:
	FString Load();
	void Shine();

	/** A sky for every minute, and what stands on its horizon. */
	struct FPlace
	{
		FString Theme;
		std::vector<Stage::Hour> Day;
		FSkyPlace Rocks;
	};
	TArray<FPlace> Places; // the first one is the festival
	int32 Here = 0;
	TArray<FMoment> Parts, Buttons;
	Stage::Hour Now{};
	Stage::Balance Balance{};
	double Clock = 23, From = 0, Way = 0, Glide = 1; // Glide: from 0 to 1 on the way
	double Passed = 0; // seconds that the clouds have moved
	float CandelaPerUnit = 10, CloudShare = .55f, HazeShare = .4f, Up = 0;
	FVector2f North = FVector2f(1, 0), East = FVector2f(0, 1);
	bool bChanged = true;
	TSharedPtr<FSkyPass, ESPMode::ThreadSafe> Pass;

	UPROPERTY() TObjectPtr<UTexture2D> Noise;
	UPROPERTY() TObjectPtr<UTexture2D> Galaxy;
	UPROPERTY() TObjectPtr<UDirectionalLightComponent> Sun; // or the moon
	UPROPERTY() TObjectPtr<USkyLightComponent> Above;
	UPROPERTY() TObjectPtr<UExponentialHeightFogComponent> Air;
	UPROPERTY() TObjectPtr<APostProcessVolume> Exposure;
};
