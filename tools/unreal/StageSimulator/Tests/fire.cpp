// Draws the fire on the processor, without Unreal and without a graphics chip, for fire.test.ts. Needs clang, for its vectors.
// fire <folder> <picture>...   with 10 numbers for each picture: eye and what it looks at, both x, y and z in metres on the stage, degrees from top to bottom, wide, high, seconds
// It writes red, green, blue of every pixel, and how much of what is behind it the fire hides, as 32-bit numbers.
// "noise" is the page's noise, 512 pixels wide, "shapes" the picture of the symbols, "about" its size and how to read it, then five numbers for each symbol, and x, z, height and size of the heart. "beams" has 13 numbers for each beam. "ink" has the letters of some words, which are sung one second after another, a sixth of the picture each, and "say" the direction to their middle, half their height, how far their flames reach, the seconds since they began, how far they have gone out, and FireLit of the symbols. If the ink is empty, nothing is said.
#include "../Source/StageSimulator/WordPicture.h"
#include "shader.h"

#include <memory>

static const Picture *Noise, *Shapes, *Letters = nullptr;
static const Stage::WordSizes Sizes;
static std::vector<float> About;
static float FireNoise(float2 At) { return Noise->Look(At.x, At.y, 0, 0); }
static float FireWord(float2 At, int Number) { return Letters->Look(clamp(At.x / Sizes.Across() * .5f + .5f, 0, 1), clamp(.5f - At.y / Sizes.Reach * .5f, 0, 1), 0, Number); }
static float FireShape(float2 At, int Which)
{
	if (Which == 4) return FireWord(At, 0) * Sizes.Far + Sizes.Nearest;
	const float Wide = About[0], Half = About[1], Least = .5f / Wide;
	const float U = clamp(At.x / Half * .5f + .5f, Least, 1 - Least), V = clamp(.5f - At.y / Half * .5f, Least, 1 - Least);
	return Shapes->Look((U + float(Which & 1)) / 2, (V + float(Which >> 1)) / 2, 0, 0) * About[3] + About[2];
}
#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define float4(...) MakeFloat4(__VA_ARGS__)
static float4 MakeFloat4(float X, float Y, float Z, float W) { return MakeFloat4(MakeFloat3(X, Y, Z), W); }
#include "../Shaders/Fire.ush"
#include "../Shaders/Wood.ush"
#undef float2
#undef float3
#undef float4

struct FHit
{
	float Far = 1e9f;
	float3 Faces = MakeFloat3(0, 1, 0);
	float Shade = 0; // 0: no wood
};

int main(int Count, char** Words)
{
	constexpr int Each = 10;
	if (Count < 2 + Each || (Count - 2) % Each) return 1;
	Folder = Words[1];
	About = Read<float>("about");
	const Picture ItsNoise("noise", 512, 512, 1, false), ItsShapes("shapes", int(About[0]) * 2, int(About[0]) * 2, 1, false);
	Noise = &ItsNoise;
	Shapes = &ItsShapes;
	const std::vector<float> Say = Read<float>("say");
	Stage::Ink Ink{Sizes.Wide, Sizes.High, Read<uint8_t>("ink"), {}};
	Stage::Line Line{0, "123456", {}, true, 0};
	for (size_t I = 0; I < 6; I++)
	{
		const float Each = float(Sizes.Wide) / 6;
		Ink.Letters.push_back({I, I + 1, Each * float(I), Each * float(I + 1), 0, float(Sizes.High)});
		Line.Sung.push_back({I, double(I)});
		Line.Sung.push_back({I + 1, double(I)});
	}
	const Stage::WordPicture Said = Stage::PictureOf(Ink, Line, Sizes);
	std::vector<float> Values;
	for (const uint16_t V : Said.Pixels) Values.push_back(float(V) / 65535);
	const std::unique_ptr<Picture> ItsWords(Values.empty() ? nullptr : new Picture(Sizes.Wide, Sizes.High, 2, Values));
	Letters = ItsWords.get();
	const std::vector<float> Beams = Read<float>("beams");
	const float* Heart = &About[About.size() - 4];
	const float3 Place = MakeFloat3(Heart[0], 0, Heart[1]);
	const float High = Heart[2], Size = Heart[3];
	for (int P = 2; P < Count; P += Each)
	{
		const auto Number = [&](int I) { return float(std::atof(Words[P + I])); };
		const float3 Eye = MakeFloat3(Number(0), Number(1), Number(2)), Ahead = normalize(MakeFloat3(Number(3), Number(4), Number(5)) - Eye), Right = normalize(cross(Ahead, MakeFloat3(0, 1, 0))), Up = cross(Right, Ahead);
		const int Wide = int(Number(7)), Tall = int(Number(8));
		const float Steep = std::tan(Number(6) * 3.1415927f / 360), Time = Number(9);
		std::vector<float> Out;
		for (int Y = 0; Y < Tall; Y++) for (int X = 0; X < Wide; X++)
		{
			const float3 Way = normalize(Ahead + Right * ((X + .5f - Wide * .5f) / Tall * 2 * Steep) + Up * ((Tall * .5f - Y - .5f) / Tall * 2 * Steep)), Here = Eye - Place;
			FHit Hit;
			if (Way.y < 0) Hit.Far = -Eye.y / Way.y;
			for (size_t I = 0; I + 12 < Beams.size(); I += 13)
			{
				const float* B = &Beams[I];
				const float3 Middle = MakeFloat3(B[0], B[1], B[2]) - Here, Along = MakeFloat3(B[3], B[4], B[5]), Across = MakeFloat3(B[6], B[7], B[8]);
				const float Miss = dot(Middle, Middle) - dot(Middle, Way) * dot(Middle, Way);
				if (Miss > B[9] * B[9] + .1f) continue;
				const float3 Axes[] = {Along, cross(Across, Along), Across};
				float From = 0, To = Hit.Far;
				float3 Faces = Way;
				for (int K = 0; K < 3; K++)
				{
					const float Move = dot(Way, Axes[K]), To2 = dot(Middle, Axes[K]), Safe = std::fabs(Move) < 1e-6f ? 1e-6f : Move, A = (To2 - B[9 + K]) / Safe, C = (To2 + B[9 + K]) / Safe;
					if (min(A, C) > From) { From = min(A, C); Faces = Axes[K] * (Move > 0 ? -1.f : 1.f); }
					To = min(To, max(A, C));
				}
				if (From > 0 && From < To) Hit = {From, Faces, B[12]};
			}
			// A plain night, only so that there is something to see the fire against
			float3 Light = Way.y > 0 ? MakeFloat3(.012f, .014f, .03f) * (1 - .6f * Way.y) : MakeFloat3(0, 0, 0);
			const float3 At = Here + Way * Hit.Far;
			if (Hit.Far < 1e8f)
			{
				const float3 To = MakeFloat3(0, 4.5f, 0) - At;
				const float Arrives = 90 * FireFlicker(Time) * max(dot(To, Hit.Faces), 0) / std::pow(dot(To, To) + 4, 1.5f) + .012f, Coarse = FireNoise(MakeFloat2(At.x + At.y, At.z - At.y) * .21f), Fine = FireNoise(MakeFloat2(At.x + At.y * .7f, At.z - At.y * .9f) * 1.13f);
				Light = Hit.Shade > 0 ? WoodPaint(Hit.Shade, At.y, Coarse, Fine) * MakeFloat3(1, .5f, .2f) * Arrives + WoodGlow(At.y, Coarse, Fine, FireFlicker(Time)) : MakeFloat3(.45f, .3f, .17f) * MakeFloat3(1, .5f, .2f) * Arrives;
			}
			float Hidden = 0;
			const auto Add = [&](float4 Its) { Light = Light * (1 - Its.w) + Its.xyz; Hidden = 1 - (1 - Hidden) * (1 - Its.w); };
			if (Hit.Far > 1e8f) for (int S = 0; S < 4; S++)
			{
				const float* Its = &About[size_t(4 + S * 5)];
				const float3 Middle = MakeFloat3(Its[0], Its[1], Its[2]), Aside = normalize(cross(Middle, MakeFloat3(0, 1, 0)));
				const float Close = dot(Way, Middle) * Its[3];
				if (Close <= 0) continue;
				const float2 Spot = MakeFloat2(dot(Way, Aside) / Close, dot(Way, cross(Aside, Middle)) / Close);
				if (std::fabs(Spot.x) < About[1] && std::fabs(Spot.y) < About[1])
				{
					const float Burns = FireBurns(lerp(-1.9f, 1.9f, clamp(Say[7], 0, 1)) - Spot.x, .24f, clamp(Say[7] - 1, 0, 1), FireRough(Spot, S));
					Add(FireSymbol(Spot, S, Its[4], 1, Burns, 0, 0, Time));
				}
			}
			if (Hit.Far > 1e8f && Letters)
			{
				const float3 Middle = MakeFloat3(Say[0], Say[1], Say[2]), Aside = normalize(cross(Middle, MakeFloat3(0, 1, 0)));
				const float Close = dot(Way, Middle) * Say[3];
				const float2 Spot = MakeFloat2(dot(Way, Aside) / Close, dot(Way, cross(Aside, Middle)) / Close);
				if (Close > 0 && std::fabs(Spot.x) < min(Said.Half + Sizes.Reach - 1, Sizes.Across()) && std::fabs(Spot.y) < Sizes.Reach)
				{
					const float Rough = FireRough(Spot, 4);
					const auto Since = [&](float2 At) { return Say[5] - FireWord(At, 1) * Stage::LatestLetter; };
					float Glows = 0;
					for (int I = 0; I < 24; I++) // as in Fire.usf
					{
						const float Turn = float(I) * 2.3999632f, Off = .3f * std::sqrt((float(I) + .5f) / 24);
						const float2 At = Spot + MakeFloat2(std::cos(Turn), std::sin(Turn)) * Off;
						const float There = Since(At);
						Glows += FireBurns(There, .06f, Say[6], Rough) * (1 + 1.5f * std::exp(-4 * max(There, 0.f))) * (1 - FireStep(-.06f, .08f, FireShape(At, 4))) * (1 - Off / .3f) / 5;
					}
					const float Burns = FireBurns(Since(Spot), .06f, Say[6], Rough);
					Add(FireSymbol(Spot, 4, Say[4], Said.Half, Burns, Glows, Burns * std::exp(-5 * max(Since(Spot), 0.f)), Time));
				}
			}
			Add(FireLook(Here, Way, Hit.Far, Size, High, Time, frac(52.9829189f * frac(.06711056f * X + .00583715f * Y))));
			for (float V : {Light.x, Light.y, Light.z, Hidden}) Out.push_back(V);
		}
		for (int I = 0; I < 160; I++) // sparks, one pixel each
		{
			const float4 Its = FireSpark(I, Size, High, Time);
			const float3 To = Its.xyz + Place - Eye;
			const float Off = dot(To, Ahead);
			if (Off < .1f) continue;
			const int X = int(std::floor((dot(To, Right) / Off / Steep * Tall + Wide) / 2)), Y = int(std::floor((1 - dot(To, Up) / Off / Steep) * Tall / 2));
			if (X < 0 || Y < 0 || X >= Wide || Y >= Tall) continue;
			for (int C = 0; C < 3; C++) Out[size_t((Y * Wide + X) * 4 + C)] += Its.w * (C == 0 ? 3 : C == 1 ? 1.25f : .3f);
		}
		std::fwrite(Out.data(), sizeof(float), Out.size(), stdout);
	}
	return 0;
}
