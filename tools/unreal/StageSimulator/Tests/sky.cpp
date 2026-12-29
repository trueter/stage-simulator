// Draws the sky of the app on the processor, without Unreal and without a graphics chip, for sky.test.ts. Needs clang, for its vectors.
// sky <folder with the numbers from sky.ts> <picture>...   each picture: hour, clouds, eye height, east, up and south of where it looks, degrees from top to bottom, wide, high
// It writes red, green and blue of every pixel as 32-bit numbers, in the page's own light.
#include "../Source/StageLight/SkyHours.h"
#include "shader.h"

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
	const std::vector<float> More = Read<float>("more"); // the Milky Way's axes, the compass on the stage, the highest mountain, how many cells the stars have, how green the mountains are, where their snow begins
	SkyGalaxyX = MakeFloat3(More[0], More[1], More[2]);
	SkyGalaxyY = MakeFloat3(More[3], More[4], More[5]);
	SkyGalaxyZ = MakeFloat3(More[6], More[7], More[8]);
	SkyNorth = MakeFloat2(More[9], More[10]);
	SkyEast = MakeFloat2(More[11], More[12]);
	SkyHighest = More[13];
	SkyGreen = More[15];
	SkySnow = More[16];
	SkyStarCellCount = int(More[14]);
	SkyRangeFirst = 0;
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
