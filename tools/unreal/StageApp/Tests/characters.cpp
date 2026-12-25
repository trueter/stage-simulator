// Bends characters with Shaders/Crowd.ush, for characters.test.ts.
// characters <folder> <row> reads "table", 14 cells of four 32-bit numbers for each guest, and "corners": place, direction, and bone, stuff, wear and how far along the pattern.
// It writes 32-bit numbers for each corner of the guest in this row: place (metres), direction, paint and light.
#include "shader.h"

struct int3 { int X, Y, Z; int3(int InX, int InY, int InZ) : X(InX), Y(InY), Z(InZ) {} };
struct Texture2D
{
	std::vector<float> V;
	float4 Load(int3 At) const { const float* F = V.data() + (At.Y * 14 + At.X) * 4; return MakeFloat4(MakeFloat3(F[0], F[1], F[2]), F[3]); }
};
#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define float4(...) MakeFloat4(__VA_ARGS__)
#include "../Shaders/Crowd.ush"
#undef float2
#undef float3
#undef float4

int main(int Count, char** Words)
{
	if (Count != 3) return 1;
	Folder = Words[1];
	const float Row = float(std::atoi(Words[2]));
	Texture2D Table;
	Table.V = Read<float>("table");
	const std::vector<float> Corners = Read<float>("corners");
	for (size_t I = 0; I + 9 < Corners.size(); I += 10)
	{
		const float* C = Corners.data() + I;
		const float3 At = MakeFloat3(C[0], C[1], C[2]);
		const FCrowdCorner Bent = CrowdBody(Table, Row, At, MakeFloat3(C[3], C[4], C[5]), MakeFloat3(C[6], C[7], C[8]));
		const float3 Paint = CrowdPaint(Table, Row, C[7]), Light = CrowdLamp(Table, Row, C[7], C[9], 0) + CrowdGlow(Table, Row, At, MakeFloat2(C[6], C[7]));
		for (const float3 V : {Bent.At, Bent.Faces, Paint, Light})
		{
			const float Out[] = {V.x, V.y, V.z};
			std::fwrite(Out, sizeof(float), 3, stdout);
		}
	}
	return 0;
}
