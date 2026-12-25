// Dry grass: one tuft from plain.ts, set out over the plain as one mesh.
// Knows nothing about Unreal, so Tests/grass.cpp can use it without.
#pragma once

#include <cmath>
#include <cstddef>
#include <vector>

namespace Stage
{
/** Three of them in a row are a blade. Centimetres with Z up, as in Unreal, and in its order: seen from the front they go round clockwise. */
struct GrassCorner
{
	float X, Y, Z;
	float FaceX, FaceY, FaceZ; // the direction that it faces, 1 long
	float Shade;
};

/** At and Facing: x, y and z of every corner of the tuft, in metres with y up. Shade: one number for each. Tufts: for each its x and z, how far it is turned, its width and its height. */
inline std::vector<GrassCorner> GrassOf(const std::vector<float>& At, const std::vector<float>& Facing, const std::vector<float>& Shade, const std::vector<float>& Tufts)
{
	static constexpr size_t Order[] = {0, 2, 1};
	std::vector<GrassCorner> Out;
	Out.reserve(Shade.size() * (Tufts.size() / 5));
	for (size_t T = 0; T + 5 <= Tufts.size(); T += 5)
	{
		const float C = std::cos(Tufts[T + 2]), S = std::sin(Tufts[T + 2]), Wide = Tufts[T + 3], High = Tufts[T + 4];
		for (size_t N = 0; N < Shade.size(); N++)
		{
			const size_t I = N / 3 * 3 + Order[N % 3], J = I * 3;
			const float X = At[J] * Wide, Z = At[J + 2] * Wide, FaceX = Facing[J] / Wide, FaceY = Facing[J + 1] / High, FaceZ = Facing[J + 2] / Wide;
			const float Long = std::sqrt(FaceX * FaceX + FaceY * FaceY + FaceZ * FaceZ);
			Out.push_back({(Tufts[T] + C * X + S * Z) * 100, (Tufts[T + 1] - S * X + C * Z) * 100, At[J + 1] * High * 100,
				(C * FaceX + S * FaceZ) / Long, (C * FaceZ - S * FaceX) / Long, FaceY / Long, Shade[I]});
		}
	}
	return Out;
}
}
