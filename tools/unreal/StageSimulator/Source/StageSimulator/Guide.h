// The words of the guide and when a step of it is done. The page has the same in packages/viewer/src/guide.ts, and guide.test.ts compares the words. Knows nothing about Unreal.
#pragma once

#include <cmath>

namespace Stage
{
	struct GuideStep
	{
		const char* Title;
		const char* Says;
		const char* Done; // once somebody has done it, or nothing
	};
	inline constexpr GuideStep GuideSteps[] = {
		{"Go anywhere", "Drag the picture to turn round the stage. Press 1 to 9 to fly to a view.", "That is it. 0 brings you back to the first view."},
		{"One stage, three modes", "Stage is for the show. Planning has every size, and many are still estimates. DMX has the channels of the lights. Open one.", "Press Stage to go back to the show."},
		{"Choose who runs the lights", "You, the music, a demo or MadMapper. Try another one.", "What is below changes with it, so you only see what works right now."},
		{"Have a look around", "H shows every key, and this guide again. The buttons fade while the mouse rests. Move it and they come back.", ""},
	};
	/** Step 2, once somebody has been in another mode and is back in Stage. */
	inline constexpr const char* GuideBack = "That is it. You are back at the show.";
	inline constexpr int GuideCount = 4;

	/** What the guide watches to see that somebody has done a thing. Metres. */
	struct GuideSeen
	{
		double Eye[3] = {}, Look[3] = {};
		int Mode = 0, Runner = 0; // in the order of Modes.h
	};

	inline bool HasDone(int Step, const GuideSeen& Was, const GuideSeen& Now)
	{
		constexpr double Moved = .3;
		const auto Far = [](const double (&A)[3], const double (&B)[3]) { return std::sqrt((A[0] - B[0]) * (A[0] - B[0]) + (A[1] - B[1]) * (A[1] - B[1]) + (A[2] - B[2]) * (A[2] - B[2])); };
		if (Step == 0) return Far(Was.Eye, Now.Eye) > Moved || Far(Was.Look, Now.Look) > Moved;
		if (Step == 1) return Now.Mode != 0;
		return Step == 2 && Now.Runner != Was.Runner;
	}
}
