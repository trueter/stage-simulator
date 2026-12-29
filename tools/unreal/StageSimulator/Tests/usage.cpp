// Says what the app tells about its use, without Unreal, for usage.test.ts.
// usage <folder>   says the names first, then reads "mode who theme demo" again and again, all as numbers. Answers each with a line: the events and their values.
#include "../Source/StageSimulator/Usage.h"

#include <cstdio>
#include <iostream>

int main()
{
	using namespace Stage;
	std::printf("%s\n%s\n%g %g %g\n", UsageToken, UsageAddress, FramesAfter, FramesLong, SlowFrame);
	for (const char* const Event : {UsageOpened, UsageMode, UsageWho, UsageTheme, UsageDemo, UsageSpeed}) std::printf("%s=%s,", Event, UsageValue(Event).c_str());
	std::printf("\n");
	for (const char* const Full : {"15.5.0", "26.1", "10.0.19045.1.256.64bit", "10.0.22631.1.256.64bit", ""}) std::printf("%s ", UsageSystemVersion(Full[0] == '1' && Full[1] == '0', Full).c_str());
	for (const double Has : {0., 7.9, 15.8, 18., 31.7, 36., 127.}) std::printf("%d ", UsageMemory(Has * 1024 * 1024 * 1024));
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
