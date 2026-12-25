// Draws the sky of the app on the processor, without Unreal and without a graphics chip, for app.test.ts. Needs clang, for its vectors.
// sky <folder with the numbers from sky.ts> <picture>...   each picture: hour, clouds, eye height, east, up and south of where it looks, degrees from top to bottom, wide, high
// It writes red, green and blue of every pixel as 32-bit numbers, in the page's own light.
#include "../Source/StageLight/SkyHours.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iterator>
#include <string>

// ---- As much of the shader language as Sky.ush needs ----
typedef unsigned int uint;
typedef float float2 __attribute__((ext_vector_type(2)));
typedef float float3 __attribute__((ext_vector_type(3)));
typedef float float4 __attribute__((ext_vector_type(4)));
static float2 MakeFloat2(float X, float Y) { float2 V; V.x = X; V.y = Y; return V; }
static float3 MakeFloat3(float X, float Y, float Z) { float3 V; V.x = X; V.y = Y; V.z = Z; return V; }
static float dot(float2 A, float2 B) { return A.x * B.x + A.y * B.y; }
static float dot(float3 A, float3 B) { return A.x * B.x + A.y * B.y + A.z * B.z; }
template <class V> static float length(V A) { return std::sqrt(dot(A, A)); }
template <class V> static V normalize(V A) { return A * (1 / length(A)); }
static float3 cross(float3 A, float3 B) { return MakeFloat3(A.y * B.z - A.z * B.y, A.z * B.x - A.x * B.z, A.x * B.y - A.y * B.x); }
static float min(float A, float B) { return std::fmin(A, B); }
static float max(float A, float B) { return std::fmax(A, B); }
static int min(int A, int B) { return A < B ? A : B; }
static float clamp(float V, float A, float B) { return min(max(V, A), B); }
static float3 clamp(float3 V, float A, float B) { return MakeFloat3(clamp(V.x, A, B), clamp(V.y, A, B), clamp(V.z, A, B)); }
static float saturate(float V) { return clamp(V, 0, 1); }
template <class V> static V lerp(V A, V B, float K) { return A + (B - A) * K; }
static float frac(float V) { return V - std::floor(V); }
#ifndef _LIBCPP_VERSION // the library of a Mac has these for float already
static float exp(float V) { return std::exp(V); }
static float pow(float V, float By) { return std::pow(V, By); }
static float log2(float V) { return std::log2(V); }
static float atan2(float Y, float X) { return std::atan2(Y, X); }
static float asin(float V) { return std::asin(V); }
static float sin(float V) { return std::sin(V); }
static float tan(float V) { return std::tan(V); }
static float floor(float V) { return std::floor(V); }
#endif
template <class T> using StructuredBuffer = std::vector<T>;

static std::string Folder;
template <class T> static std::vector<T> Read(const char* Name)
{
	std::ifstream File(Folder + "/" + Name, std::ios::binary);
	const std::vector<char> Bytes{std::istreambuf_iterator<char>(File), {}};
	if (Bytes.empty() || Bytes.size() % sizeof(T)) { std::fprintf(stderr, "%s is missing or cut off\n", Name); std::exit(1); }
	std::vector<T> Out(Bytes.size() / sizeof(T));
	std::memcpy(static_cast<void*>(Out.data()), Bytes.data(), Bytes.size());
	return Out;
}

/** A picture that repeats at its edges, with smaller and smaller copies as a graphics chip keeps them. */
struct Picture
{
	struct Copy { int Wide, High; std::vector<float> Value; };
	int Channels;
	std::vector<Copy> Copies;
	Picture(const char* Name, int Wide, int High, int InChannels, bool bCopies) : Channels(InChannels)
	{
		const std::vector<unsigned char> Bytes = Read<unsigned char>(Name);
		Copies.push_back({Wide, High, {}});
		for (unsigned char B : Bytes) Copies[0].Value.push_back(B / 255.f);
		while (bCopies && Copies.back().Wide > 1)
		{
			const Copy Last = Copies.back();
			Copy Next{Last.Wide / 2, Last.High / 2, {}};
			for (int Y = 0; Y < Next.High; Y++) for (int X = 0; X < Next.Wide; X++) for (int C = 0; C < Channels; C++)
			{
				const auto At = [&](int U, int V) { return Last.Value[size_t(((Y * 2 + V) * Last.Wide + X * 2 + U) * Channels + C)]; };
				Next.Value.push_back((At(0, 0) + At(1, 0) + At(0, 1) + At(1, 1)) / 4);
			}
			Copies.push_back(Next);
		}
	}
	float Smooth(const Copy& From, float U, float V, int C, bool bRoundV) const
	{
		const float X = U * From.Wide - .5f, Y = V * From.High - .5f, FX = std::floor(X), FY = std::floor(Y);
		const auto At = [&](int I, int J)
		{
			I = ((I % From.Wide) + From.Wide) % From.Wide;
			J = bRoundV ? ((J % From.High) + From.High) % From.High : std::max(0, std::min(From.High - 1, J));
			return From.Value[size_t((J * From.Wide + I) * Channels + C)];
		};
		const int I = int(FX), J = int(FY);
		return lerp(lerp(At(I, J), At(I + 1, J), X - FX), lerp(At(I, J + 1), At(I + 1, J + 1), X - FX), Y - FY);
	}
	float Look(float U, float V, float Blur, int C, bool bRoundV = true) const
	{
		const float Most = float(Copies.size() - 1), At = clamp(Blur, 0, Most);
		const size_t I = size_t(At);
		const float A = Smooth(Copies[I], U, V, C, bRoundV);
		return At == float(I) ? A : lerp(A, Smooth(Copies[I + 1], U, V, C, bRoundV), At - float(I));
	}
};
static const Picture *Noise, *MilkyWay;
static float SkyNoise(float2 At, float Blur) { return Noise->Look(At.x, At.y, Blur, 0); }
static float3 SkyMilkyWay(float2 At) { return MakeFloat3(MilkyWay->Look(At.x, At.y, 0, 0, false), MilkyWay->Look(At.x, At.y, 0, 1, false), MilkyWay->Look(At.x, At.y, 0, 2, false)); }

#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define abs(V) std::fabs(V) // a function of that name is there on a Mac, and not on Linux
#include "../Shaders/Sky.ush"
#undef abs
#undef float2
#undef float3

static float3 Vector(Stage::Three V) { return MakeFloat3(V.X, V.Y, V.Z); }

int main(int Count, char** Words)
{
	if (Count < 2 || (Count - 2) % 9) return 1;
	Folder = Words[1];
	const std::vector<Stage::Hour> Day = Read<Stage::Hour>("hours");
	const Picture Grain("noise", 512, 512, 1, true), Milky("galaxy", 1536, 288, 3, false);
	Noise = &Grain;
	MilkyWay = &Milky;
	SkyStars = Read<float4>("stars");
	SkyStarCells = Read<uint>("starCells");
	SkyRanges = Read<float4>("ranges");
	SkyOutline = Read<float>("outline");
	const std::vector<float> More = Read<float>("more"); // the Milky Way's axes, the compass on the stage, the highest mountain
	SkyGalaxyX = MakeFloat3(More[0], More[1], More[2]);
	SkyGalaxyY = MakeFloat3(More[3], More[4], More[5]);
	SkyGalaxyZ = MakeFloat3(More[6], More[7], More[8]);
	SkyNorth = MakeFloat2(More[9], More[10]);
	SkyEast = MakeFloat2(More[11], More[12]);
	SkyHighest = More[13];
	SkyStarCellCount = int(More[14]);
	SkyRangeCount = int(SkyRanges.size() / 2);

	for (int P = 2; P < Count; P += 9)
	{
		float V[9];
		for (int I = 0; I < 9; I++) V[I] = float(std::atof(Words[P + I]));
		const Stage::Hour Now = Stage::HourAt(Day, V[0]);
		SkyZenith = Vector(Now.Zenith);
		SkyNear = Vector(Now.Near);
		SkyFar = Vector(Now.Far);
		SkySun = Vector(Now.Sun);
		SkySunDir = normalize(Vector(Now.SunDir));
		SkyMoonDir = normalize(Vector(Now.MoonDir));
		SkySunStrength = Now.SunStrength;
		SkyClear = Now.Clear;
		SkyNight = Now.Night;
		SkyMilky = Now.Milky;
		SkyStarlight = Now.Stars;
		SkyTurnX = Vector(Now.TurnX);
		SkyTurnY = Vector(Now.TurnY);
		SkyTurnZ = Vector(Now.TurnZ);
		SkyClouds = V[1];
		SkyDrift = 0;
		SkyEye = V[2];
		const int Wide = int(V[7]), High = int(V[8]);
		const float3 Ahead = normalize(MakeFloat3(V[3], V[4], V[5])), Right = normalize(cross(Ahead, MakeFloat3(0, 1, 0))), Up = cross(Right, Ahead);
		const float Half = std::tan(V[6] * 3.14159265f / 360);
		SkyPixel = SkyStarPixel = 2 * Half / float(High);
		std::vector<float> Out;
		for (int Y = 0; Y < High; Y++) for (int X = 0; X < Wide; X++)
		{
			const float3 C = SkyLook(normalize(Ahead + Right * ((X + .5f - Wide * .5f) * SkyPixel) - Up * ((Y + .5f - High * .5f) * SkyPixel)));
			Out.insert(Out.end(), {C.x, C.y, C.z});
		}
		std::fwrite(Out.data(), sizeof(float), Out.size(), stdout);
	}
	return 0;
}
