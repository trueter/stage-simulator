#include "WindowSize.h"

#include "CoreGlobals.h"
#include "CoreMinimal.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Parse.h"

#if PLATFORM_MAC
#define FVector AppleFVector // the name is Unreal's too
#include <CoreGraphics/CoreGraphics.h>
#undef FVector

/** Pixels for each unit on the main screen, and its size in units. */
static float FactorOfScreen(FIntPoint& Units)
{
	const CGDirectDisplayID Screen = CGMainDisplayID();
	const CGDisplayModeRef Shows = CGDisplayCopyDisplayMode(Screen);
	if (!Shows) return 1;
	Units = FIntPoint(int32(CGDisplayModeGetWidth(Shows)), int32(CGDisplayModeGetHeight(Shows)));
	const float Factor = Units.X > 0 ? float(CGDisplayModeGetPixelWidth(Shows)) / float(Units.X) : 1.f;
	CGDisplayModeRelease(Shows);
	return FMath::Max(1.f, Factor);
}
#endif

void Stage::SizeWindowForScreen()
{
#if PLATFORM_MAC
	static const TCHAR* const Kept = TEXT("Window"); // as in Sharp.cpp, in units
	static const TCHAR* const Unreals = TEXT("/Script/Engine.GameUserSettings"); // in pixels
	int32 Mode = 2, Asked = 0;
	bool bSharp = false;
	if (GIsEditor || IsRunningCommandlet() || !GConfig || FParse::Value(FCommandLine::Get(), TEXT("ResX="), Asked)) return;
	GConfig->GetInt(Unreals, TEXT("FullscreenMode"), Mode, GGameUserSettingsIni);
	GConfig->GetBool(TEXT("/Script/Engine.UserInterfaceSettings"), TEXT("bAllowHighDPIInGameMode"), bSharp, GEngineIni);
	if (Mode != 2 || !bSharp || FParse::Param(FCommandLine::Get(), TEXT("nohighdpi"))) return; // 2 is a window
	FIntPoint Units, Room = FIntPoint::ZeroValue;
	const auto Read = [&Units](const TCHAR* Section, const TCHAR* Wide, const TCHAR* High) { return GConfig->GetInt(Section, Wide, Units.X, GGameUserSettingsIni) && GConfig->GetInt(Section, High, Units.Y, GGameUserSettingsIni) && Units.X > 0 && Units.Y > 0; };
	// Without a size of its own, the last app was one that was not sharp. There a pixel of Unreal was a unit
	if (!Read(Kept, TEXT("Wide"), TEXT("High")) && !Read(Unreals, TEXT("ResolutionSizeX"), TEXT("ResolutionSizeY"))) return;
	const float Factor = FactorOfScreen(Room);
	if (Room.X > 0 && Room.Y > 0) Units = FIntPoint(FMath::Min(Units.X, Room.X), FMath::Min(Units.Y, Room.Y));
	GConfig->SetInt(Kept, TEXT("Wide"), Units.X, GGameUserSettingsIni);
	GConfig->SetInt(Kept, TEXT("High"), Units.Y, GGameUserSettingsIni);
	const int32 Wide = FMath::RoundToInt(float(Units.X) * Factor), High = FMath::RoundToInt(float(Units.Y) * Factor);
	for (const TCHAR* Name : {TEXT("ResolutionSizeX"), TEXT("LastUserConfirmedResolutionSizeX")}) GConfig->SetInt(Unreals, Name, Wide, GGameUserSettingsIni);
	for (const TCHAR* Name : {TEXT("ResolutionSizeY"), TEXT("LastUserConfirmedResolutionSizeY")}) GConfig->SetInt(Unreals, Name, High, GGameUserSettingsIni);
	GConfig->Flush(false, GGameUserSettingsIni);
#endif
}
