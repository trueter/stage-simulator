// How much light every zone of the stage gives, as the page counts it, which is what the mirror balls show and throw back, and how candles flicker.
// Knows nothing about Unreal, so Tests/zones.cpp and Tests/candle.cpp can compare it with the page.
#pragma once

#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <vector>

namespace Stage
{
/** Pixels that lie next to each other in a frame, are in the same zone and have the same share of its light. */
struct ZoneRun
{
	int From, Pixels, Zone;
	float Share;
};

/** Red, green and blue. */
struct Light3
{
	float Rgb[3];
};
static constexpr int Zones = 8;

inline std::array<Light3, Zones> LightOfZones(const std::vector<ZoneRun>& Runs, const std::vector<uint8_t>& Frame)
{
	std::array<Light3, Zones> Out{};
	for (const ZoneRun& R : Runs)
	{
		if (R.From < 0 || R.Zone < 0 || R.Zone >= Zones || size_t(R.From) + size_t(R.Pixels) * 3 > Frame.size()) continue;
		const uint8_t* At = Frame.data() + R.From;
		uint32_t Sum[3] = {};
		for (int I = 0; I < R.Pixels; I++)
			for (int C = 0; C < 3; C++, At++) Sum[C] += uint32_t(*At) * *At;
		for (int C = 0; C < 3; C++) Out[size_t(R.Zone)].Rgb[C] += float(Sum[C]) / 65025 * R.Share; // 255 * 255
	}
	return Out;
}

/** The light of a candle now, in the page's light: candleColour in candles.ts. Night: 0 by day, 1 at night. */
inline Light3 CandleNow(float Night, double Seconds)
{
	const float K = (.05f + .95f * Night) * float(.9 + .06 * std::sin(Seconds * 7.3) + .05 * std::sin(Seconds * 12.7 + 1));
	return {{K, .5f * K, .17f * K}};
}
}
