using UnrealBuildTool;

public class StageStart : ModuleRules
{
	public StageStart(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicIncludePaths.Add(ModuleDirectory); // StageSimulator uses StageStart.h
		PrivateDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "ImageCore", "PreLoadScreen", "Slate", "SlateCore" });
	}
}
