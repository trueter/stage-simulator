using UnrealBuildTool;

public class StageSimulatorEditorTarget : TargetRules
{
	public StageSimulatorEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("StageSimulator");
	}
}
