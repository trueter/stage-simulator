// Paints the plain of the app on the processor, without Unreal and without a graphics chip, for sky.test.ts. Needs clang, for its vectors.
// ground <folder with the pictures from sky.ts and plain.ts> <x and z of the middle of the wide one> <metres across the sharp one and the wide one> <red, green and blue of the sand> <picture>...
// each picture: eye and what it looks at, both x, y and z in metres on the stage, degrees from top to bottom, wide, high
// It writes red, green and blue of every pixel as 32-bit numbers.
#include "shader.h"

struct SamplerState {};
struct Texture2D
{
	const Picture* Shows; // nothing: an even colour
	bool bRound;          // starts again at its edges
};
static float3 Sand;

// A graphics chip blurs a picture as much as it is made smaller. How much that is, it sees in the next pixels to the right and below
static int Call, Pixel;
static float Blur[16];
static float2 Places[3][16];
static float Dots[16]; // pixels across
static float4 Texture2DSample(Texture2D From, SamplerState, float2 At)
{
	const int N = Call++;
	Places[Pixel][N] = At;
	if (!From.Shows) return MakeFloat4(Sand, 1);
	Dots[N] = float(From.Shows->Copies[0].Wide);
	const float2 In = From.bRound ? At : MakeFloat2(saturate(At.x), saturate(At.y));
	const auto Part = [&](int C) { return C < From.Shows->Channels ? From.Shows->Look(In.x, In.y, Blur[N], C, From.bRound) : 0; };
	return MakeFloat4(MakeFloat3(Part(0), Part(1), Part(2)), 1);
}

#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define float4(...) MakeFloat4(__VA_ARGS__)
#define abs(V) std::fabs(V)
#include "../Shaders/Ground.ush"
#undef abs
#undef float2
#undef float3
#undef float4

int main(int Count, char** Words)
{
	if (Count < 9 || (Count - 9) % 9) return 1;
	Folder = Words[1];
	const auto Number = [&](int I) { return float(std::atof(Words[I])); };
	const Picture Grain("noise", 512, 512, 1, true), Near("near", 1024, 1024, 3, true), Far("far", 2048, 2048, 1, true);
	const float2 Middle = MakeFloat2(Number(2), Number(3)), Size = MakeFloat2(Number(4), Number(5));
	Sand = MakeFloat3(Number(6), Number(7), Number(8));
	const Texture2D Even{nullptr, true}, Noise{&Grain, true}, Sharp{&Near, false}, Wide{&Far, false};

	for (int P = 9; P < Count; P += 9)
	{
		const float3 Eye = MakeFloat3(Number(P), Number(P + 1), Number(P + 2)), Ahead = normalize(MakeFloat3(Number(P + 3), Number(P + 4), Number(P + 5)) - Eye), Right = normalize(cross(Ahead, MakeFloat3(0, 1, 0))), Up = cross(Right, Ahead);
		const int Columns = int(Number(P + 7)), Rows = int(Number(P + 8));
		const float Step = 2 * std::tan(Number(P + 6) * 3.14159265f / 360) / float(Rows);
		const auto Paint = [&](int X, int Y)
		{
			const float3 Way = Ahead + Right * ((X + .5f - Columns * .5f) * Step) - Up * ((Y + .5f - Rows * .5f) * Step), Spot = Eye - Way * (Eye.y / Way.y);
			Call = 0;
			return GroundPaint(Even, {}, Noise, {}, Sharp, {}, Wide, {}, Middle, Size, MakeFloat2(Spot.x, Spot.z), length(Spot - Eye));
		};
		std::vector<float> Out;
		for (int Y = 0; Y < Rows; Y++) for (int X = 0; X < Columns; X++)
		{
			for (float& B : Blur) B = 0;
			for (int Again = 0; Again < 2; Again++) // where it looks into the streets depends on the noise it has seen before
			{
				for (Pixel = 0; Pixel < 3; Pixel++) Paint(X + (Pixel == 1), Y + (Pixel == 2));
				for (int N = 0; N < Call; N++) Blur[N] = std::log2(std::fmax(1e-6f, std::fmax(length(Places[1][N] - Places[0][N]), length(Places[2][N] - Places[0][N])) * Dots[N]));
			}
			Pixel = 0;
			const float4 C = Paint(X, Y);
			Out.insert(Out.end(), {C.x, C.y, C.z});
		}
		std::fwrite(Out.data(), sizeof(float), Out.size(), stdout);
	}
	return 0;
}
