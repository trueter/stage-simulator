// What the app may count when somebody has said yes, and when it tells a thing. Nothing else may be sent. The page has the same in packages/viewer/src/usage.ts, and usage.test.ts compares the two. Knows nothing about Unreal.
#pragma once

#include <cmath>
#include <cstdlib>
#include <set>
#include <string>
#include <utility>
#include <vector>

namespace Stage
{
	/** Only lets somebody send. PostHog makes it to be public. Empty: nothing is counted, and nobody is asked. */
	inline constexpr const char* UsageToken = "phc_vVPHDjzBgtGbAhU3MvbXGEPVLrSg8sgxD6wcVox2s5UY";
	inline constexpr const char* UsageAddress = "https://eu.i.posthog.com/batch/";

	inline constexpr const char* UsageOpened = "stage opened";
	inline constexpr const char* UsageMode = "mode opened";
	inline constexpr const char* UsageWho = "lights run by";
	inline constexpr const char* UsageTheme = "theme chosen";
	inline constexpr const char* UsageDemo = "demo started";
	inline constexpr const char* UsageSpeed = "picture speed";
	/** After how many seconds the frames are counted, and for how long. */
	inline constexpr double FramesAfter = 20, FramesLong = 30;
	/** A frame that takes longer than this many milliseconds is felt as a jerk. */
	inline constexpr double SlowFrame = 34;

	/** How things are now, in the words that people see. */
	struct Using
	{
		std::string Mode, Who, Theme;
		bool bDemo = false;
	};

	/** Tells what somebody has tried since the start. Each thing once, however often they come back to it. */
	class UsageWatch
	{
	public:
		explicit UsageWatch(const Using& First) : Told{"mode " + First.Mode, "who " + First.Who, "theme " + First.Theme} {}

		/** An event and its value for each thing that is new. */
		std::vector<std::pair<std::string, std::string>> Look(const Using& Now)
		{
			std::vector<std::pair<std::string, std::string>> News;
			const auto Tell = [&](const std::string& Key, const char* Event, const std::string& Value)
			{
				if (Told.insert(Key).second) News.emplace_back(Event, Value);
			};
			Tell("mode " + Now.Mode, UsageMode, Now.Mode);
			Tell("who " + Now.Who, UsageWho, Now.Who);
			Tell("theme " + Now.Theme, UsageTheme, Now.Theme);
			if (Now.bDemo) Tell("demo", UsageDemo, "");
			return News;
		}

	private:
		std::set<std::string> Told;
	};

	/** The main number of the system out of what it says itself: "15.5.0" is 15, "10.0.22631.1.256.64bit" is Windows 11. Windows still calls that 10, and counts on from 22000. */
	inline std::string UsageSystemVersion(bool bWindows, const std::string& Full)
	{
		const std::string Main = Full.substr(0, Full.find_first_not_of("0123456789"));
		if (Main.empty()) return "unknown";
		if (!bWindows || Main != "10") return Main;
		const size_t Dot = Full.find('.'), Next = Dot == std::string::npos ? Dot : Full.find('.', Dot + 1);
		return Next != std::string::npos && std::atoi(Full.c_str() + Next + 1) >= 22000 ? "11" : "10";
	}

	/** The computer's memory in GB, as the nearest usual size. A finer number would only help to recognise the computer. 0 if it is not known. */
	inline int UsageMemory(double Bytes)
	{
		const double Has = Bytes / (1024. * 1024. * 1024.);
		if (Has < 2) return 0;
		int Best = 4;
		for (const int Size : {8, 16, 24, 32, 48, 64, 96, 128}) if (std::abs(Size - Has) < std::abs(Best - Has)) Best = Size;
		return Best;
	}

	/** The name of the value beside an event, or empty if it has none. */
	inline std::string UsageValue(const std::string& Event)
	{
		return Event == UsageMode ? "mode" : Event == UsageWho ? "who" : Event == UsageTheme ? "theme" : "";
	}
}
