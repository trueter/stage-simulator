#include "DayPictures.h"

#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformTime.h"
#include "Misc/App.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "StageCamera.h"
#include "StageFlight.h"
#include "StageLaser.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageWorms.h"
#include "UnrealClient.h"

ADayPictures::ADayPictures() { PrimaryActorTick.bCanEverTick = true; }

/** Metres with y up, as in the views of the stage page. */
static FStageView ViewOf(const TCHAR* Name, const FVector& At, const FVector& Look, double Fov)
{
	FStageView View;
	View.Name = Name;
	View.At = FVector(At.X, At.Z, At.Y) * 100;
	View.Look = FVector(Look.X, Look.Z, Look.Y) * 100;
	View.Fov = Fov;
	return View;
}

void ADayPictures::Begin(const FStageData& Data, AStageCamera* InCamera, AStageSky* InSky, AStageLaser* InLaser, AStageShow* InShow, AStageFlight* InFlight, AStageWorms* InWorms)
{
	Camera = InCamera;
	Sky = InSky;
	Laser = InLaser;
	Show = InShow;
	Flight = InFlight;
	Worms = InWorms;
	Began = FPlatformTime::Seconds();
	const auto Add = [&](const FStageView& From, const TArray<FString>& Only)
	{
		for (const AStageSky::FMoment& Moment : InSky->Moments())
			if (Only.IsEmpty() || Only.Contains(Moment.Name.ToString())) Stops.Add({From, Moment.Hour, From.Name + TEXT(", ") + Moment.Name.ToString()});
	};
	for (const FStageView& From : Data.Views)
		if (From.Name == TEXT("Crowd") || From.Name == TEXT("Outside")) Add(From, {});
	Add(ViewOf(TEXT("Disco balls"), FVector(-.6, 1.7, 3.6), FVector(0, 3.05, .3), 42), {TEXT("Midday"), TEXT("Sunset"), TEXT("Night")});
	Add(ViewOf(TEXT("Candles"), FVector(-2.1, 1.6, 11.3), FVector(-3.2, .95, 9.4), 45), {TEXT("Dusk"), TEXT("Night")});
	Add(ViewOf(TEXT("People"), FVector(5.6, 1.7, 8.6), FVector(-.4, 1, 3.6), 44), {TEXT("Midday"), TEXT("Sunset"), TEXT("Night")});
	Add(ViewOf(TEXT("East"), FVector(0, 2, 22), FVector(4, 5, 60), 50), {TEXT("Dawn"), TEXT("Sunrise"), TEXT("Afternoon"), TEXT("Night")});
	Add(ViewOf(TEXT("West"), FVector(4, 2, -16), FVector(-10, 5, -56), 50), {TEXT("Midday"), TEXT("Sunset"), TEXT("Dusk")});
	Add(ViewOf(TEXT("Up"), FVector(0, 2, 16), FVector(-8, 14, 26), 60), {TEXT("Midday"), TEXT("Night")});
	struct FOther { const TCHAR* Key; TArray<FString> Value; }; // a TPair takes no list on Windows
	const FOther Others[] = {
		{TEXT("Streets"), {TEXT("Midday"), TEXT("Dusk"), TEXT("Night")}}, {TEXT("From above"), {TEXT("Midday")}}, {TEXT("Open plain"), {TEXT("Afternoon")}}, {TEXT("Sunrise"), {TEXT("Sunrise")}},
		{TEXT("Sunset"), {TEXT("Sunset")}}, {TEXT("Runners' mountain"), {TEXT("Afternoon")}}, {TEXT("Lounge"), {TEXT("Dusk")}}, {TEXT("Night sky"), {TEXT("Night")}}};
	for (const auto& Other : Others)
		for (const FStageView& From : Data.MoreViews)
			if (From.Name == Other.Key) Add(From, Other.Value);
	const FStageView Dance = ViewOf(TEXT("Laser"), FVector(3.5, 1.7, 9), FVector(-.5, 3.4, 0), 62);
	Stops.Add({Dance, 22, TEXT("Without the laser"), -1}); // to see what it costs
	for (int32 I = 0; I < InLaser->Patterns().Num(); I++) Stops.Add({Dance, 22, TEXT("Laser, ") + InLaser->Patterns()[I].ToString(), I});
	const FStageView Roof = ViewOf(TEXT("Tent"), FVector(1.5, 1.7, 8), FVector(-.5, 5, -1), 70);
	Stops.Add({Roof, 12.5, TEXT("Tent, midday"), -1}); // the sun comes through the cloth
	Stops.Add({Roof, 23, TEXT("Tent without a video"), -1});
	for (int32 I = 1; I <= 3; I++) Stops.Add({Roof, 23, FString::Printf(TEXT("Tent, light demo %d"), I), -1, I});
	for (const double Second : {15., 45., 68., 100., 112., 140., 170., 195.}) Stops.Add({FStageView(), 0, FString::Printf(TEXT("Demo flight, %.0f s"), Second), 0, -1, Second});
	const struct { const TCHAR* Name; double Hour, Second; } Dunes[] = {{TEXT("Dune, midday"), 12.5, 8}, {TEXT("Dune, sunset"), 18.3, 19.6}, {TEXT("Dune, night"), 23, 22.2}, {TEXT("Dune, afternoon"), 16, 21.9}}; // it looks round, leaps, and lands twice
	for (const auto& Dune : Dunes) Stops.Add({InWorms->View(), Dune.Hour, Dune.Name, -1, 1, -1, Dune.Second});
}

void ADayPictures::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (Stops.IsEmpty() || !Camera.IsValid() || !Sky.IsValid() || !Laser.IsValid()) return;
	const double T = FPlatformTime::Seconds() - Began - Before;
	const int32 Stop = T < 0 ? -1 : int32(T / Stay);
	const double Here = T - Stop * Stay;
	if (Stop != At)
	{
		At = Stop;
		Times.Reset();
		bTaken = false;
		if (!Stops.IsValidIndex(At))
		{
			FFileHelper::SaveStringToFile(Result, *(FPaths::ProjectSavedDir() / TEXT("Pictures/test.txt")));
			FPlatformMisc::RequestExit(false);
			return;
		}
		if (Stops[At].Second < 0) Sky->SetHour(Stops[At].Hour);
		Laser->TurnOn(Stops[At].Pattern >= 0);
		Laser->SetPattern(Stops[At].Pattern);
		if (Show.IsValid() && Stops[At].Demo >= 0) Show->Pick(Stops[At].Demo); // nothing puts it back: after these stops come only those that pick a demo of their own
		if (Flight.IsValid() && Stops[At].Second >= 0) // it flies on, and is there when the picture is taken
		{
			Flight->Stop();
			Flight->Play();
			Flight->Seek(Stops[At].Second - Settle - Measure);
		}
		if (Worms.IsValid() && Stops[At].Dune >= 0)
		{
			Worms->Play();
			Worms->Seek(Stops[At].Dune - Settle - Measure);
		}
	}
	if (At < 0) return;
	if (Stops[At].Second < 0) Camera->GoTo(Stops[At].View, true); // every time, so that a hand on the mouse moves nothing
	if (Here > Settle && Here <= Settle + Measure) Times.Add(float(FApp::GetDeltaTime()));
	if (Here <= Settle + Measure || bTaken || Times.IsEmpty()) return;
	bTaken = true;
	Times.Sort();
	FVector2D Window;
	GetWorld()->GetGameViewport()->GetViewportSize(Window);
	Result += FString::Printf(TEXT("%02d %-20s %s  %5.1f frames a second, slowest twentieth %.1f ms, %.0f x %.0f\n"), At + 1, *Stops[At].Name, *Sky->ClockText().ToString(), 1 / Times[Times.Num() / 2], Times[Times.Num() * 19 / 20] * 1000, Window.X, Window.Y);
	FScreenshotRequest::RequestScreenshot(FPaths::ProjectSavedDir() / FString::Printf(TEXT("Pictures/day_%02d.png"), At + 1), false, false);
}
