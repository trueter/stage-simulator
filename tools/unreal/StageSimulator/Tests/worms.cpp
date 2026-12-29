// Lets the sandworms of the app move without Unreal, for worms.test.ts.
// worms <folder> reads "plan", numbers of 64 bits: how far the stage reaches, x and z of the crowd, then ten for each worm far out.
// On its input a line for each moment: seconds, then a place where somebody stands. It writes for each: how much the ground trembles there, and for each worm all cells and its heaps (shown, x, z, wide, high, deep, turn), as 32-bit numbers.
#include "../Source/StageSimulator/Worms.h"
#include "plain-output.h"

#include <cstdio>
#include <fstream>
#include <string>

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	std::ifstream File(std::string(Words[1]) + "/plan", std::ios::binary);
	std::vector<double> Plan;
	for (double V; File.read(reinterpret_cast<char*>(&V), sizeof(V));) Plan.push_back(V);
	if (Plan.size() < 13 || Plan.size() % 10 != 3) return 1;
	std::vector<Stage::WormLeaps> Far;
	for (size_t I = 3; I < Plan.size(); I += 10) Far.push_back({Plan[I], Plan[I + 1], Plan[I + 2], Plan[I + 3], Plan[I + 4], Plan[I + 5], Plan[I + 6], Plan[I + 7], Plan[I + 8], Plan[I + 9]});
	Stage::Worms Worms(Plan[0], Plan[1], Plan[2], Far);
	double Seconds, X, Y, Z;
	while (std::scanf("%lf %lf %lf %lf", &Seconds, &X, &Y, &Z) == 4)
	{
		Worms.Go(Seconds);
		const float Trembles = float(Worms.Trembles(X, Y, Z));
		std::fwrite(&Trembles, sizeof(float), 1, stdout);
		for (const Stage::Worms::Worm& Worm : Worms.All())
		{
			std::fwrite(Worm.Cells, sizeof(float), Stage::WormCells * 4, stdout);
			for (const Stage::WormHeap& Heap : Worm.Heaps)
			{
				const float Out[] = {float(Heap.bShown), float(Heap.X), float(Heap.Z), float(Heap.Wide), float(Heap.High), float(Heap.Deep), float(Heap.Turn)};
				std::fwrite(Out, sizeof(float), 7, stdout);
			}
		}
	}
	return 0;
}
