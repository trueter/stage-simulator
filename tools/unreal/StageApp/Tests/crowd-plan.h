// Reads what the people of the app need to know, for crowd.cpp and acting.cpp.
// "solid": one byte for every cell of the walking map. "plan": numbers of 64 bits: focus x and z, most, seed, then busy, spots, skins, hairs, tops, trousers, coats and leds, each with its length first.
#pragma once
#include "../Source/StageApp/Crowd.h"
#include "plain-output.h"

#include <cstdio>
#include <fstream>
#include <iterator>
#include <string>

template <class T> static std::vector<T> ReadAll(const std::string& Name)
{
	std::ifstream File(Name, std::ios::binary);
	const std::vector<char> Bytes{std::istreambuf_iterator<char>(File), {}};
	std::vector<T> Out(Bytes.size() / sizeof(T));
	std::copy_n(Bytes.data(), Out.size() * sizeof(T), reinterpret_cast<char*>(Out.data()));
	return Out;
}

static Stage::CrowdPlan ReadCrowdPlan(const std::string& Folder)
{
	const std::vector<double> Numbers = ReadAll<double>(Folder + "/plan");
	size_t At = 0;
	const auto Next = [&] { return Numbers.at(At++); };
	const auto Several = [&]
	{
		std::vector<double> Out;
		for (double Left = Next(); Left > 0; Left--) Out.push_back(Next());
		return Out;
	};
	Stage::CrowdPlan Plan;
	Plan.Solid = ReadAll<uint8_t>(Folder + "/solid");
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
	return Plan;
}
