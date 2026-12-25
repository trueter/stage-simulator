// Puts the parts together when the app starts.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "StageData.h"
#include "StageGame.generated.h"

UCLASS()
class AStageGame : public AGameModeBase
{
	GENERATED_BODY()

public:
	AStageGame();
	virtual void BeginPlay() override;
	virtual void Tick(float Seconds) override;

private:
	void Test();

	FStageData Data;
	TSharedPtr<class SStageOverlay> Overlay;
	TArray<float> Times;
	FString Result;
	double Began = 0;
	int32 Pictures = -1; // -StageTest: how many are made. Otherwise -1
};
