// Asks the app who runs the lights, without Unreal, for modes.test.ts.
// modes <folder>   says the names first, then reads "what number second" again and again: 0 somebody picks a runner, 1 takes the lights back, 2 data may take the lights or not, 3 data arrives (0 not, 1 yes, 2 over for good). Answers each with a line: who runs them, who did before, whether data took them.
#include "../Source/StageSimulator/Modes.h"

#include <cstdio>
#include <iostream>

int main()
{
	for (const char* const Name : Stage::ModeNames) std::printf("%s ", Name);
	std::printf("\n");
	for (const char* const Name : Stage::TabNames) std::printf("%s ", Name);
	std::printf("\n");
	for (const char* const Name : Stage::RunnerNames) std::printf("%s ", Name);
	std::printf("\n%g\n", Stage::WhoRuns::Away);
	Stage::WhoRuns Its;
	int What = 0, Number = 0;
	double Second = 0;
	while (std::cin >> What >> Number >> Second)
	{
		if (What == 0) Its.Pick(Stage::Runner(Number));
		else if (What == 1) Its.TakeBack();
		else if (What == 2) Its.LetTake(Number > 0);
		else Its.Data(Number == 1, Second, Number == 2);
		std::printf("%d %d %d\n", int(Its.Now()), int(Its.Before()), int(Its.HasTaken()));
	}
	return 0;
}
