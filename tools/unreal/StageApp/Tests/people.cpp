// Bends bodies with Shaders/Crowd.ush and with the page's own shader code, for crowd.test.ts. Needs clang, for its vectors.
// people <folder> reads "table", 15 cells of four 32-bit numbers for each person, and "corners": place, direction, and bone, stuff, wear and how far along the pattern. "page.inc" is the page's code in the words of C++.
// It writes the largest differences: in place (metres), direction, paint and light, and how many corners there were.
#include "shader.h"

struct int3 { int X, Y, Z; int3(int InX, int InY, int InZ) : X(InX), Y(InY), Z(InZ) {} };
static constexpr int Wide = 15;
struct Texture2D
{
	std::vector<float> V;
	float4 Load(int3 At) const { const float* F = V.data() + (At.Y * Wide + At.X) * 4; float4 Out; Out.x = F[0]; Out.y = F[1]; Out.z = F[2]; Out.w = F[3]; return Out; }
};
static Texture2D Table;

// ---- The page ----
namespace Page
{
static float me, uShow;
static float4 part;
static float4 folk(int K) { return Table.Load(int3(K, int(me + .5f), 0)); }
static float3 vCol, vLamp;
static float4 aE0, aE1;
static float2 aSky;
static float2 vec2(float X, float Y) { return MakeFloat2(X, Y); }
static float3 vec3(float X, float Y, float Z) { return MakeFloat3(X, Y, Z); }
static float3 vec3(float V) { return MakeFloat3(V, V, V); }
static float4 vec4(float X, float Y, float Z, float W) { return MakeFloat4(MakeFloat3(X, Y, Z), W); }
template <class V> static V mix(V A, V B, float K) { return A + (B - A) * K; }
static float mix(float A, float B, float K) { return A + (B - A) * K; }
static float smoothstep(float A, float B, float V) { const float K = saturate((V - A) / (B - A)); return K * K * (3 - 2 * K); }
#define abs(V) std::fabs(V)
#include "page.inc"
}

// ---- The app ----
#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define float4(...) MakeFloat4(__VA_ARGS__)
#include "../Shaders/Crowd.ush"
#undef float2
#undef float3
#undef float4

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	Folder = Words[1];
	Table.V = Read<float>("table");
	const std::vector<float> Corners = Read<float>("corners");
	const int People = int(Table.V.size()) / Wide / 4;
	double Most[4] = {};
	const auto Off = [&](int I, float3 A, float3 B) { Most[I] = std::max(Most[I], double(length(A - B))); };
	for (int P = 0; P < People; P++)
		for (size_t I = 0; I + 9 < Corners.size(); I += 10)
		{
			const float* C = Corners.data() + I;
			const float3 At = MakeFloat3(C[0], C[1], C[2]), Faces = MakeFloat3(C[3], C[4], C[5]), Part = MakeFloat3(C[6], C[7], C[8]);
			float3 PageAt, PageFaces;
			Page::me = float(P);
			Page::uShow = float(P) * 1.37f;
			Page::part.xyz = Part;
			Page::part.w = C[9];
			Page::person(At, Faces, PageAt, PageFaces);
			const FCrowdCorner Ours = CrowdBody(Table, float(P), At, Faces, Part);
			Off(0, Ours.At, PageAt);
			Off(1, Ours.Faces, PageFaces);
			Off(2, CrowdPaint(Table, float(P), C[7]), Page::vCol);
			Off(3, CrowdLamp(Table, float(P), C[7], C[9], Page::uShow), Page::vLamp);
		}
	std::printf("%.3g %.3g %.3g %.3g %zu\n", Most[0], Most[1], Most[2], Most[3], Corners.size() / 10);
	return 0;
}
