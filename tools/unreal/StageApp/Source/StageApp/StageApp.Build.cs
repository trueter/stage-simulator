using UnrealBuildTool;

public class StageApp : ModuleRules
{
	public StageApp(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "ApplicationCore", "Core", "CoreUObject", "Engine", "HTTP", "ImageCore", "InputCore", "Json", "MeshDescription", "RenderCore", "RHI", "Slate", "SlateCore", "StageLight", "StaticMeshDescription" });
		if (Target.Platform == UnrealTargetPlatform.Win64)
		{
			bUseUnity = false; // so that the Windows headers in LightSockets.cpp and others stay in there
			PublicSystemLibraries.AddRange(new string[] { "ws2_32.lib", "iphlpapi.lib", "dwmapi.lib", "gdi32.lib" });
		}
		if (Target.Platform == UnrealTargetPlatform.Mac) PublicFrameworks.AddRange(new string[] { "AppKit", "JavaScriptCore" });
	}
}
