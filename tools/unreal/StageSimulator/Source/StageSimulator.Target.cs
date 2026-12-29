using UnrealBuildTool;

public class StageSimulatorTarget : TargetRules
{
	public StageSimulatorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("StageSimulator");
	}
}
