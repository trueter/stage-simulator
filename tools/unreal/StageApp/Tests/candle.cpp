// Prints how much of a candle's light reaches some surfaces, and what a candle gives at some moments, for sparkle.test.ts. Needs clang, for its vectors.
// candle <folder> reads "surfaces": six 32-bit numbers each, the way to the candle and the direction that the surface faces; and "moments": how much night it is, and seconds.
#include "../Source/StageApp/Sparkle.h"
#include "shader.h"

static float sqrt(float V) { return std::sqrt(V); }
#include "../Shaders/Candle.ush"

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	Folder = Words[1];
	const std::vector<float> Surfaces = Read<float>("surfaces"), Moments = Read<float>("moments");
	for (size_t I = 0; I + 5 < Surfaces.size(); I += 6) std::printf("%.7g\n", double(CandleLight(MakeFloat3(Surfaces[I], Surfaces[I + 1], Surfaces[I + 2]), MakeFloat3(Surfaces[I + 3], Surfaces[I + 4], Surfaces[I + 5]))));
	for (size_t I = 0; I + 1 < Moments.size(); I += 2)
	{
		const Stage::Light3 C = Stage::CandleNow(Moments[I], double(Moments[I + 1]));
		std::printf("%.7g %.7g %.7g\n", double(C.Rgb[0]), double(C.Rgb[1]), double(C.Rgb[2]));
	}
	return 0;
}
