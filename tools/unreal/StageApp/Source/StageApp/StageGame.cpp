#include "StageGame.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/PlatformMisc.h"
#include "EngineUtils.h"
#include "Misc/App.h"
#include "Misc/FileHelper.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "StageCamera.h"
#include "StageOverlay.h"
#include "StageShow.h"
#include "UnrealClient.h"

AStageGame::AStageGame()
{
	PrimaryActorTick.bCanEverTick = true;
	DefaultPawnClass = AStageCamera::StaticClass();
}

void AStageGame::BeginPlay()
{
	Super::BeginPlay();
	if (UGameUserSettings* Settings = GEngine->GetGameUserSettings()) // as measured for an M1 Max: high instead of epic, and two thirds of the resolution
	{
		Settings->SetOverallScalabilityLevel(2);
		Settings->SetResolutionScaleValueEx(67);
		Settings->SetVSyncEnabled(false);
		Settings->ApplyNonResolutionSettings();
	}

	const FString Problem = Data.Load();
	APlayerController* Player = GetWorld()->GetFirstPlayerController();
	AStageCamera* Camera = Player ? Cast<AStageCamera>(Player->GetPawn()) : nullptr;
	AStageShow* Show = nullptr;
	if (Problem.IsEmpty())
	{
		Show = GetWorld()->SpawnActor<AStageShow>();
		Show->Begin(Data);
		if (Camera) Camera->GoTo(Data.Views[0], true);
	}
	Overlay = SNew(SStageOverlay, Data, Camera, Show, Problem);
	GetWorld()->GetGameViewport()->AddViewportWidgetContent(Overlay.ToSharedRef());
	if (Player)
	{
		Player->SetInputMode(FInputModeUIOnly().SetWidgetToFocus(Overlay));
		Player->SetShowMouseCursor(true);
	}
	if (FParse::Param(FCommandLine::Get(), TEXT("StageTest")) && !Data.Views.IsEmpty()) Pictures = 0;
	Began = FPlatformTime::Seconds();
}

void AStageGame::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (Pictures >= 0) Test();
}

/** For app.sh test: 10 seconds to settle, then for every view 2 seconds to fly there, 4 seconds of measuring and a picture, and the end. */
void AStageGame::Test()
{
	const double T = FPlatformTime::Seconds() - Began - 10 - Pictures * 7;
	if (T > 2 && T <= 6) Times.Add(float(FApp::GetDeltaTime()));
	if (T > 6 && Times.Num())
	{
		Times.Sort();
		bool bGood = false;
		FString Light;
		for (TActorIterator<AStageShow> It(GetWorld()); It; ++It) Light = It->Status(bGood).ToString();
		FVector2D Window;
		GetWorld()->GetGameViewport()->GetViewportSize(Window);
		Result += FString::Printf(TEXT("%-18s %5.1f frames a second, slowest twentieth %.1f ms, %.0f x %.0f. %s\n"), *Data.Views[Pictures].Name, 1 / Times[Times.Num() / 2], Times[Times.Num() * 19 / 20] * 1000, Window.X, Window.Y, *Light);
		Times.Reset();
		FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir() / FString::Printf(TEXT("Pictures/view_%d.png"), Pictures + 1), true, false);
	}
	if (T <= 7) return;
	Pictures++;
	if (Data.Views.IsValidIndex(Pictures))
	{
		if (APlayerController* Player = GetWorld()->GetFirstPlayerController())
			if (AStageCamera* Camera = Cast<AStageCamera>(Player->GetPawn())) Camera->GoTo(Data.Views[Pictures]);
		return;
	}
	Pictures = -1;
	FFileHelper::SaveStringToFile(Result, *(FPaths::ProjectSavedDir() / TEXT("Pictures/test.txt"))); // a file, because a shipping build writes no log
	FPlatformMisc::RequestExit(false);
}
