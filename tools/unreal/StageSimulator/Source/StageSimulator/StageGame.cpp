#include "StageGame.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformMisc.h"
#include "EngineUtils.h"
#include "Misc/App.h"
#include "Misc/FileHelper.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "CoreGlobals.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "DayPictures.h"
#include "DevBar.h"
#include "LastPicked.h"
#include "Plan/PlanMode.h"
#include "Sharp.h"
#include "StageCamera.h"
#include "StageControl.h"
#include "StageAnimals.h"
#include "StageCrowd.h"
#include "StageDrums.h"
#include "StageFire.h"
#include "StageFlight.h"
#include "StageLaser.h"
#include "StageLyrics.h"
#include "StageOpening.h"
#include "StageOverlay.h"
#include "StagePlace.h"
#include "StagePlain.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageSparkle.h"
#include "StageTent.h"
#include "StageTrees.h"
#include "StageUpdate.h"
#include "StageUsage.h"
#include "StageWorms.h"
#include "UnrealClient.h"
#include "WindowSight.h"

AStageGame::AStageGame()
{
	PrimaryActorTick.bCanEverTick = true;
	DefaultPawnClass = AStageCamera::StaticClass();
}

void AStageGame::BeginPlay()
{
	Super::BeginPlay();
	FStagePlace::Enter(GetWorld());
	if (FStagePlace::GoAtStart(GetWorld())) return; // the start picture stays until that stage is there
	if (UGameUserSettings* Settings = GEngine->GetGameUserSettings()) // as measured for an M1 Max: high instead of epic, and two thirds of the resolution
	{
		Settings->SetOverallScalabilityLevel(2);
		Settings->SetResolutionScaleValueEx(67);
		Settings->SetVSyncEnabled(false);
		Settings->ApplyNonResolutionSettings();
	}
	Stage::KeepPictureSmall(); // before Try, which may ask for something else
	FString Line; // -StageSet=r.One=1+r.Two=0 tries engine settings, in the packaged app too
	if (FParse::Value(FCommandLine::Get(), TEXT("StageSet="), Line)) Try(Line);

	FString Problem = Data.Load();
	APlayerController* Player = GetWorld()->GetFirstPlayerController();
	AStageCamera* Camera = Player ? Cast<AStageCamera>(Player->GetPawn()) : nullptr;
	AStageShow* Show = nullptr;
	if (Problem.IsEmpty())
	{
		Show = GetWorld()->SpawnActor<AStageShow>();
		Show->Begin(Data);
		Problem = Show->Look().Begin(); // the light demos play without it too
		if (Camera)
		{
			Camera->Begin(Show);
			Camera->GoTo(Data.Views[0], true);
		}
	}
	Lights = Show;
	AStageSky* Sky = GetWorld()->SpawnActor<AStageSky>();
	AStageLaser* Laser = GetWorld()->SpawnActor<AStageLaser>();
	AStageTent* Tent = GetWorld()->SpawnActor<AStageTent>();
	AStageSparkle* Sparkle = GetWorld()->SpawnActor<AStageSparkle>();
	AStageCrowd* Crowd = GetWorld()->SpawnActor<AStageCrowd>();
	AStageAnimals* Animals = GetWorld()->SpawnActor<AStageAnimals>();
	AStageFlight* Flight = GetWorld()->SpawnActor<AStageFlight>();
	AStageWorms* Worms = GetWorld()->SpawnActor<AStageWorms>();
	AStageFire* Fire = GetWorld()->SpawnActor<AStageFire>();
	AStageOpening* Opening = GetWorld()->SpawnActor<AStageOpening>();
	AStageDrums* Drums = GetWorld()->SpawnActor<AStageDrums>();
	const bool bHome = FStagePlace::IsHome(); // what only Why Not has never begins at another stage: nobody sees it, and IsThere() says that it is not there
	const auto Need = [&Problem](const FString& Missing) { if (Problem.IsEmpty()) Problem = Missing; }; // the stage shows without them too
	Need(Sky->Begin());
	AStagePlain* Plain = GetWorld()->SpawnActor<AStagePlain>();
	Plain->Mirror(Fire);
	Need(Plain->Begin(Show, Sky, Sparkle));
	Need(Sparkle->Begin(Show, Sky, Tent));
	if (bHome) Need(Laser->Begin(Show, Sky));
	if (bHome) Need(Tent->Begin(Show, Sky));
	Need(Crowd->Begin(Show, Sky));
	if (bHome) Need(Animals->Begin(Show, Sky, Crowd));
	Need(Flight->Begin(Data, Camera, Show, Sky, Laser, {Sky, Laser, Tent, Sparkle, Crowd, Animals, Fire}));
	if (bHome) Need(Worms->Begin(Camera, Sky, Sparkle, Flight, Show));
	if (bHome) Need(Fire->Begin(Sky));
	if (bHome) Need(Opening->Begin(Data, Camera, Show, Laser, Flight, Worms));
	else Need(GetWorld()->SpawnActor<AStageTrees>()->Begin(Sky));
	Drums->Begin(Data, Show);
	AStageLyrics* Lyrics = GetWorld()->SpawnActor<AStageLyrics>();
	if (bHome) Lyrics->Begin(Camera, Fire);
	if (Show && bHome && SDevBar::IsOn() && !FLastPicked::Read(FLastPicked::SavedChapters).IsEmpty()) Show->UseSaved(true);
	Update = MakeShared<FStageUpdate>();
	Usage = MakeShared<FStageUsage>();
	Overlay = SNew(SStageOverlay, Data, Camera, Show, Sky, Problem).Laser(Laser).Tent(Tent).Crowd(Crowd).Animals(Animals).Flight(Flight).Worms(Worms).Fire(Fire).Lyrics(Lyrics).Opening(Opening).Drums(Drums).Update(Update).Usage(Usage);
	GetWorld()->GetGameViewport()->AddViewportWidgetContent(Overlay.ToSharedRef());
	if (bHome) Plan = MakeShared<FPlanMode>(Overlay.ToSharedRef(), Show, Camera);
	if (Player)
	{
		Player->SetInputMode(FInputModeUIOnly().SetWidgetToFocus(Overlay));
		Player->SetShowMouseCursor(true);
	}
	if (FParse::Param(FCommandLine::Get(), TEXT("StageTest")) && !Data.Views.IsEmpty()) Pictures = 0;
	bDay = FParse::Param(FCommandLine::Get(), TEXT("StageDay"));
	if (bDay) GetWorld()->SpawnActor<ADayPictures>()->Begin(Data, Camera, Sky, Laser, Show, Flight, Worms);
	Began = FPlatformTime::Seconds();
	Control = MakeShared<FStageControl>(Data, Camera, Show, Sky, Laser, Tent, Crowd, Animals, Flight, Worms, Fire, Lyrics, Opening, Drums, Overlay.ToSharedRef(), Plan, Update.ToSharedRef(), Usage.ToSharedRef());
	if (!bHome) return;
	if (AStageOpening::ComesAtStart() && (FStagePlace::IsFirstLevel() || AStageOpening::IsFirst())) Opening->Play(AStageOpening::IsFirst()); // not for somebody who only comes back from another stage
	Overlay->Greet();
}

void AStageGame::EndPlay(const EEndPlayReason::Type Reason)
{
	Control.Reset(); // takes control.json away
	if (GConfig) GConfig->Flush(false, GGameUserSettingsIni); // the size of the window, see Sharp.cpp
	Plan.Reset();
	if (UGameViewportClient* View = GetWorld() ? GetWorld()->GetGameViewport() : nullptr) // another stage may come after this one, with an overlay of its own
	{
		if (Overlay) View->RemoveViewportWidgetContent(Overlay.ToSharedRef());
		View->bDisableWorldRendering = false; // a pause ends here
	}
	Overlay.Reset();
	Update.Reset();
	Super::EndPlay(Reason);
}

void AStageGame::Tick(float Seconds)
{
	Super::Tick(Seconds);
	Stage::KeepPictureSmall();
	Stage::KeepWindowSize();
	FStagePlace::Tick(GetWorld());
	// Nobody sees more than that. In a test it would only spoil the numbers
	const bool bInSight = Stage::IsWindowInSight();
	bCovered |= !bInSight;
	if (Plan) Plan->Tick();
	const float Most = Plan && Plan->IsOpen() ? (bInSight ? 60 : 10) : Overlay && Overlay->IsPaused() ? 10 : bInSight || Pictures >= 0 || bDay ? 0 : 30;
	if (GEngine->GetMaxFPS() != Most) GEngine->SetMaxFPS(Most);
	if (Control) Control->Tick();
	if (Update && Overlay) Update->Tick(Overlay->IsShowRunning());
	if (Usage && Overlay) Usage->Tick([this, bInSight]
	{
		FStageUsage::FNow Now;
		const bool bPlans = Plan && Plan->IsOpen();
		Now.Using.Mode = Stage::ModeNames[int32(bPlans ? Stage::Mode::Planning : Overlay->ModeNow())];
		Now.Using.bDemo = Overlay->IsFlying();
		if (Lights.IsValid())
		{
			Now.Using.Who = Stage::RunnerNames[int32(Lights->Runs().Now())];
			const FLightLook& Look = Lights->Look();
			if (Look.Themes().IsValidIndex(Look.Theme())) Now.Using.Theme = TCHAR_TO_UTF8(*Look.Themes()[Look.Theme()].Name.ToString());
		}
		Now.ThereAfter = Overlay->ThereAfter();
		Now.bAgents = Overlay->HasAgents && Overlay->HasAgents();
		Now.bRuns = bInSight && !bPlans && !Overlay->IsPaused();
		return Now;
	});
	if (Pictures >= 0) Test();
	float At = 0; // -StagePauseAt=8 pauses after 8 seconds, to try that without a hand on the keys. Goes on after 8 more, and leaves a picture of the pause
	if (!FParse::Value(FCommandLine::Get(), TEXT("StagePauseAt="), At) || !Overlay) return;
	const double T = FPlatformTime::Seconds() - Began;
	const bool bWanted = T > At && T < At * 2;
	if (bWanted != bAsked)
	{
		bAsked = bWanted;
		Overlay->TogglePause();
		AtPicture = bWanted ? T + 2 : 0;
	}
	if (AtPicture > 0 && T > AtPicture)
	{
		AtPicture = 0;
		FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir() / TEXT("Pictures/paused.png"), true, false);
	}
}

void AStageGame::Try(const FString& Line)
{
	TArray<FString> Parts;
	Line.ParseIntoArray(Parts, TEXT("+"));
	for (const FString& Part : Parts)
	{
		FString Name, Value;
		if (!Part.Split(TEXT("="), &Name, &Value)) Name = Part;
		Tried.Emplace(Name, Value);
		IConsoleVariable* Setting = IConsoleManager::Get().FindConsoleVariable(*Name);
		if (Setting && !Value.IsEmpty()) Setting->Set(*Value, ECVF_SetByCode);
	}
}

/** What the engine says at the end of a test, because it can refuse a setting or change it back. */
FString AStageGame::InForce() const
{
	FString Out;
	for (const TPair<FString, FString>& Setting : Tried)
	{
		const IConsoleVariable* Found = IConsoleManager::Get().FindConsoleVariable(*Setting.Key);
		Out += Found ? FString::Printf(TEXT("%s: asked for %s, is %s\n"), *Setting.Key, *Setting.Value, *Found->GetString()) : FString::Printf(TEXT("%s: this engine has no such setting\n"), *Setting.Key);
	}
	return Out;
}

/** For app.sh test: 10 seconds to settle, then for every view 2 seconds to fly there, 4 seconds of measuring and a picture, and the end. */
void AStageGame::Test()
{
	const double T = FPlatformTime::Seconds() - Began - 10 - Pictures * 7;
	if (T > 2 && T <= 6) Times.Add(float(FApp::GetDeltaTime()));
	if (T > 6 && Times.Num())
	{
		Times.Sort();
		FString Light, Shader;
		for (TActorIterator<AStageShow> It(GetWorld()); It; ++It)
		{
			Light = It->StateLine();
			Shader = It->Shader();
		}
		FVector2D Window;
		GetWorld()->GetGameViewport()->GetViewportSize(Window);
		Result += FString::Printf(TEXT("%-18s %5.1f frames a second, slowest twentieth %.1f ms, %.0f x %.0f. %s. %s\n"), *Data.Views[Pictures].Name, 1 / Times[Times.Num() / 2], Times[Times.Num() * 19 / 20] * 1000, Window.X, Window.Y, *Light, *Shader);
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
	FFileHelper::SaveStringToFile(InForce() + (bCovered ? TEXT("The window was covered for a while, so the numbers may be too low\n") : TEXT("")) + Result, *(FPaths::ProjectSavedDir() / TEXT("Pictures/test.txt"))); // a file, because a shipping build writes no log
	FPlatformMisc::RequestExit(false);
}
