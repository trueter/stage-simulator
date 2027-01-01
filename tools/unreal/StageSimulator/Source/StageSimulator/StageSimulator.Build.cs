using System.IO;
using UnrealBuildTool;

public class StageSimulator : ModuleRules
{
	public StageSimulator(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "ApplicationCore", "Core", "CoreUObject", "Engine", "HTTP", "ImageCore", "InputCore", "Json", "MeshDescription", "RenderCore", "RHI", "Slate", "SlateCore", "StageLight", "StageStart", "StaticMeshDescription" });
		if (Target.Platform == UnrealTargetPlatform.Win64)
		{
			bUseUnity = false; // so that the Windows headers in LightSockets.cpp and others stay in there
			PublicSystemLibraries.AddRange(new string[] { "ws2_32.lib", "iphlpapi.lib", "dwmapi.lib", "gdi32.lib", "ole32.lib", "runtimeobject.lib", "usp10.lib" });
		}
		if (Target.Platform == UnrealTargetPlatform.Mac) PublicFrameworks.AddRange(new string[] { "AppKit", "ApplicationServices", "AVFoundation", "CoreAudio", "CoreGraphics", "CoreText", "JavaScriptCore" });
		// Linux needs no more libraries here: SoundIn.cpp and DemoScript.cpp look for theirs while the app runs
		// velopack.ts fetches it. Without it the app is the same, but cannot replace itself. Updater.cpp loads the library when the app runs. Not on Linux, where Velopack only knows AppImages
		string Velopack = Path.Combine(ModuleDirectory, "..", "..", "ThirdParty", "Velopack");
		if (Target.Platform != UnrealTargetPlatform.Linux && File.Exists(Path.Combine(Velopack, "Velopack.h")))
		{
			PublicSystemIncludePaths.Add(Velopack);
			RuntimeDependencies.Add("$(ProjectDir)/ThirdParty/Velopack/" + (Target.Platform == UnrealTargetPlatform.Win64 ? "velopack.dll" : "velopack.dylib"), StagedFileType.NonUFS);
		}
	}
}
