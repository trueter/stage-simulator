// Bends sandworms with Shaders/Worm.ush and with the page's own shader code, for worms.test.ts. Needs clang, for its vectors.
// worm <folder> reads "table", 34 cells of four 32-bit numbers for each worm at each moment, "corners" of a worm and "seeds" of clouds, four numbers each. "page.inc" is the page's code in the words of C++.
// It writes the largest differences: of a worm in place (metres), direction, what the paint is made from, and paint, then of the clouds in place, density and width, then of the light, and how many corners there were.
#include "shader.h"

struct int3 { int X, Y, Z; int3(int InX, int InY, int InZ) : X(InX), Y(InY), Z(InZ) {} };
static constexpr int Across = 34;
struct Texture2D
{
	std::vector<float> V;
	float4 Load(int3 At) const { const float* F = V.data() + (At.Y * Across + At.X) * 4; float4 Out; Out.x = F[0]; Out.y = F[1]; Out.z = F[2]; Out.w = F[3]; return Out; }
};
static Texture2D Table;

// ---- The page ----
namespace Page
{
static float3 sp[28], side, keyC, keyD, skyC, gndC, ledC;
static float len, R, open, tail, t, age, G;
static float3 vec3(float X, float Y, float Z) { return MakeFloat3(X, Y, Z); }
static float4 vec4(float X, float Y, float Z, float W) { return MakeFloat4(MakeFloat3(X, Y, Z), W); }
template <class V> static V mix(V A, V B, float K) { return A + (B - A) * K; }
static float mix(float A, float B, float K) { return A + (B - A) * K; }
static float smoothstep(float A, float B, float V) { const float K = saturate((V - A) / (B - A)); return K * K * (3 - 2 * K); }
static float step(float Edge, float V) { return V < Edge ? 0 : 1; }
static float fract(float V) { return V - std::floor(V); }
#include "page.inc"
}

// ---- The app ----
#define float2(...) MakeFloat2(__VA_ARGS__)
#define float3(...) MakeFloat3(__VA_ARGS__)
#define float4(...) MakeFloat4(__VA_ARGS__)
static float4 MakeFloat4(float X, float Y, float Z, float W) { return MakeFloat4(MakeFloat3(X, Y, Z), W); }
#include "../Shaders/Worm.ush"
#undef float2
#undef float3
#undef float4

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	Folder = Words[1];
	Table.V = Read<float>("table");
	const std::vector<float> Corners = Read<float>("corners"), Seeds = Read<float>("seeds");
	const int Rows = int(Table.V.size()) / Across / 4;
	double Most[8] = {};
	size_t Seen = 0;
	const auto Off = [&](int I, float3 A, float3 B) { Most[I] = std::max(Most[I], double(length(A - B))); };
	const auto Four = [](const float* F) { return MakeFloat4(F[0], F[1], F[2], F[3]); };
	Page::keyC = MakeFloat3(1.1f, .9f, .7f);
	Page::keyD = normalize(MakeFloat3(.3f, .5f, -.6f));
	Page::skyC = MakeFloat3(.2f, .3f, .5f);
	Page::gndC = MakeFloat3(.2f, .15f, .1f);
	Page::ledC = MakeFloat3(2, .5f, 1);
	const float3 Moon = MakeFloat3(.36f, .46f, .7f);
	for (int Row = 0; Row < Rows; Row++)
	{
		const auto Cell = [&](int I) { return Table.Load(int3(I, Row, 0)); };
		for (int I = 0; I < 28; I++) Page::sp[I] = Cell(I).xyz;
		Page::side = Cell(28).xyz;
		Page::len = Cell(28).w;
		Page::R = Cell(29).x;
		Page::open = Cell(29).y;
		Page::tail = Cell(29).z;
		Page::t = Cell(32).x;
		Page::age = Cell(32).y;
		Page::G = Cell(32).z;
		for (size_t I = 0; I + 3 < Corners.size() && Cell(29).w > 0; I += 4)
		{
			const float4 Q = Four(Corners.data() + I);
			float3 At, Faces;
			float4 About;
			Page::worm(Q, At, Faces, About);
			const FWormCorner Ours = WormBody(Table, float(Row), Q);
			Off(0, Ours.At, At);
			Off(1, Ours.Faces, Faces);
			Off(2, Ours.About.xyz, About.xyz);
			Most[2] = std::max(Most[2], double(std::fabs(Ours.About.w - About.w)));
			const float Noise = frac(At.x), Finer = frac(At.y);
			float3 Rough = Faces;
			Off(3, WormHide(About, Noise, Finer, Faces.y), Page::hide(About, Noise, Finer, Rough));
			Off(3, WormFacing(About, Finer, Faces, Faces), Rough);
			const float3 Day = Page::keyC * max(dot(Faces, Page::keyD), 0) + lerp(Page::gndC, Page::skyC, Faces.y * .5f + .5f);
			const float3 Dark = Page::skyC;
			Page::skyC += Moon;
			Off(7, Day + WormGlow(At, Faces, Moon, Page::ledC), Page::light(Faces, At));
			Page::skyC = Dark;
			Seen++;
		}
		for (size_t I = 0; I + 3 < Seeds.size(); I += 4)
		{
			const float4 Seed = Four(Seeds.data() + I);
			const auto Same = [&](const FWormSand& Ours, float3 At, float Dense, float Wide)
			{
				if (Dense < .004f && Ours.Dense < .004f) return; // nobody sees it
				Off(4, Ours.At, At);
				Most[5] = std::max(Most[5], double(std::fabs(Ours.Dense - Dense)));
				Most[6] = std::max(Most[6], double(std::fabs(Ours.Wide - Wide)));
			};
			float3 At;
			float Dense, Wide;
			Page::Puff::at[0] = Cell(30);
			Page::Puff::at[1] = Cell(31);
			Page::Puff::puff(Seed, At, Dense, Wide);
			Same(WormPuff(Table, float(Row), Seed), At, Dense, Wide);
			if (Cell(32).w <= 0) continue;
			Page::Blast::at = Cell(33);
			Page::Blast::blast(Seed, At, Dense, Wide);
			Same(WormBlast(Table, float(Row), Seed), At, Dense, Wide);
		}
	}
	for (double V : Most) std::printf("%.3g ", V);
	std::printf("%zu\n", Seen);
	return 0;
}
