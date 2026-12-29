// What goes with an error report, when somebody has said yes. docs/error-reports.md says it in full, for people. The page has the same words and steps in packages/viewer/src/reports.ts, and reports.test.ts compares the two. Knows nothing about Unreal.
#pragma once

#include <array>
#include <string>

namespace Stage
{
	/** Where the app sends to, Sentry calls it DSN. It only lets somebody send, and is made to be public. Empty: nothing is reported, and nobody is asked. */
	inline constexpr const char* ReportsAddress = "";

	/** The names of what goes with a report. Usage numbers have the same names for the same things. */
	inline constexpr std::array<const char*, 10> ReportTags{"from", "stage", "version", "system", "graphics", "mode", "who", "theme", "frames", "data"};

	/** Frames a second as a step: enough to see whether errors come with a slow picture. */
	inline const char* FramesStep(double Frames) { return Frames < 20 ? "under 20" : Frames < 40 ? "20 to 40" : Frames < 60 ? "40 to 60" : "60 or more"; }

	/** An error in words, without the folders of somebody's computer: they often have the name of a person in them. */
	inline std::string WithoutPaths(const std::string& Text)
	{
		std::string Out;
		size_t At = 0;
		const auto Letter = [&](size_t I) { return I < Text.size() && ((Text[I] >= 'a' && Text[I] <= 'z') || (Text[I] >= 'A' && Text[I] <= 'Z')); };
		while (At < Text.size())
		{
			const bool bStart = At == 0 || Text[At - 1] == ' ' || Text[At - 1] == '"' || Text[At - 1] == '\'' || Text[At - 1] == '(';
			const bool bMac = bStart && (Text[At] == '/' || Text.compare(At, 2, "~/") == 0), bWindows = bStart && ((Letter(At) && At + 2 < Text.size() && Text[At + 1] == ':' && (Text[At + 2] == '\\' || Text[At + 2] == '/')) || Text.compare(At, 2, "\\\\") == 0);
			if (!bMac && !bWindows)
			{
				Out += Text[At++];
				continue;
			}
			size_t End = Text.find_first_of("\"'\n)", At); // a folder can have spaces in its name, so all up to the end of the line goes
			if (End == std::string::npos) End = Text.size();
			Out += "<path>";
			At = End;
		}
		return Out;
	}
}
