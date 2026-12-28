// Runs the opening without Unreal, for opening.test.ts.
// opening <folder>   reads numbers: the plan, the eye where it ends, then "first second" again and again. Answers each with a line: how long it takes, the second of the lights, the laser, and the eye.
#include "../Source/StageSimulator/Opening.h"

#include <cstdio>
#include <iostream>

static void Read(Stage::OpeningEye& Eye)
{
	std::cin >> Eye.At[0] >> Eye.At[1] >> Eye.At[2] >> Eye.Look[0] >> Eye.Look[1] >> Eye.Look[2] >> Eye.Fov;
}

int main()
{
	Stage::Opening Its;
	Stage::OpeningEye To;
	std::cin >> Its.Long >> Its.Laser[0] >> Its.Laser[1] >> Its.Seconds >> Its.Dark >> Its.Quick;
	Read(Its.From);
	Read(Its.By);
	Read(To);
	int First = 0;
	double T = 0;
	while (std::cin >> First >> T)
	{
		const bool bFirst = First > 0;
		const Stage::OpeningEye E = Its.EyeAt(bFirst, T, To);
		std::printf("%.12g %.12g %.12g", Its.For(bFirst), Its.LightsAt(bFirst, T), Its.LaserAt(bFirst, T));
		for (const double N : {E.At[0], E.At[1], E.At[2], E.Look[0], E.Look[1], E.Look[2], E.Fov}) std::printf(" %.12g", N);
		std::printf("\n");
	}
	return 0;
}
