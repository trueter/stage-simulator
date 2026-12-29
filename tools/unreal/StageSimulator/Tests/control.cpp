// Opens the control door of the app without Unreal, for tools/mcp/mcp.test.ts.
// control <folder for control.json>
// Gives every question back with "heard " in front of it. The question "long" gets a megabyte. Ends with the question "end".
#include "../Source/StageSimulator/ControlDoor.h"
#include <chrono>
#include <cstdio>

int main(int Count, char** Words)
{
	if (Count < 2) return 2;
	Stage::ControlDoor Door(Words[1]);
	if (!Door.Problem().empty())
	{
		std::printf("%s\n", Door.Problem().c_str());
		return 1;
	}
	std::printf("open\n");
	std::fflush(stdout);
	for (int I = 0; I < 6000; I++) // a minute at most
	{
		Stage::ControlDoor::Question Q;
		while (Door.Next(Q))
		{
			if (Q.Line == "end") return 0;
			Door.Answer(Q.From, Q.Line == "long" ? std::string(1 << 20, 'x') : "heard " + Q.Line);
		}
		std::this_thread::sleep_for(std::chrono::milliseconds(10));
	}
	return 1;
}
