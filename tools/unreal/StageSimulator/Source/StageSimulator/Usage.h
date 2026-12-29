// What the app may count when somebody has said yes, and when it tells a thing. Nothing else may be sent. The page has the same in packages/viewer/src/usage.ts, and usage.test.ts compares the two. Knows nothing about Unreal.
#pragma once

#include <set>
#include <string>
#include <utility>
#include <vector>

namespace Stage
{
	/** Only lets somebody send. PostHog makes it to be public. Empty: nothing is counted, and nobody is asked. */
	inline constexpr const char* UsageToken = "";
	inline constexpr const char* UsageAddress = "https://eu.i.posthog.com/batch/";

	inline constexpr const char* UsageOpened = "stage opened";
	inline constexpr const char* UsageMode = "mode opened";
	inline constexpr const char* UsageWho = "lights run by";
	inline constexpr const char* UsageTheme = "theme chosen";
	inline constexpr const char* UsageDemo = "demo started";
	inline constexpr const char* UsageSpeed = "picture speed";
	/** After how many seconds the frames are counted, and for how long. */
	inline constexpr double FramesAfter = 20, FramesLong = 30;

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

	/** The name of the value beside an event, or empty if it has none. */
	inline std::string UsageValue(const std::string& Event)
	{
		return Event == UsageMode ? "mode" : Event == UsageWho ? "who" : Event == UsageTheme ? "theme" : "";
	}
}
