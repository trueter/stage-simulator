// Works out the video on the tent for some places, for tent.test.ts. Needs clang, for its vectors.
// tent <folder> reads "places": four 32-bit numbers each, x, y and z in metres on the stage, and how far the colours have flowed. The three colours are red, green and blue, and it writes how much of each shows.
#include "shader.h"

static float smoothstep(float From, float To, float At)
{
	const float K = saturate((At - From) / (To - From));
	return K * K * (3 - 2 * K);
}
static float abs(float V) { return std::fabs(V); }

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	Folder = Words[1];
	const std::vector<float> Places = Read<float>("places");
	std::vector<float> Out;
	for (size_t I = 0; I + 3 < Places.size(); I += 4)
	{
		const float3 vW = MakeFloat3(Places[I], Places[I + 1], Places[I + 2]);
		const float3 uP[3] = {MakeFloat3(1, 0, 0), MakeFloat3(0, 1, 0), MakeFloat3(0, 0, 1)};
		const float uT = Places[I + 3];
#include "video.inc"
		for (const float V : {c.x, c.y, c.z}) Out.push_back(V);
	}
	std::fwrite(Out.data(), sizeof(float), Out.size(), stdout);
	return 0;
}
