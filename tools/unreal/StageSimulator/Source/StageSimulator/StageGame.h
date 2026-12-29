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
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

private:
	void Test();
	void Try(const FString& Line);
	FString InForce() const;

	FStageData Data;
	TSharedPtr<class SStageOverlay> Overlay;
	TSharedPtr<class FPlanMode> Plan;
	TSharedPtr<class FStageUpdate> Update;
	TSharedPtr<class FStageUsage> Usage;
	TSharedPtr<class FStageReports> Reports;
	TWeakObjectPtr<class AStageShow> Lights;
	TSharedPtr<class FStageControl> Control;
	TArray<float> Times;
	FString Result;
	TArray<TPair<FString, FString>> Tried; // -StageSet: name and value
	bool bCovered = false; // during a test
	bool bAsked = false; // -StagePauseAt
	bool bDay = false; // -StageDay
	double AtPicture = 0;
	double Began = 0;
	int32 Pictures = -1; // -StageTest: how many are made. Otherwise -1
};
