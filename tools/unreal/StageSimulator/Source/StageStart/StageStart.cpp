#include "StageStart.h"

#include "Brushes/SlateColorBrush.h"
#include "Engine/Texture2D.h"
#include "ImageCore.h"
#include "ImageUtils.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/CoreDelegates.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "PreLoadScreenBase.h"
#include "PreLoadScreenManager.h"
#include "Styling/SlateBrush.h"
#include "UObject/StrongObjectPtr.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SScaleBox.h"

/** The engine shows it on a thread of its own from here until the stage has been built, so it must not touch anything that changes meanwhile. */
class FStartScreen : public FPreLoadScreenBase
{
public:
	explicit FStartScreen(const FSlateBrush* Picture)
	{
		Black = FSlateColorBrush(FLinearColor::Black);
		Widget = SNew(SBorder).BorderImage(&Black).Padding(0).HAlign(HAlign_Fill).VAlign(VAlign_Fill)
		[
			SNew(SScaleBox).Stretch(EStretch::ScaleToFill)[SNew(SImage).Image(Picture)]
		];
	}
	virtual EPreLoadScreenTypes GetPreLoadScreenType() const override { return EPreLoadScreenTypes::EngineLoadingScreen; }
	virtual TSharedPtr<SWidget> GetWidget() override { return Widget; }
	virtual const TSharedPtr<const SWidget> GetWidget() const override { return Widget; }

private:
	FSlateBrush Black;
	TSharedPtr<SWidget> Widget;
};

class FStageStart : public IModuleInterface
{
public:
	virtual void StartupModule() override
	{
		if (GIsEditor || IsRunningCommandlet() || !FApp::CanEverRender()) return;
		for (const TCHAR* Test : {TEXT("StageTest"), TEXT("StageDay"), TEXT("StagePlanTest")})
			if (FParse::Param(FCommandLine::Get(), Test)) return;
		if (!Read()) return;
		FCoreDelegates::OnPreExit.AddRaw(this, &FStageStart::LetGo); // while there are still textures
		FPreLoadScreenManager* Manager = FPreLoadScreenManager::Get();
		if (!Manager) return;
		Screen = MakeShared<FStartScreen>(&Brush);
		Manager->RegisterPreLoadScreen(Screen);
		Manager->OnPreLoadScreenManagerCleanUp.AddLambda([this] { Screen.Reset(); });
	}
	virtual void ShutdownModule() override { FCoreDelegates::OnPreExit.RemoveAll(this); }

	const FSlateBrush* Its() const { return Texture.IsValid() ? &Brush : nullptr; }
	void LetGo()
	{
		Brush.SetResourceObject(nullptr);
		Texture.Reset();
	}

private:
	bool Read()
	{
		TArray64<uint8> File;
		FImage Image;
		if (!FFileHelper::LoadFileToArray(File, *(FPaths::ProjectContentDir() / TEXT("Data/start.jpg"))) || !FImageUtils::DecompressImage(File.GetData(), File.Num(), Image)) return false;
		Image.ChangeFormat(ERawImageFormat::BGRA8, EGammaSpace::sRGB);
		FString Wears; // as LastPicked in StageSimulator keeps it, which is not there yet
		if (GConfig) GConfig->GetString(TEXT("LastPicked"), TEXT("Theme"), Wears, GGameUserSettingsIni);
		if (!Wears.IsEmpty() && Wears != TEXT("Why Not")) // the picture shows the stage in the desert. With a theme it opens out of the dark instead
			for (int64 I = 0; I < Image.RawData.Num(); I++) Image.RawData[I] = I % 4 == 3 ? 255 : 0;
		UTexture2D* const New = UTexture2D::CreateTransient(Image.SizeX, Image.SizeY, PF_B8G8R8A8, TEXT("StartPicture"), Image.RawData);
		if (!New) return false;
		Texture.Reset(New);
		New->SRGB = true;
		New->UpdateResource();
		Brush.SetResourceObject(New);
		Brush.ImageSize = FVector2D(Image.SizeX, Image.SizeY);
		Brush.DrawAs = ESlateBrushDrawType::Image;
		return true;
	}

	TStrongObjectPtr<UTexture2D> Texture;
	FSlateBrush Brush;
	TSharedPtr<FStartScreen> Screen;
};

static FStageStart* Module() { return FModuleManager::GetModulePtr<FStageStart>("StageStart"); }

const FSlateBrush* Stage::StartPicture()
{
	const FStageStart* const Its = Module();
	return Its ? Its->Its() : nullptr;
}

void Stage::LetGoOfStartPicture()
{
	if (FStageStart* const Its = Module()) Its->LetGo();
}

IMPLEMENT_MODULE(FStageStart, StageStart);
