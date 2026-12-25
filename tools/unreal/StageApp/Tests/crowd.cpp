// Lets the people of the app walk and dance without Unreal, for crowd.test.ts.
// crowd <folder> reads "solid", one byte for every cell of the walking map, and "plan", numbers of 64 bits: focus x and z, most, seed, then busy, spots, skins, hairs, tops, trousers, coats and leds, each with its length first. Then how many characters there are, and for each share, size, dance, arms, lit, and its coats, again with their length first.
// On its input a line for each frame: seconds, beats, hour, amount, x, y and z of the camera, and 1 to write what came out: how many there are, and all cells, as 32-bit numbers.
#include "../Source/StageApp/Crowd.h"
#include "plain-output.h"

#include <cstdio>
#include <fstream>
#include <iterator>
#include <string>

template <class T> static std::vector<T> Read(const std::string& Name)
{
	std::ifstream File(Name, std::ios::binary);
	const std::vector<char> Bytes{std::istreambuf_iterator<char>(File), {}};
	std::vector<T> Out(Bytes.size() / sizeof(T));
	std::copy_n(Bytes.data(), Out.size() * sizeof(T), reinterpret_cast<char*>(Out.data()));
	return Out;
}

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	const std::string Folder = Words[1];
	const std::vector<double> Numbers = Read<double>(Folder + "/plan");
	size_t At = 0;
	const auto Next = [&] { return Numbers.at(At++); };
	const auto Several = [&]
	{
		std::vector<double> Out;
		for (double Left = Next(); Left > 0; Left--) Out.push_back(Next());
		return Out;
	};
	Stage::CrowdPlan Plan;
	Plan.Solid = Read<uint8_t>(Folder + "/solid");
	Plan.FocusX = Next();
	Plan.FocusZ = Next();
	Plan.Most = int(Next());
	Plan.Seed = int64_t(Next());
	const std::vector<double> Busy = Several(), Spots = Several();
	for (size_t I = 0; I + 1 < Busy.size(); I += 2) Plan.Busy.push_back({Busy[I], Busy[I + 1]});
	for (size_t I = 0; I + 4 < Spots.size(); I += 5) Plan.Spots.push_back({Spots[I], Spots[I + 1], Stage::CrowdKind(int(Spots[I + 2])), Spots[I + 3], Spots[I + 4]});
	for (std::vector<Stage::CrowdColour>* Colours : {&Plan.Skins, &Plan.Hairs, &Plan.Tops, &Plan.Trousers, &Plan.Coats, &Plan.Leds})
	{
		const std::vector<double> V = Several();
		for (size_t I = 0; I + 2 < V.size(); I += 3) Colours->push_back({V[I], V[I + 1], V[I + 2]});
	}

	for (double Left = Next(); Left > 0; Left--)
	{
		Stage::CrowdCharacter& It = Plan.Characters.emplace_back();
		It.Share = Next();
		It.Size = Next();
		It.Dance = int(Next());
		It.Arms = Next();
		It.Lit = uint32_t(Next());
		const std::vector<double> V = Several();
		for (size_t I = 0; I + 14 < V.size(); I += 15)
			for (size_t C = 0; C < 5; C++) (C ? It.Coats.back() : It.Coats.emplace_back())[C] = {V[I + C * 3], V[I + C * 3 + 1], V[I + C * 3 + 2]};
	}

	Stage::Crowd Crowd(std::move(Plan));
	double Dt, Beat, Hour, Amount, X, Y, Z;
	int Wanted;
	while (std::scanf("%lf %lf %lf %lf %lf %lf %lf %d", &Dt, &Beat, &Hour, &Amount, &X, &Y, &Z, &Wanted) == 8)
	{
		Crowd.Update(Dt, Beat, Hour, Amount, X, Y, Z);
		if (!Wanted) continue;
		const float Out = float(Crowd.Number());
		std::fwrite(&Out, sizeof(Out), 1, stdout);
		std::fwrite(Crowd.Cells().data(), sizeof(float), Crowd.Cells().size(), stdout);
	}
	return 0;
}
