// Runs Shaders/Sea.ush on the processor, without Unreal and without a graphics chip, for sea.test.ts. Needs clang, for its vectors.
// sea <folder with the noise> <x, z and radius of an island> <x and z of a spot>...   for each spot: how far inside of the beach it is, the paint and how much of it is water, how much it mirrors, and the light in it, as 32-bit numbers. The eye is 10 metres to the south and 2 metres up.
#include "shader.h"

struct SamplerState {};
struct Texture2D
{
	const Picture* Shows;
};
static float4 Texture2DSample(Texture2D From, SamplerState, float2 At)
{
	const float V = From.Shows->Look(At.x, At.y, 0, 0);
	return MakeFloat4(MakeFloat3(V, V, V), 1);
}
static float3 reflect(float3 Way, float3 Faces) { return Way - Faces * (2 * dot(Way, Faces)); }

#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define float4(...) MakeFloat4(__VA_ARGS__)
#define abs(V) std::fabs(V)
#include "../Shaders/Sea.ush"
#undef abs
#undef float2
#undef float3
#undef float4

int main(int Count, char** Words)
{
	if (Count < 5) return 1;
	Folder = Words[1];
	const auto Number = [&](int I) { return float(std::atof(Words[I])); };
	const Picture Grain("noise", 512, 512, 1, true);
	const Texture2D Noise{&Grain};
	const SamplerState Sampler;
	const float3 Isle = MakeFloat3(Number(2), Number(3), Number(4)), Up = normalize(MakeFloat3(.2f, .5f, -.8f));
	for (int I = 5; I + 1 < Count; I += 2)
	{
		const float2 At = MakeFloat2(Number(I), Number(I + 1));
		const float3 Here = MakeFloat3(At.x, 0, At.y), Eye = MakeFloat3(At.x, 2, At.y + 10), Way = normalize(Here - Eye);
		const float Land = SeaLand(At, Isle), Away = length(Here - Eye);
		const float4 Paint = SeaPaint(Noise, Sampler, MakeFloat3(.25f, .17f, .11f), Land, At, 3, Away);
		const float3 Faces = SeaWaves(Noise, Sampler, At, 3, Away), Back = SeaBounce(Way, Faces);
		const float Mirrors = SeaMirrors(Way, Faces) * Paint.w;
		const float3 Light = SeaSky(Back, MakeFloat3(.1f, .3f, .8f), MakeFloat3(.9f, .8f, .6f), MakeFloat3(.5f, .6f, .8f), Up, Up, MakeFloat3(4, 4, 3)) + SeaGlint(Here, Back, MakeFloat3(0, 2, 0), MakeFloat3(1, .2f, .1f)) + SeaFire(Back, MakeFloat4(MakeFloat3(0, .3f, -.954f), .1f), 5, 1);
		const float Out[] = {Land, Paint.x, Paint.y, Paint.z, Paint.w, Mirrors, Light.x, Light.y, Light.z};
		std::fwrite(Out, sizeof(float), 9, stdout);
	}
	return 0;
}
