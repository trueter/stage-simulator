// Listens to Ableton Link without Unreal: link [<group> <port> <interface>] <seconds>   Prints a line for everything the app would hear: when, how many programs, the tempo and the beat.
#include "../Source/StageSimulator/LinkIn.h"

#include <chrono>
#include <cstdio>
#include <cstdlib>

int main(int Count, char** Words)
{
	Stage::LinkIn::Place Where;
	if (Count > 4) Where = {Words[1], std::atoi(Words[2]), Words[3]};
	std::string Problem;
	{
		Stage::LinkIn In([](const Stage::LinkNow& Says)
		{
			const double At = std::chrono::duration<double>(std::chrono::system_clock::now().time_since_epoch()).count();
			std::printf("%.4f %g %.4f %.4f\n", At, Says.Programs, Says.Bpm, Says.Beat);
			std::fflush(stdout);
		}, Where);
		std::this_thread::sleep_for(std::chrono::duration<double>(Count > 1 ? std::atof(Words[Count - 1]) : 5));
		Problem = In.Problem();
	}
	if (!Problem.empty()) std::printf("%s\n", Problem.c_str());
	return Problem.empty() ? 0 : 1;
}
