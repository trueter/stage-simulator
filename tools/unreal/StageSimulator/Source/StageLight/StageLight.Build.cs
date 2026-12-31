using System.IO;
using UnrealBuildTool;

public class StageLight : ModuleRules
{
	public StageLight(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicIncludePaths.Add(ModuleDirectory); // StageSimulator uses LedLight.h
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "RenderCore", "RHI" });
		PrivateDependencyModuleNames.AddRange(new string[] { "Renderer" });
		if (Target.Platform == UnrealTargetPlatform.Mac) PublicFrameworks.Add("CoreGraphics"); // for WindowSize.cpp
		// Only HideLights.cpp looks into the renderer itself. Its headers want to find the same as in Renderer.Build.cs
		PrivateIncludePathModuleNames.AddRange(new string[] { "Shaders", "ApplicationCore", "EyeTracker", "HeadMountedDisplay", "MaterialShaderQualitySettings", "StateStream", "TraceLog" });
		if (Target.bBuildEditor) PrivateIncludePathModuleNames.AddRange(new string[] { "GeometryCore", "NaniteUtilities", "TargetPlatform" });
		PrivateIncludePaths.Add(Path.Combine(EngineDirectory, "Shaders", "Private"));
		foreach (string Folder in new string[] { "Private", "Internal" })
		{
			string Inside = Path.Combine(GetModuleDirectory("Renderer"), Folder);
			if (Directory.Exists(Inside)) PrivateIncludePaths.Add(Inside);
		}
	}
}
