// Lets the animals of the app run without Unreal, and bends them, for animals.test.ts. Needs clang, for its vectors.
// animals <folder> reads "solid" and "covered", one byte for every cell of the walking map, and "plan", numbers of 64 bits: focus x and z, x, z and radius of the island on which the other themes stand, the spots with their length first, what a theme has put in their way in the same way, how many kinds belong to a theme, then for each kind its step, size, slowest and fastest speed, its dances and its coats, both with their length first.
// On its input a line for each frame: seconds, beats, share, x, y and z of the camera, 1 to write all cells as 32-bit numbers, the theme, and how many people there are, with x and z for each.
// animals <folder> <row> reads "table", and "corners": place, direction, and the four numbers of a part. It writes 32-bit numbers for each corner of the animal in this row: place, direction, paint and light.
#include "../Source/StageSimulator/Animals.h"
#include "shader.h"

struct int3 { int X, Y, Z; int3(int InX, int InY, int InZ) : X(InX), Y(InY), Z(InZ) {} };
struct Texture2D
{
	std::vector<float> V;
	float4 Load(int3 At) const { const float* F = V.data() + (At.Y * Stage::AnimalCells + At.X) * 4; return MakeFloat4(MakeFloat3(F[0], F[1], F[2]), F[3]); }
};
#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define float4(...) MakeFloat4(__VA_ARGS__)
#include "../Shaders/Animals.ush"
#undef float2
#undef float3
#undef float4

static int Bend(float Row)
{
	Texture2D Table;
	Table.V = Read<float>("table");
	const std::vector<float> Corners = Read<float>("corners");
	for (size_t I = 0; I + 9 < Corners.size(); I += 10)
	{
		const float* C = Corners.data() + I;
		const float4 Part = MakeFloat4(MakeFloat3(C[6], C[7], C[8]), C[9]);
		const FAnimalCorner Bent = AnimalBody(Table, Row, MakeFloat3(C[0], C[1], C[2]), MakeFloat3(C[3], C[4], C[5]), Part);
		for (const float3 V : {Bent.At, Bent.Faces, AnimalPaint(Table, Row, Part.y), AnimalLamp(Table, Row, Part)})
		{
			const float Out[] = {V.x, V.y, V.z};
			std::fwrite(Out, sizeof(float), 3, stdout);
		}
	}
	return 0;
}

int main(int Count, char** Words)
{
	if (Count < 2) return 1;
	Folder = Words[1];
	if (Count == 3) return Bend(float(std::atoi(Words[2])));

	const std::vector<double> Numbers = Read<double>("plan");
	size_t At = 0;
	const auto Next = [&] { return Numbers.at(At++); };
	const auto Several = [&]
	{
		std::vector<double> Out;
		for (double Left = Next(); Left > 0; Left--) Out.push_back(Next());
		return Out;
	};
	const double FocusX = Next(), FocusZ = Next(), IsleX = Next(), IsleZ = Next(), IsleRadius = Next();
	const Stage::CrowdBeach Beach{IsleX, IsleZ, IsleRadius};
	std::vector<Stage::CrowdSpot> Spots;
	const std::vector<double> Places = Several();
	for (size_t I = 0; I + 1 < Places.size(); I += 2) Spots.push_back({Places[I], Places[I + 1], Stage::CrowdKind::Floor});
	const std::vector<double> Around = Several();
	std::vector<std::array<double, 3>> Stands;
	for (size_t I = 0; I + 2 < Around.size(); I += 3) Stands.push_back({Around[I], Around[I + 1], Around[I + 2]});
	const int Each = int(Next());
	std::vector<Stage::AnimalKind> Kinds;
	while (At < Numbers.size())
	{
		Stage::AnimalKind& It = Kinds.emplace_back();
		It.Step = Stage::AnimalStep(int(Next()));
		It.Size = Next();
		It.Slowest = Next();
		It.Fastest = Next();
		for (const double Dance : Several()) It.Dances.push_back(Stage::AnimalDance(int(Dance)));
		const std::vector<double> V = Several();
		for (size_t I = 0; I < V.size(); I++) (I % 18 ? It.Coats.back() : It.Coats.emplace_back())[I % 18 / 3][I % 3] = V[I];
	}

	Stage::Animals Herd(std::move(Kinds), Each, std::move(Spots), FocusX, FocusZ, Stage::CrowdMap(Read<uint8_t>("solid")), Read<uint8_t>("covered"));
	double Dt, Beat, Share, X, Y, Z;
	int Wanted, Theme, Many;
	while (std::scanf("%lf %lf %lf %lf %lf %lf %d %d %d", &Dt, &Beat, &Share, &X, &Y, &Z, &Wanted, &Theme, &Many) == 9)
	{
		std::vector<Stage::CrowdPoint> People(static_cast<size_t>(Many));
		for (Stage::CrowdPoint& P : People)
			if (std::scanf("%lf %lf", &P.X, &P.Z) != 2) return 1;
		Herd.Wear(Theme);
		Herd.Lay(Theme ? Stands : std::vector<std::array<double, 3>>{});
		Herd.Settle(Theme ? &Beach : nullptr);
		Herd.Update(Dt, Beat, Share, People, X, Y, Z);
		if (Wanted) std::fwrite(Herd.Cells().data(), sizeof(float), Herd.Cells().size(), stdout);
	}
	return 0;
}
