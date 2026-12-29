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
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "DayPictures.h"
#include "DevBar.h"
#include "LastPicked.h"
#include "Plan/PlanMode.h"
#include "StageCamera.h"
#include "StageControl.h"
#include "StageAnimals.h"
#include "StageCrowd.h"
#include "StageFire.h"
#include "StageFlight.h"
#include "StageLaser.h"
#include "StageLyrics.h"
#include "StageOpening.h"
#include "StageOverlay.h"
#include "StagePlain.h"
#include "StageReports.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageSparkle.h"
#include "StageTent.h"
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
	if (UGameUserSettings* Settings = GEngine->GetGameUserSettings()) // as measured for an M1 Max: high instead of epic, and two thirds of the resolution
	{
		Settings->SetOverallScalabilityLevel(2);
		Settings->SetResolutionScaleValueEx(67);
		Settings->SetVSyncEnabled(false);
		Settings->ApplyNonResolutionSettings();
	}
	FString Line; // -StageSet=r.One=1+r.Two=0 tries engine settings, in the packaged app too
	if (FParse::Value(FCommandLine::Get(), TEXT("StageSet="), Line)) Try(Line);

	Reports = MakeShared<FStageReports>();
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
	for (const FString& Missing : {Sky->Begin(), GetWorld()->SpawnActor<AStagePlain>()->Begin(Show, Sky, Sparkle), Sparkle->Begin(Show, Sky, Tent), Laser->Begin(Show, Sky), Tent->Begin(Show, Sky), Crowd->Begin(Show, Sky), Animals->Begin(Show, Sky, Crowd), Flight->Begin(Data, Camera, Show, Sky, Laser, {Sky, Laser, Tent, Sparkle, Crowd, Animals, Fire}), Worms->Begin(Camera, Sky, Sparkle, Flight, Show), Fire->Begin(Sky), Opening->Begin(Data, Camera, Show, Laser, Flight, Worms)}) // the stage shows without them too
		if (Problem.IsEmpty()) Problem = Missing;
	AStageLyrics* Lyrics = GetWorld()->SpawnActor<AStageLyrics>();
	Lyrics->Begin(Camera, Fire);
	if (Show && SDevBar::IsOn() && !FLastPicked::Read(FLastPicked::SavedChapters).IsEmpty()) Show->UseSaved(true);
	Update = MakeShared<FStageUpdate>();
	Usage = MakeShared<FStageUsage>();
	Reports->Report(Problem);
	Overlay = SNew(SStageOverlay, Data, Camera, Show, Sky, Problem).Laser(Laser).Tent(Tent).Crowd(Crowd).Animals(Animals).Flight(Flight).Worms(Worms).Fire(Fire).Lyrics(Lyrics).Opening(Opening).Update(Update).Usage(Usage).Reports(Reports);
	GetWorld()->GetGameViewport()->AddViewportWidgetContent(Overlay.ToSharedRef());
	Plan = MakeShared<FPlanMode>(Overlay.ToSharedRef(), Show, Camera);
	if (Player)
	{
		Player->SetInputMode(FInputModeUIOnly().SetWidgetToFocus(Overlay));
		Player->SetShowMouseCursor(true);
	}
	if (FParse::Param(FCommandLine::Get(), TEXT("StageTest")) && !Data.Views.IsEmpty()) Pictures = 0;
	bDay = FParse::Param(FCommandLine::Get(), TEXT("StageDay"));
	if (bDay) GetWorld()->SpawnActor<ADayPictures>()->Begin(Data, Camera, Sky, Laser, Show, Flight, Worms);
	Began = FPlatformTime::Seconds();
	Control = MakeShared<FStageControl>(Data, Camera, Show, Sky, Laser, Tent, Crowd, Animals, Flight, Worms, Fire, Lyrics, Opening, Overlay.ToSharedRef(), Plan, Update.ToSharedRef(), Usage.ToSharedRef(), Reports.ToSharedRef());
	if (AStageOpening::ComesAtStart()) Opening->Play(AStageOpening::IsFirst());
	Overlay->Greet();
}

void AStageGame::EndPlay(const EEndPlayReason::Type Reason)
{
	Control.Reset(); // takes control.json away
	Super::EndPlay(Reason);
}

void AStageGame::Tick(float Seconds)
{
	Super::Tick(Seconds);
	// Nobody sees more than that. In a test it would only spoil the numbers
	const bool bInSight = Stage::IsWindowInSight();
	bCovered |= !bInSight;
	if (Plan) Plan->Tick();
	const float Most = Plan && Plan->IsOpen() ? (bInSight ? 60 : 10) : Overlay && Overlay->IsPaused() ? 10 : bInSight || Pictures >= 0 || bDay ? 0 : 30;
	if (GEngine->GetMaxFPS() != Most) GEngine->SetMaxFPS(Most);
	if (Control) Control->Tick();
	if (Update && Overlay) Update->Tick(Overlay->IsShowRunning());
	const auto Using = [this]
	{
		Stage::Using Now;
		Now.Mode = Stage::ModeNames[int32(Plan && Plan->IsOpen() ? Stage::Mode::Planning : Overlay->ModeNow())];
		Now.bDemo = Overlay->IsFlying();
		if (Lights.IsValid())
		{
			Now.Who = Stage::RunnerNames[int32(Lights->Runs().Now())];
			const FLightLook& Look = Lights->Look();
			if (Look.Themes().IsValidIndex(Look.Theme())) Now.Theme = TCHAR_TO_UTF8(*Look.Themes()[Look.Theme()].Name.ToString());
		}
		return Now;
	};
	const auto Agents = [this] { return Overlay->HasAgents && Overlay->HasAgents(); };
	const auto Runs = [this, bInSight] { return bInSight && !(Plan && Plan->IsOpen()) && !Overlay->IsPaused(); };
	if (Usage && Overlay) Usage->Tick([&]
	{
		FStageUsage::FNow Now;
		Now.Using = Using();
		Now.ThereAfter = Overlay->ThereAfter();
		Now.bAgents = Agents();
		Now.bRuns = Runs();
		return Now;
	});
	if (Reports && Overlay) Reports->Tick([&]
	{
		FStageReports::FNow Now;
		Now.Using = Using();
		const Stage::Status In = Lights.IsValid() ? Lights->Incoming() : Stage::Status();
		Now.Data = !In.IsSending() ? TEXT("none") : In.Sacn >= In.ArtNet ? TEXT("sACN") : TEXT("Art-Net");
		FVector2D Window;
		GetWorld()->GetGameViewport()->GetViewportSize(Window);
		Now.Window = FString::Printf(TEXT("%.0f x %.0f"), Window.X, Window.Y);
		Now.bAgents = Agents();
		Now.bRuns = Runs();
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
