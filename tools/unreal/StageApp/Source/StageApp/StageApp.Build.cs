using UnrealBuildTool;

public class StageApp : ModuleRules
{
	public StageApp(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "Json", "RenderCore", "RHI", "Slate", "SlateCore", "StageLight" });
		if (Target.Platform == UnrealTargetPlatform.Win64)
		{
			bUseUnity = false; // so that the Windows headers in LightSockets.cpp and ProcessorTime.cpp stay in there
			PublicSystemLibraries.AddRange(new string[] { "ws2_32.lib", "iphlpapi.lib" });
		}
	}
}
