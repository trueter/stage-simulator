// Draws the laser on the processor, without Unreal and without a graphics chip, for laser.test.ts. Needs clang, for its vectors.
// laser <folder> <picture>...   with 21 numbers for each picture: eye and what it looks at, both x, y and z in metres on the stage, degrees from top to bottom, wide, high,
//   then seconds, the pattern by its number, beams, spread, tilt, speed, 1 for a rainbow, red, green and blue, how far it has turned in radians, and how much night it is
// It writes red, green and blue of every pixel as 32-bit numbers. "room" says what the beams can hit, see room.h.
#include "room.h"

static float LaserNoise(float2) { return 0; } // only the haze needs it, see haze.cpp

#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#include "../Shaders/Laser.ush"
#undef float2
#undef float3

/** A corner: how far it is to the right, up and ahead of the camera, and what the shader wants to know there. */
struct FCorner
{
	double Right, Up, Ahead;
	float Own[6];
};
static FCorner Between(const FCorner& A, const FCorner& B, double K)
{
	FCorner Out{A.Right + (B.Right - A.Right) * K, A.Up + (B.Up - A.Up) * K, A.Ahead + (B.Ahead - A.Ahead) * K, {}};
	for (int I = 0; I < 6; I++) Out.Own[I] = A.Own[I] + (B.Own[I] - A.Own[I]) * float(K);
	return Out;
}

struct FPaper
{
	int Wide, High;
	double Steep; // half the height of the picture, one metre ahead
	std::vector<float> Light;

	template <class F> void Triangle(const FCorner& A, const FCorner& B, const FCorner& C, F Shade)
	{
		constexpr double Close = .1;
		std::vector<FCorner> Cut; // what is behind the camera goes
		const FCorner* All[] = {&A, &B, &C};
		for (int I = 0; I < 3; I++)
		{
			const FCorner &One = *All[I], &Next = *All[(I + 1) % 3];
			if (One.Ahead > Close) Cut.push_back(One);
			if ((One.Ahead > Close) != (Next.Ahead > Close)) Cut.push_back(Between(One, Next, (Close - One.Ahead) / (Next.Ahead - One.Ahead)));
		}
		for (size_t I = 2; I < Cut.size(); I++) Fill(Cut[0], Cut[I - 1], Cut[I], Shade);
	}
	template <class F> void Fill(const FCorner& A, const FCorner& B, const FCorner& C, F Shade)
	{
		const FCorner* All[] = {&A, &B, &C};
		double X[3], Y[3];
		for (int I = 0; I < 3; I++)
		{
			X[I] = (All[I]->Right / All[I]->Ahead / Steep * High + Wide) / 2;
			Y[I] = (High - All[I]->Up / All[I]->Ahead / Steep * High) / 2;
		}
		const double Area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
		if (std::abs(Area) < 1e-9) return;
		const int Top = std::max(0, int(std::floor(std::min({Y[0], Y[1], Y[2]})))), Bottom = std::min(High - 1, int(std::ceil(std::max({Y[0], Y[1], Y[2]}))));
		const int Left = std::max(0, int(std::floor(std::min({X[0], X[1], X[2]})))), Right = std::min(Wide - 1, int(std::ceil(std::max({X[0], X[1], X[2]}))));
		for (int Row = Top; Row <= Bottom; Row++) for (int Column = Left; Column <= Right; Column++)
		{
			const double U = Column + .5, V = Row + .5;
			double K[3];
			bool bIn = true;
			for (int I = 0; I < 3; I++)
			{
				const int J = (I + 1) % 3, L = (I + 2) % 3;
				K[I] = ((X[L] - X[J]) * (V - Y[J]) - (U - X[J]) * (Y[L] - Y[J])) / Area;
				if (K[I] < 0) bIn = false;
				K[I] /= All[I]->Ahead;
			}
			if (!bIn) continue;
			float Own[6];
			for (int I = 0; I < 6; I++) Own[I] = float((K[0] * All[0]->Own[I] + K[1] * All[1]->Own[I] + K[2] * All[2]->Own[I]) / (K[0] + K[1] + K[2]));
			const float3 C3 = Shade(Own);
			float* To = &Light[size_t((Row * Wide + Column) * 3)];
			To[0] += C3.x;
			To[1] += C3.y;
			To[2] += C3.z;
		}
	}
};

int main(int Count, char** Words)
{
	constexpr int Each = 21;
	if (Count < 2 + Each || (Count - 2) % Each) return 1;
	Folder = Words[1];
	const Stage::LaserRoom Room = ReadRoom();
	const float3 From = MakeFloat3(float(Room.From[0]), float(Room.From[1]), float(Room.From[2]));
	for (int P = 2; P < Count; P += Each)
	{
		const auto Number = [&](int I) { return std::atof(Words[P + I]); };
		const auto Three = [&](int I) { return MakeFloat3(float(Number(I)), float(Number(I + 1)), float(Number(I + 2))); };
		const float3 Eye = Three(0), Ahead = normalize(Three(3) - Eye), Right = normalize(cross(Ahead, MakeFloat3(0, 1, 0))), Up = cross(Right, Ahead);
		FPaper Paper{int(Number(7)), int(Number(8)), std::tan(Number(6) * 3.14159265358979 / 360), {}};
		Paper.Light.resize(size_t(Paper.Wide * Paper.High * 3));
		Stage::LaserSettings L;
		const float Time = float(Number(9)), Night = float(Number(20));
		L.Pattern = Stage::LaserPattern(int(Number(10)));
		L.Beams = Number(11);
		L.Spread = Number(12);
		L.Tilt = Number(13);
		L.Speed = Number(14);
		L.bRainbow = Number(15) > 0;
		for (int I = 0; I < 3; I++) L.Colour[I] = float(Number(16 + I));
		const float Dust = Stage::DustLight(L, Night), Spots = Stage::SpotLight(L, Night);
		const std::vector<Stage::LaserBeam> Beams = Stage::BeamsNow(L, Number(9), Number(19), Room);
		const auto End = [&](size_t I) { return MakeFloat3(float(Beams[I].End[0]), float(Beams[I].End[1]), float(Beams[I].End[2])); };
		const auto Colour = [&](size_t I) { return MakeFloat3(Beams[I].Colour[0], Beams[I].Colour[1], Beams[I].Colour[2]); };
		const auto See = [&](float3 At, float3 A, float3 B) { return FCorner{dot(At - Eye, Right), dot(At - Eye, Up), dot(At - Eye, Ahead), {A.x, A.y, A.z, B.x, B.y, B.z}}; };

		if (Stage::IsSheet(L.Pattern))
			for (size_t I = 1; I < Beams.size(); I++)
				Paper.Triangle(See(From, From, Colour(I - 1)), See(End(I - 1), End(I - 1), Colour(I - 1)), See(End(I), End(I), Colour(I)), [&](const float* Own)
				{
					return LaserSheet(MakeFloat3(Own[3], Own[4], Own[5]), MakeFloat3(Own[0], Own[1], Own[2]), From, Eye, Time) * Dust;
				});
		else
			for (size_t I = 0; I < Beams.size(); I++)
			{
				const auto Corner = [&](float Along, float Side)
				{
					const float3 Middle = From + (End(I) - From) * Along;
					return See(LaserCorner(Middle, From, End(I), Side, Eye, float(Paper.High)), Middle, MakeFloat3(Side, length(Middle - From), LaserToward(Middle, From, End(I), Eye)));
				};
				const auto Shade = [&](const float* Own) { return LaserBeam(Colour(I) * 1.5f, MakeFloat3(Own[0], Own[1], Own[2]), Own[3], Own[4], Own[5], Time) * Dust; };
				const FCorner A = Corner(0, -1), B = Corner(1, -1), C = Corner(1, 1), D = Corner(0, 1);
				Paper.Triangle(A, B, C, Shade);
				Paper.Triangle(A, C, D, Shade);
			}
		for (size_t I = 0; I < Beams.size(); I++)
		{
			if (!Beams[I].bStops) continue;
			const float3 Middle = End(I) + MakeFloat3(0, .02f, 0);
			const float Half = .08f * float(Paper.Steep);
			const auto Corner = [&](float X, float Y) { return See(Middle + Right * (X * Half) + Up * (Y * Half), MakeFloat3(X, Y, 0), MakeFloat3(0, 0, 0)); };
			const auto Shade = [&](const float* Own) { return (Colour(I) + MakeFloat3(.1f, .1f, .1f)) * (LaserSpot(length(MakeFloat2(Own[0], Own[1]))) * Spots); };
			const FCorner A = Corner(-1, -1), B = Corner(1, -1), C = Corner(1, 1), D = Corner(-1, 1);
			Paper.Triangle(A, B, C, Shade);
			Paper.Triangle(A, C, D, Shade);
		}
		std::fwrite(Paper.Light.data(), sizeof(float), Paper.Light.size(), stdout);
	}
	return 0;
}
