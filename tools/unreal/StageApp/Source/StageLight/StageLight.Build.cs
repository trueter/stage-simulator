using System.IO;
using UnrealBuildTool;

public class StageLight : ModuleRules
{
	public StageLight(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicIncludePaths.Add(ModuleDirectory); // StageApp uses LedLight.h
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "RenderCore", "RHI" });
		PrivateDependencyModuleNames.AddRange(new string[] { "Renderer" });
		PrivateIncludePathModuleNames.Add("Shaders");
		// Only HideLights.cpp looks into the renderer itself
		foreach (string Folder in new string[] { "Private", "Internal" })
		{
			string Inside = Path.Combine(GetModuleDirectory("Renderer"), Folder);
			if (Directory.Exists(Inside)) PrivateIncludePaths.Add(Inside);
		}
	}
}
