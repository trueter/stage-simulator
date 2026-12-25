// Runs the light receiver of the app without Unreal, for app.test.ts.
// receiver <Art-Net port> <sACN port> <interface> <channels> [<universe> <at> <size> <out>]...
// Prints a line for every new frame: the frame in hex, and what the status says.
#include "../Source/StageApp/LightReceiver.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>

int main(int Count, char** Words)
{
	if (Count < 5) return 2;
	std::vector<Stage::Run> Runs;
	for (int I = 5; I + 3 < Count; I += 4) Runs.push_back({std::atoi(Words[I]), std::atoi(Words[I + 1]), std::atoi(Words[I + 2]), std::atoi(Words[I + 3])});
	Stage::Options Options;
	Options.ArtNetPort = std::atoi(Words[1]);
	Options.SacnPort = std::atoi(Words[2]);
	Options.Interface = Words[3];
	Stage::Receiver Receiver(Runs, std::atoi(Words[4]), Options);
	std::vector<uint8_t> Frame;
	for (int I = 0; I < 1500; I++) // 15 seconds at most
	{
		if (Receiver.Newest(Frame))
		{
			for (uint8_t V : Frame) std::printf("%02x", V);
			const Stage::Status S = Receiver.Now();
			std::printf(" %d/%d %s\n", S.Arriving, S.Used, S.Problem.c_str());
			std::fflush(stdout);
		}
		std::this_thread::sleep_for(std::chrono::milliseconds(10));
	}
}
