using UnrealBuildTool;

public class StageApp : ModuleRules
{
	public StageApp(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "Json", "RenderCore", "RHI", "Slate", "SlateCore", "StageLight" });
		PublicFrameworks.AddRange(new string[] { "AppKit", "JavaScriptCore" });
	}
}
