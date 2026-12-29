// Runs the light receiver of the app without Unreal, for app.test.ts.
// receiver <Art-Net port> <sACN port> <interface> <channels> [<universe> <at> <size> <out>]...
// Prints a line for every new frame: the frame in hex, and what the status says. Another one when somebody else sends.
// Without all that it prints what it finds out about this computer: the processor time before and after some work, its addresses,
// and in a second line how busy it is, the seconds that other programs have worked, and their names.
#include "../Source/StageSimulator/LightReceiver.h"
#include "../Source/StageSimulator/ProcessorTime.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>

int main(int Count, char** Words)
{
	if (Count < 5)
	{
		const double Before = Stage::ProcessorTime();
		const auto Until = std::chrono::steady_clock::now() + std::chrono::milliseconds(300);
		while (std::chrono::steady_clock::now() < Until) {}
		std::printf("%f %f", Before, Stage::ProcessorTime());
		for (const std::string& Address : Stage::Net::Addresses()) std::printf(" %s", Address.c_str());
		uint64_t Busy = 0, All = 0;
		Stage::ComputerTicks(Busy, All);
		const std::vector<Stage::FProgram> Others = Stage::OtherPrograms();
		double Worked = 0;
		for (const Stage::FProgram& Other : Others) Worked += Other.Seconds;
		std::printf("\n%f %f", All ? double(Busy) / double(All) : 0, Worked);
		for (const Stage::FProgram& Other : Others) std::printf(" %s", Other.Name.c_str());
		std::printf("\n");
		return 0;
	}
	std::vector<Stage::Run> Runs;
	for (int I = 5; I + 3 < Count; I += 4) Runs.push_back({std::atoi(Words[I]), std::atoi(Words[I + 1]), std::atoi(Words[I + 2]), std::atoi(Words[I + 3])});
	Stage::Options Options;
	Options.ArtNetPort = std::atoi(Words[1]);
	Options.SacnPort = std::atoi(Words[2]);
	Options.Interface = Words[3];
	Stage::Receiver Receiver(Runs, std::atoi(Words[4]), Options);
	std::vector<uint8_t> Frame;
	std::string Sender;
	const auto Until = std::chrono::steady_clock::now() + std::chrono::seconds(100); // the test ends it before. This is for a test that was stopped itself
	while (std::chrono::steady_clock::now() < Until)
	{
		if (Receiver.Newest(Frame))
		{
			for (uint8_t V : Frame) std::printf("%02x", V);
			const Stage::Status S = Receiver.Now();
			std::printf(" %d/%d %s%s\n", S.Arriving, S.Used, S.Problem.c_str(), S.Dark < 0 ? "" : S.IsLikeDemo() ? "demo" : "dark");
			if (S.Sender != Sender) std::printf("sender %s%s\n", (Sender = S.Sender).c_str(), S.IsSending() ? "" : ", but gone");
			std::fflush(stdout);
		}
		std::this_thread::sleep_for(std::chrono::milliseconds(10));
	}
}
