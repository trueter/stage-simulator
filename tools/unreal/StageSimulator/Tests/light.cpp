// Runs the shader for all LEDs on the processor, without Unreal and without a graphics chip, for app.test.ts. Needs clang, for its vectors.
// light < lights, one in each line: x y z reach size red green blue, in centimetres and candela
#include "../Source/StageLight/LedGrid.h"
#include "plain-output.h"
#include <cmath>
#include <cstdio>
#include <random>

// ---- As much of the shader language as LedLight.ush needs ----
typedef unsigned int uint;
typedef float float3 __attribute__((ext_vector_type(3)));
typedef float float4 __attribute__((ext_vector_type(4)));
typedef int int3 __attribute__((ext_vector_type(3)));
static float3 MakeFloat3(float X, float Y, float Z) { float3 V; V.x = X; V.y = Y; V.z = Z; return V; }
static float4 MakeFloat4(float X, float Y, float Z, float W) { float4 V; V.x = X; V.y = Y; V.z = Z; V.w = W; return V; }
static int3 MakeInt3(float3 V) { int3 I; I.x = int(V.x); I.y = int(V.y); I.z = int(V.z); return I; }
static float dot(float3 A, float3 B) { return A.x * B.x + A.y * B.y + A.z * B.z; }
static float rsqrt(float V) { return 1 / std::sqrt(V); }
static float3 normalize(float3 V) { return V * rsqrt(dot(V, V)); }
static float3 floor(float3 V) { return MakeFloat3(std::floor(V.x), std::floor(V.y), std::floor(V.z)); }
static float saturate(float V) { return std::fmin(std::fmax(V, 0.f), 1.f); }
static float min(float A, float B) { return std::fmin(A, B); }
static float max(float A, float B) { return std::fmax(A, B); }
template <class T> using StructuredBuffer = std::vector<T>;
#define float3(...) MakeFloat3(__VA_ARGS__)
#define int3(...) MakeInt3(__VA_ARGS__)
#define abs(V) std::fabs(V) // a function of that name is there on a Mac, and not on Linux
#include "../Shaders/LedLight.ush"
#undef abs
#undef float3
#undef int3

static int Wrong = 0;
static void Want(bool bRight, const char* What) { if (!bRight) { std::printf("WRONG: %s\n", What); Wrong++; } }
static bool Close(float A, float B, float Share = .001f) { return std::fabs(A - B) <= Share * std::fmax(std::fabs(A), std::fabs(B)); }

static FLedSurface White(float Roughness = 1)
{
	FLedSurface S;
	S.At = MakeFloat3(0, 0, 0);
	S.Normal = S.ToEye = MakeFloat3(0, 0, 1);
	S.Matt = MakeFloat3(1, 1, 1);
	S.Shine = MakeFloat3(0, 0, 0);
	S.Roughness = Roughness;
	return S;
}

int main()
{
	const float Pi = 3.14159265f, Candela = 10000;

	// A lamp of 1 candela 2 metres above white cloth: a quarter of a lux, and matt white gives back 1/pi of it in every direction. The reach is far away.
	const float4 Lamp = MakeFloat4(0, 0, 200, 1.f / (1e5f * 1e5f)), One = MakeFloat4(Candela, Candela / 2, 0, 3);
	const float3 Seen = LightOfLed(White(), 1, Lamp, One);
	Want(Close(Seen.x, .25f / Pi) && Close(Seen.y, .125f / Pi) && Seen.z == 0, "1 candela from 2 metres is a quarter of a lux");
	FLedSurface Turned = White();
	Turned.Normal = MakeFloat3(std::sqrt(.75f), 0, .5f);
	Want(Close(LightOfLed(Turned, 1, Lamp, One).x, .125f / Pi), "half the light at 60 degrees");
	Turned.Normal = MakeFloat3(0, 0, -1);
	Want(LightOfLed(Turned, 1, Lamp, One).x == 0, "no light on the back");
	Want(LightOfLed(White(), 1, MakeFloat4(0, 0, 200, 1.f / (200 * 200)), One).x == 0, "no light beyond the reach");
	Want(std::isfinite(LightOfLed(White(.04f), 1, MakeFloat4(0, 0, 0, 1.f / (200 * 200)), One).x), "a surface right in a lamp has a number too");

	// A surface never gives back more light than it gets: all that it reflects, added up over all directions
	for (float Roughness : {.2f, .4f, .7f, 1.f}) for (float Size : {0.f, 15.f}) for (float Tilt : {0.f, .8f, 1.3f})
	{
		FLedSurface Mirror = White(Roughness);
		Mirror.Matt = MakeFloat3(0, 0, 0);
		Mirror.Shine = MakeFloat3(1, 1, 1);
		const float4 Far = MakeFloat4(200 * std::sin(Tilt), 0, 200 * std::cos(Tilt), 1.f / (1e5f * 1e5f)), Light = MakeFloat4(Candela, Candela, Candela, Size);
		double Out = 0;
		const int Steps = 400;
		for (int U = 0; U < Steps; U++) for (int V = 0; V < Steps; V++)
		{
			const float Height = (U + .5f) / Steps, Round = 2 * Pi * (V + .5f) / Steps, Side = std::sqrt(1 - Height * Height);
			Mirror.ToEye = MakeFloat3(Side * std::cos(Round), Side * std::sin(Round), Height);
			Out += LightOfLed(Mirror, Height, Far, Light).x * Height * 2 * Pi / (double(Steps) * Steps);
		}
		const double In = .25 * std::cos(Tilt);
		if (Out > In * 1.03 || Out < In * .3) std::printf("roughness %.1f, size %.0f, tilt %.1f: %.3f of the light comes back\n", Roughness, Size, Tilt, Out / In);
		Want(Out <= In * 1.03 && Out >= In * .3, "a mirror gives back much of the light, and not more than all");
	}

	// The lights of the stage: the grid has to give the same light as asking every light
	std::vector<Stage::GridLight> Lights;
	std::vector<float4> Rest;
	double X, Y, Z, Reach; float Size, R, G, B;
	while (std::scanf("%lf %lf %lf %lf %f %f %f %f", &X, &Y, &Z, &Reach, &Size, &R, &G, &B) == 8)
	{
		Lights.push_back({{X, Y, Z}, Reach});
		Rest.push_back(MakeFloat4(R * Candela, G * Candela, B * Candela, Size));
	}
	Want(!Lights.empty(), "there are lights");
	const Stage::Grid Grid = Stage::MakeGrid(Lights, 100);
	for (size_t I = 0; I < Lights.size(); I++) LedPlaces.push_back(MakeFloat4(float(Lights[I].At[0] - Grid.Corner[0]), float(Lights[I].At[1] - Grid.Corner[1]), float(Lights[I].At[2] - Grid.Corner[2]), float(1 / (Lights[I].Reach * Lights[I].Reach))));
	LedColours = Rest;
	LedCells = Grid.Cells;
	LedCellCount.x = Grid.Count[0]; LedCellCount.y = Grid.Count[1]; LedCellCount.z = Grid.Count[2];
	LedCellsPerCm = float(1 / Grid.Cell);

	std::mt19937 Random(1);
	std::uniform_real_distribution<float> Any(-1, 1);
	const auto Way = [&] { float3 V; do V = MakeFloat3(Any(Random), Any(Random), Any(Random)); while (dot(V, V) > 1 || dot(V, V) < .01f); return normalize(V); };
	double Asked = 0, Reached = 0, Most = 0, Total = 0;
	const int Points = 200000;
	for (int I = 0; I < Points; I++)
	{
		FLedSurface S = White(.3f + .7f * std::fabs(Any(Random)));
		// A little beyond the grid on every side as well
		S.At = MakeFloat3((Any(Random) * .55f + .5f) * Grid.Count[0] * 100, (Any(Random) * .55f + .5f) * Grid.Count[1] * 100, (Any(Random) * .55f + .5f) * Grid.Count[2] * 100);
		S.Normal = Way();
		S.ToEye = Way();
		S.Shine = MakeFloat3(.04f, .04f, .04f);
		const float EyeAngle = saturate(std::fabs(dot(S.Normal, S.ToEye)) + .00001f);
		float3 Every = MakeFloat3(0, 0, 0);
		int Near = 0;
		for (size_t L = 0; L < LedPlaces.size(); L++)
		{
			Every += LightOfLed(S, EyeAngle, LedPlaces[L], LedColours[L]);
			Near += dot(LedPlaces[L].xyz - S.At, LedPlaces[L].xyz - S.At) * LedPlaces[L].w < 1;
		}
		const float3 Quick = LightOfAllLeds(S), Off = Every - Quick;
		if (dot(Off, Off) > 1e-10f * dot(Every, Every) + 1e-20f) { Want(false, "the grid gives the same light as all lights one by one"); break; }
		Total += Every.x + Every.y + Every.z;
		const int3 C = MakeInt3(floor(S.At * LedCellsPerCm));
		if (S.At.x < 0 || S.At.y < 0 || S.At.z < 0 || C.x >= LedCellCount.x || C.y >= LedCellCount.y || C.z >= LedCellCount.z) { Want(Near == 0, "no light reaches beyond the grid"); continue; }
		const uint List = uint((C.z * LedCellCount.y + C.y) * LedCellCount.x + C.x), Long = LedCells[List + 1] - LedCells[List];
		Asked += Long;
		Reached += Near;
		Most = std::fmax(Most, double(Long));
	}
	Want(Total > 0, "some light arrives");
	Want(Asked / Points < Lights.size() * .25, "a place asks only the few lights near it");
	if (!Wrong) std::printf("%zu lights, %d x %d x %d cells, %zu numbers. A place asks %.1f lights on average, at most %.0f, and %.1f of them reach it.\n", Lights.size(), Grid.Count[0], Grid.Count[1], Grid.Count[2], Grid.Cells.size(), Asked / Points, Most, Reached / Points);
	return Wrong ? 1 : 0;
}
