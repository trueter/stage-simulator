// Reads what the beams of the laser can hit, for beams.cpp and laser.cpp.
#pragma once
#include "../Source/StageLight/LaserBeams.h"
#include "shader.h"

static Stage::LaserRoom ReadRoom()
{
	const std::vector<double> Numbers = Read<double>("room");
	Stage::LaserRoom Room;
	const double* At = Numbers.data();
	for (double& V : Room.From) V = *At++;
	Room.Grid = int(*At++);
	Room.Left = *At++;
	Room.Back = *At++;
	Room.Right = *At++;
	Room.Front = *At++;
	Room.Blocks.resize(size_t(*At++));
	for (Stage::LaserBlock& B : Room.Blocks)
	{
		for (double& V : B.Back) V = *At++;
		for (double& V : B.Edges) V = *At++;
	}
	if (Room.Grid) Room.Heights = Read<float>("heights");
	return Room;
}
