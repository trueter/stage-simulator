// How much light every zone of the stage gives, as the page counts it: that is what the mirror balls show and throw back.
// Knows nothing about Unreal, so Tests/zones.cpp can compare it with the page.
#pragma once

#include <array>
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

struct ZoneLight
{
	float Rgb[3];
};
static constexpr int Zones = 8;

inline std::array<ZoneLight, Zones> LightOfZones(const std::vector<ZoneRun>& Runs, const std::vector<uint8_t>& Frame)
{
	std::array<ZoneLight, Zones> Out{};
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
}
