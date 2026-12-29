// Prints the light of the eight zones for a frame, for sparkle.test.ts. zones <folder> reads "runs", four 32-bit numbers each, and "frame", a byte for every channel.
#include "../Source/StageSimulator/Sparkle.h"
#include "shader.h"

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	Folder = Words[1];
	std::vector<Stage::ZoneRun> Runs;
	const std::vector<float> Numbers = Read<float>("runs");
	for (size_t I = 0; I + 3 < Numbers.size(); I += 4) Runs.push_back({int(Numbers[I]), int(Numbers[I + 1]), int(Numbers[I + 2]), Numbers[I + 3]});
	for (const Stage::Light3& Z : Stage::LightOfZones(Runs, Read<uint8_t>("frame"))) std::printf("%.7g %.7g %.7g\n", double(Z.Rgb[0]), double(Z.Rgb[1]), double(Z.Rgb[2]));
	return 0;
}
