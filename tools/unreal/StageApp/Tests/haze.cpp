// The glow round the laser in the haze, from the app's shader and from the page's, for laser.test.ts, which writes page.h: the page's shader with an f behind its numbers. Needs clang, for its vectors.
// haze <folder> <look>...   with 10 numbers for each look: the eye, what it looks at and the laser, x, y and z of each in metres on the stage, and seconds
// It writes two 32-bit numbers for each: the app's and the page's.
#include "shader.h"

/** Not the real noise, but one that differs everywhere. */
static float LaserNoise(float2 At) { return .5f + .5f * std::sin(At.x * 40 + 2 * std::sin(At.y * 31)); }

#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#include "../Shaders/Laser.ush"
#undef float2
#undef float3

typedef float2 vec2;
typedef float3 vec3;
typedef int sampler2D;
struct FTexel { float r; };
static FTexel texture2D(sampler2D, vec2 At) { return {LaserNoise(At)}; }
static float atan(float Y, float X) { return std::atan2(Y, X); }
static vec3 Same(float V) { return MakeFloat3(V, V, V); }
#define vec2(...) MakeFloat2(__VA_ARGS__)
#define vec3(V) Same(V)
#define uniform static
#include "page.h"
#undef uniform
#undef vec2
#undef vec3

int main(int Count, char** Words)
{
	constexpr int Each = 10;
	if (Count < 2 + Each || (Count - 2) % Each) return 1;
	uHz = 1;
	uHc[7] = Same(1);
	for (int P = 2; P < Count; P += Each)
	{
		const auto Three = [&](int I) { return MakeFloat3(float(std::atof(Words[P + I])), float(std::atof(Words[P + I + 1])), float(std::atof(Words[P + I + 2]))); };
		uWT = float(std::atof(Words[P + 9]));
		uHp[7] = Three(6);
		const float Both[] = {LaserHaze(Three(0), Three(3), Three(6), uWT), haze(Three(0), Three(3)).x};
		std::fwrite(Both, sizeof(float), 2, stdout);
	}
	return 0;
}
