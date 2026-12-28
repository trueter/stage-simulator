// Runs the light programs as the app does, without Unreal, for app.test.ts.
// demo <demos.js> <channels> [<choice> <seconds>]...   Prints a line for every pair: the program that shows, and the frame in hex. The last line: milliseconds a frame.
#include "../Source/StageSimulator/DemoScript.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <sstream>

/** Nothing chosen, and all clocks alike. */
static Stage::Choices At(double Seconds)
{
	Stage::Choices Out;
	Out.WireTime = Out.SignTime = Out.Clock = Seconds;
	return Out;
}

int main(int Count, char** Words)
{
	if (Count < 3) return 2;
	std::ifstream File(Words[1]);
	std::stringstream All;
	All << File.rdbuf();
	Stage::DemoScript Demo(All.str(), size_t(std::atoi(Words[2])));
	for (int I = 3; I + 1 < Count && Demo.Problem.empty(); I += 2)
	{
		const int Shows = Demo.Draw(std::atoi(Words[I]), std::atof(Words[I + 1]), At(std::atof(Words[I + 1])));
		if (Shows < 0) break;
		std::printf("%s ", Demo.Names[size_t(Shows)].c_str());
		for (uint8_t V : Demo.Frame) std::printf("%02x", V);
		std::printf("\n");
	}
	if (!Demo.Problem.empty()) return std::fprintf(stderr, "%s\n", Demo.Problem.c_str()), 1;
	const auto Begin = std::chrono::steady_clock::now();
	for (int I = 0; I < 300; I++) Demo.Draw(0, 1000 + I * .5, At(1000 + I * .5)); // through several programs, fades included
	std::printf("%.2f\n", std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - Begin).count() / 300);
}
