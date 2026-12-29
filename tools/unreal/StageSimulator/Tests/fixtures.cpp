// Finds and checks lights as the app does, for fixtures.test.ts, which does the same as the stage page.
// fixtures <folder>: reads the lights and then orders from the standard input, words between tabs, and answers each order with a line.
#include "../Source/StageSimulator/Fixtures.h"
#include "plain-output.h"
#include <cstdio>
#include <iostream>

static std::vector<std::string> Split(const std::string& Line)
{
	std::vector<std::string> Out(1);
	for (const char C : Line)
	{
		if (C == '\t') Out.emplace_back();
		else Out.back() += C;
	}
	return Out;
}

int main()
{
	std::vector<Stage::Fixture> Lights;
	Stage::LightCheck Check;
	size_t Size = 0;
	for (std::string Line; std::getline(std::cin, Line);)
	{
		const std::vector<std::string> W = Split(Line);
		if (W[0] == "light")
		{
			Stage::Fixture F;
			F.Id = W[1];
			F.Name = W[2];
			F.Group = W[3];
			F.bLaser = W[4] == "1";
			F.Out = std::stoi(W[5]);
			F.Pixels = std::stoi(W[6]);
			for (size_t I = 7; I + 2 < W.size(); I += 3) F.At.push_back({std::stoi(W[I]), std::stoi(W[I + 1]), std::stoi(W[I + 2])});
			Lights.push_back(F);
			continue;
		}
		if (W[0] == "size")
		{
			Size = size_t(std::stoi(W[1]));
			Check.Begin(Lights);
			continue;
		}
		if (W[0] == "find")
		{
			const Stage::SearchWords Words(W[1]);
			for (const Stage::Fixture& F : Lights)
				if (Words.Fit(F)) std::printf("%s ", F.Id.c_str());
		}
		else // check <light> <nothing, light or group> <chase> <pace> <seconds>. rest: the same after a change to another mode. back: and then to DMX again
		{
			Check.Pause(false);
			Check.Choose(-1);
			Check.Choose(std::stoi(W[1]));
			Check.ShowAlone(W[2] == "light" ? Stage::LightCheck::Alone::Light : W[2] == "group" ? Stage::LightCheck::Alone::Group : Stage::LightCheck::Alone::Nothing);
			Check.Chase(W[3] == "1");
			Check.SetPace(std::stod(W[4]));
			bool bFirst = Check.Tick(std::stod(W[5]));
			if (W[0] == "rest")
			{
				Check.Pause(true);
				bFirst = Check.Tick(100); // the pixel does not go on meanwhile
			}
			if (W[0] == "back")
			{
				Check.Pause(true);
				Check.Tick(100);
				Check.Pause(false);
				bFirst = Check.Tick(0);
			}
			const bool bAgain = Check.Tick(0);
			std::vector<uint8_t> Frame(Size);
			for (size_t I = 0; I < Size; I++) Frame[I] = uint8_t(I * 7 + 50);
			Check.Apply(Frame);
			for (const uint8_t V : Frame) std::printf("%02x", V);
			const Stage::LightCheck::Place P = Check.Now();
			std::printf(" %d %d %d %d %d%d %d%d", P.Light, P.Pixel, P.Universe, P.Channel, bFirst, bAgain, Check.HidesLaser(), Check.HidesTent());
		}
		std::printf("\n");
	}
}
