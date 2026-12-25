using UnrealBuildTool;

public class StageApp : ModuleRules
{
	public StageApp(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "ApplicationCore", "Core", "CoreUObject", "Engine", "InputCore", "Json", "RenderCore", "RHI", "Slate", "SlateCore", "StageLight" });
		if (Target.Platform == UnrealTargetPlatform.Mac) PublicFrameworks.AddRange(new string[] { "AppKit", "JavaScriptCore" });
	}
}
