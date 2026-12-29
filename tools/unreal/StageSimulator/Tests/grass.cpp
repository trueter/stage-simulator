// Sets out the grass of the app without Unreal, for sky.test.ts. Takes four lines of numbers: corners, the direction they face, their shade, tufts. Writes seven numbers for every corner.
#include "../Source/StageSimulator/Grass.h"

#include "plain-output.h"
#include <cstdio>
#include <iostream>
#include <sstream>
#include <string>

int main()
{
	std::vector<float> Parts[4];
	for (std::vector<float>& Part : Parts)
	{
		std::string Line;
		if (!std::getline(std::cin, Line)) return 1;
		std::istringstream From(Line);
		for (float V; From >> V;) Part.push_back(V);
	}
	for (const Stage::GrassCorner& C : Stage::GrassOf(Parts[0], Parts[1], Parts[2], Parts[3])) std::printf("%g %g %g %g %g %g %g\n", C.X, C.Y, C.Z, C.FaceX, C.FaceY, C.FaceZ, C.Shade);
	return 0;
}
