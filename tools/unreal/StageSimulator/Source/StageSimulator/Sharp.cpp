#include "Sharp.h"

#include "CoreGlobals.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "HAL/IConsoleManager.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Parse.h"
#include "Widgets/SWindow.h"

static TSharedPtr<SWindow> AppWindow() { return GEngine && GEngine->GameViewport ? GEngine->GameViewport->GetWindow() : nullptr; }

float Stage::ScreenFactor()
{
	const TSharedPtr<SWindow> Window = AppWindow();
	return Window ? FMath::Max(1.f, Window->GetDPIScaleFactor()) : 1.f;
}

FIntPoint Stage::PixelsOf(const FIntPoint& Units)
{
	const float Factor = ScreenFactor();
	return FIntPoint(FMath::RoundToInt(float(Units.X) * Factor), FMath::RoundToInt(float(Units.Y) * Factor));
}

void Stage::KeepPictureSmall()
{
	static float Done = 1;
	const float Factor = ScreenFactor();
	if (Factor == Done) return;
	// Beside the two thirds of StageGame.cpp. Unreal's text about this setting says that it does so by itself, but on the Mac the speed fell by 30 to 45 percent (30 December 2026)
	IConsoleVariable* const Setting = IConsoleManager::Get().FindConsoleVariable(TEXT("r.SecondaryScreenPercentage.GameViewport"));
	if (!Setting) return;
	Setting->Set(100 / Factor, ECVF_SetByCode);
	Done = Factor;
}

void Stage::KeepWindowSize()
{
#if PLATFORM_MAC
	static const TCHAR* const Section = TEXT("Window"); // in GameUserSettings.ini. Unreal keeps the size there too, but in pixels, which are another size on another screen
	static bool bFitted = false;
	static FIntPoint Kept = FIntPoint::ZeroValue;
	const TSharedPtr<SWindow> Window = AppWindow();
	UGameUserSettings* const Settings = GEngine ? GEngine->GetGameUserSettings() : nullptr;
	int32 Asked = 0;
	if (!Window || !Settings || !GConfig || FParse::Value(FCommandLine::Get(), TEXT("ResX="), Asked)) return;
	FVector2D Pixels = FVector2D::ZeroVector;
	GEngine->GameViewport->GetViewportSize(Pixels);
	if (Pixels.X < 1 || Pixels.Y < 1) return;
	const auto Keep = [](const FIntPoint& Units)
	{
		Kept = Units;
		GConfig->SetInt(Section, TEXT("Wide"), Units.X, GGameUserSettingsIni);
		GConfig->SetInt(Section, TEXT("High"), Units.Y, GGameUserSettingsIni);
	};
	if (!bFitted)
	{
		bFitted = true;
		FIntPoint Units;
		if (!GConfig->GetInt(Section, TEXT("Wide"), Units.X, GGameUserSettingsIni) || !GConfig->GetInt(Section, TEXT("High"), Units.Y, GGameUserSettingsIni) || Units.X < 1 || Units.Y < 1) Units = FIntPoint(1600, 900); // not the size that Unreal has kept: nobody knows whether those are units or pixels
		Keep(Units);
		const FIntPoint Wanted = PixelsOf(Units);
		if (Window->GetWindowMode() == EWindowMode::Windowed && (FMath::Abs(Pixels.X - Wanted.X) > 2 || FMath::Abs(Pixels.Y - Wanted.Y) > 2))
		{
			Settings->SetScreenResolution(Wanted);
			Settings->ApplyResolutionSettings(false);
		}
		Settings->SaveSettings(); // with what Keep has written
		return;
	}
	if (Window->GetWindowMode() != EWindowMode::Windowed) return;
	const float Factor = ScreenFactor();
	const FIntPoint Units(FMath::RoundToInt(Pixels.X / Factor), FMath::RoundToInt(Pixels.Y / Factor));
	if (Units != Kept) Keep(Units);
#endif
}
