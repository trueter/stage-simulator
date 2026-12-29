// Which lights reach which part of the stage. The lights never move, so this is worked out once, and the shader only looks at the few that matter.
// Knows nothing about Unreal, so Tests/light.cpp can check it without.
#pragma once // not LightGrid.h: Unreal has one of its own

#include <cstdint>
#include <vector>

namespace Stage
{
	struct GridLight
	{
		double At[3];
		double Reach;
	};

	/** Equal cells around everything that the lights reach. */
	struct Grid
	{
		double Corner[3] = {};
		double Cell = 0;    // length of its sides
		int Count[3] = {};  // how many along x, y and z
		/** For every cell, x first, then y, then z, where its list starts; after the last one where all lists end. Then the lists: numbers of lights, the smallest first. */
		std::vector<uint32_t> Cells;
	};

	Grid MakeGrid(const std::vector<GridLight>& Lights, double Cell);
}
