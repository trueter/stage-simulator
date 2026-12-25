// Draws mirror balls and their spots of light on the processor, without Unreal and without a graphics chip, for sparkle.test.ts. Needs clang, for its vectors.
// mirror <spin> <red, green and blue of the eight zones, of the sky, the ground, the light under the tent and sun or moon> <direction of sun or moon> <picture>...
// each picture: eye and what it looks at, both x, y and z in metres on the stage, degrees from top to bottom, wide, high, and what it shows, six numbers:
//   a ball: 0, x, y, z, radius, its number      spots: 1, x, y, z of the ball that throws them, its number, and 0 for the floor or 1 for a wall at z = -3
// It writes red, green and blue of every pixel as 32-bit numbers.
#include "shader.h"

static float sqrt(float V) { return std::sqrt(V); }
static float cos(float V) { return std::cos(V); }
#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define abs(V) std::fabs(V)
#include "../Shaders/Mirror.ush"
#define MIRROR_BACK(I, X, Y, Z, Sharp, Strong) c += MirrorLight(M, uC[I], float3(X, Y, Z), Sharp, Strong);
/** As the piece of code in Scripts/ground.py. */
static float3 Ball(const float3* uC, float3 w, float3 Eye, float3 Middle, float Number, float Spin, float3 Sky, float3 Ground, float3 Under, float3 KeyWay, float3 Key)
{
	const FMirror M = MirrorAt(w, Eye, Middle, Number, Spin);
	const float h2 = M.Other;
	float3 c = MirrorDay(M, Sky, Ground, Under, KeyWay, Key);
#include "mirrors.inc"
	return MirrorEnd(M, c);
}
#undef abs
#undef float2
#undef float3

int main(int Count, char** Words)
{
	constexpr int First = 2 + 1 + 13 * 3, Each = 15;
	if (Count < First || (Count - First) % Each) return 1;
	const auto Number = [&](int I) { return float(std::atof(Words[I])); };
	const auto Three = [&](int I) { return MakeFloat3(Number(I), Number(I + 1), Number(I + 2)); };
	const float Spin = Number(2);
	float3 Zones[8];
	for (int I = 0; I < 8; I++) Zones[I] = Three(3 + I * 3);

	for (int P = First; P < Count; P += Each)
	{
		const float3 Eye = Three(P), Ahead = normalize(Three(P + 3) - Eye), Right = normalize(cross(Ahead, MakeFloat3(0, 1, 0))), Up = cross(Right, Ahead);
		const int Columns = int(Number(P + 7)), Rows = int(Number(P + 8));
		const float Step = 2 * std::tan(Number(P + 6) * 3.14159265f / 360) / float(Rows);
		const bool bSpots = Number(P + 9) > 0;
		const float3 Middle = Three(P + 10);
		const float More = Number(P + 13), Last = Number(P + 14);
		std::vector<float> Out;
		for (int Y = 0; Y < Rows; Y++) for (int X = 0; X < Columns; X++)
		{
			const float3 Way = normalize(Ahead + Right * ((X + .5f - Columns * .5f) * Step) - Up * ((Y + .5f - Rows * .5f) * Step));
			float3 C = MakeFloat3(0, 0, 0);
			if (bSpots)
			{
				const float3 Normal = Last > 0 ? MakeFloat3(0, 0, 1) : MakeFloat3(0, 1, 0);
				const float Far = Last > 0 ? (-3 - Eye.z) / Way.z : -Eye.y / Way.y;
				if (Far > 0) C = MakeFloat3(1, 1, 1) * MirrorSpot(Eye + Way * Far - Middle, Normal, More, Spin);
			}
			else
			{
				const float3 From = Eye - Middle;
				const float Along = dot(From, Way), Inside = Along * Along - dot(From, From) + More * More;
				if (Inside > 0) C = Ball(Zones, Eye + Way * (-Along - std::sqrt(Inside)), Eye, Middle, Last, Spin, Three(27), Three(30), Three(33), normalize(Three(39)), Three(36));
			}
			Out.insert(Out.end(), {C.x, C.y, C.z});
		}
		std::fwrite(Out.data(), sizeof(float), Out.size(), stdout);
	}
	return 0;
}
