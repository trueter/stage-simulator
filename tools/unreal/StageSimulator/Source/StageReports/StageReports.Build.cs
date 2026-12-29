using UnrealBuildTool;

/** Only built where sentry.ts has fetched Sentry's plugin: StageSimulator.Build.cs asks for it then, and nothing else does. */
public class StageReports : ModuleRules
{
	public StageReports(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicIncludePaths.Add(ModuleDirectory); // StageSimulator uses Sender.h
		PrivateDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "Sentry" });
	}
}
