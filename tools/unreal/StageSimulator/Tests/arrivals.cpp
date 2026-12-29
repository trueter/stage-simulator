// Counts packets as the app does, for arrivals.test.ts, which does the same as the bridge and the page.
// Reads lights, packets and the times to look from the standard input, words between tabs, and prints what it sees at each of those times.
#include "../Source/StageSimulator/Arrivals.h"
#include <cstdio>
#include <iostream>
#include <memory>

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
	std::vector<int> Ours;
	std::unique_ptr<Stage::Arrivals> Came;
	for (std::string Line; std::getline(std::cin, Line);)
	{
		const std::vector<std::string> W = Split(Line);
		if (W[0] == "light")
		{
			Stage::Fixture F;
			F.Name = W[1];
			F.Uses = W[2];
			F.bLaser = W[3] == "1";
			F.Pixels = std::stoi(W[4]);
			for (size_t I = 5; I + 2 < W.size(); I += 3)
			{
				F.At.push_back({std::stoi(W[I]), std::stoi(W[I + 1]), std::stoi(W[I + 2])});
				Ours.push_back(F.At.back().Universe);
			}
			Lights.push_back(F);
			continue;
		}
		if (W[0] == "channel")
		{
			std::printf("%s\n", Stage::ChannelSays(Lights, std::stoi(W[1]), std::stoi(W[2]), 7).c_str());
			continue;
		}
		if (!Came)
		{
			std::sort(Ours.begin(), Ours.end());
			Came = std::make_unique<Stage::Arrivals>(Ours);
			Came->Record(0, 1e9, {3});
		}
		const double T = std::stod(W[1]);
		if (W[0] == "packet") // time, protocol, universe, sequence, sender, priority, from, port, here, socket, channels, value
		{
			const bool bSacn = W[2] == "sacn";
			const std::vector<uint8_t> Data(size_t(std::stoi(W[11])), uint8_t(std::stoi(W[12])));
			std::string Name = W[5];
			Name.resize(64);
			Stage::Packet P{bSacn ? Stage::Packet::Kind::Sacn : Stage::Packet::Kind::ArtNet, std::stoi(W[3]), std::stoi(W[4]), Data.data(), Data.size(), nullptr, false};
			P.Priority = std::stoi(W[6]);
			if (bSacn) P.Name = P.Sender = reinterpret_cast<const uint8_t*>(Name.data());
			std::printf("%d\n", Came->Take(P, W[7], std::stoi(W[8]), W[9] == "1", std::stoi(W[10]), T));
			continue;
		}
		const std::vector<Stage::UniverseNow> Now = Came->Look(T);
		std::string Out;
		const auto Number = [](double V) { char Text[40]; std::snprintf(Text, sizeof(Text), " %.3f", V); return std::string(Text); };
		for (const Stage::UniverseNow& U : Now)
		{
			int Sum = 0;
			for (const uint8_t V : U.Data) Sum += V;
			Out += "u" + std::to_string(U.Number) + Number(U.Size) + Number(U.Quiet) + Number(Sum) + Number(U.Still[0]) + Number(U.Still[511]);
			for (const Stage::SenderNow& S : U.Senders)
			{
				Out += " [" + S.Who(U.Senders);
				for (const double V : {double(S.Priority), S.Quiet, S.Rate, double(S.Packets), double(S.Missing), double(S.Twice), double(S.Late), S.Behind, double(S.Steps), S.Gap}) Out += Number(V);
				Out += "]";
			}
			Out += "; ";
		}
		for (const Stage::Warning& One : Stage::WarningsOf(Now, Lights)) Out += One.About + ": " + One.Says + "; ";
		std::printf("%s%s\n", Out.c_str(), Stage::ArrivingText(Now, 62).c_str());
	}
	if (!Came) return 0;
	const std::vector<Stage::Noted> Tape = Came->Recorded();
	std::printf("%zu\n%s", Tape.size(), Stage::RecordingText(Tape).c_str());
}
