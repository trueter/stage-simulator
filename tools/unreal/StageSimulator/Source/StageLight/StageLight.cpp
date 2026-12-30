// A part of the app of its own, because Unreal wants to know its own shaders before the game itself is loaded.
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "OldSettings.h"
#include "ShaderCore.h"
#include "WindowSize.h"

class FStageLightModule : public IModuleInterface
{
	virtual void StartupModule() override
	{
		Stage::TakeOldSettings(); // nothing of the app runs earlier
		Stage::SizeWindowForScreen(); // after that, because the old settings have a size too
		const FString Folder = FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("Shaders"));
		if (FPaths::DirectoryExists(Folder)) AddShaderSourceDirectoryMapping(TEXT("/Stage"), Folder); // the packaged app has them translated already
	}
};

IMPLEMENT_MODULE(FStageLightModule, StageLight);
