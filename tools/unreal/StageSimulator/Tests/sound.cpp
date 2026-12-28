// Listens to this computer or to the microphone for a moment, without Unreal: sound computer 3   Prints what came, or why nothing did. app.test.ts only wants to know that it ends in time, because a machine for tests has neither a loudspeaker nor anybody who allows it.
#include "../Source/StageSimulator/SoundIn.h"

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <thread>

int main(int Count, char** Words)
{
	const bool bComputer = Count < 2 || std::string(Words[1]) != "microphone";
	const double Seconds = Count > 2 ? std::atof(Words[2]) : 1;
	std::atomic<size_t> Samples{0};
	std::atomic<double> Rate{0}, Loudest{0};
	std::string Problem;
	{
		Stage::SoundIn In(bComputer ? Stage::SoundFrom::Computer : Stage::SoundFrom::Microphone, [&](const float* Data, size_t Number, double InRate)
		{
			double Top = Loudest;
			for (size_t I = 0; I < Number; I++) Top = std::max(Top, double(std::fabs(Data[I])));
			Loudest = Top;
			Samples += Number;
			Rate = InRate;
		});
		std::this_thread::sleep_for(std::chrono::duration<double>(Seconds));
		Problem = In.Problem();
	}
	const size_t After = Samples;
	std::this_thread::sleep_for(std::chrono::milliseconds(200));
	std::printf("%zu samples, %g a second, loudest %g. %s\n", After, Rate.load(), Loudest.load(), Problem.c_str());
	return Samples == After ? 0 : 1; // nothing may come after the end
}
