// Says what goes with an error report of the app, without Unreal, for reports.test.ts.
// reports <folder>   says the address, the names and some steps first, then reads lines and answers each without its folders
#include "../Source/StageSimulator/Reports.h"

#include <cstdio>
#include <iostream>

int main()
{
	using namespace Stage;
	std::printf("%s\n", ReportsAddress);
	for (const char* const Tag : ReportTags) std::printf("%s ", Tag);
	std::printf("\n");
	for (const double Frames : {0., 19.9, 20., 39.9, 40., 59.9, 60., 120.}) std::printf("%s,", FramesStep(Frames));
	std::printf("\n");
	std::string Line;
	while (std::getline(std::cin, Line)) std::printf("%s\n", WithoutPaths(Line).c_str());
	return 0;
}
