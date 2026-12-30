// The drums of the prayer grove: every beat sounds, and sends a ring of light out through the trees. The light is the page's own, see demos.ts. The sound is made here from the same numbers.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "StageDrums.generated.h"

class AStageShow;
class UAudioComponent;
struct FStageData;

UCLASS()
class AStageDrums : public AActor
{
	GENERATED_BODY()

public:
	AStageDrums();
	void Begin(const FStageData& InData, AStageShow* InShow);
	virtual void Tick(float Seconds) override;

	/** How many there are. None at most stages. */
	int32 Num() const;
	/** Which: counts from 0. Whether there is one with that number. */
	bool Hit(int32 Which);
	/** How often one was hit so far, for tests. */
	int32 Hits() const { return Beats; }

private:
	struct FTone
	{
		TWeakObjectPtr<UAudioComponent> Part;
		double Ends = 0; // seconds of FPlatformTime
	};
	/** The whole sound of a beat. */
	TArray<uint8> ToneOf(int32 Which) const;

	const FStageData* Data = nullptr;
	TWeakObjectPtr<AStageShow> Show;
	TMap<int32, TArray<uint8>> Tones; // made when a drum is hit for the first time
	TArray<FTone> Ringing;
	int32 Beats = 0;
};
