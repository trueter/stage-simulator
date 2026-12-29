// Says what the app tells about its use, without Unreal, for usage.test.ts.
// usage <folder>   says the names first, then reads "mode who theme demo" again and again, all as numbers. Answers each with a line: the events and their values.
#include "../Source/StageSimulator/Usage.h"

#include <cstdio>
#include <iostream>

int main()
{
	using namespace Stage;
	std::printf("%s\n%s\n%g %g\n", UsageToken, UsageAddress, FramesAfter, FramesLong);
	for (const char* const Event : {UsageOpened, UsageMode, UsageWho, UsageTheme, UsageDemo, UsageSpeed}) std::printf("%s=%s,", Event, UsageValue(Event).c_str());
	std::printf("\n");
	Using Now{"0", "0", "0"};
	UsageWatch Watch(Now);
	while (std::cin >> Now.Mode >> Now.Who >> Now.Theme >> Now.bDemo)
	{
		for (const auto& [Event, Value] : Watch.Look(Now)) std::printf("%s:%s,", Event.c_str(), Value.c_str());
		std::printf("\n");
	}
	return 0;
}
