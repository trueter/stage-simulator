// What sky.ts has worked out for every minute of the day, and how the page's light becomes light in Unreal.
// Knows nothing about Unreal, so Tests/sky.cpp can use it without.
#pragma once

#include <cmath>
#include <cstddef>
#include <vector>

namespace Stage
{
/** Directions are as on the page: X to the audience's right, Y up, Z towards the audience. */
struct Three
{
	float X, Y, Z;
};

/** One minute. sky.ts writes the same names in the same order (HOUR), and app.test.ts checks that. */
struct Hour
{
	Three SunDir, MoonDir;
	Three KeyDir, KeyColour;          // sun or moon, whichever lights the place
	float KeyStrength;
	Three Above, Below;               // light from the whole sky, and from the plain
	float Ambient;
	Three Fog;                        // the air far away
	Three Zenith, Near, Far, Sun;     // colours of the sky, see Shaders/Sky.ush
	float SunStrength, Exposure, Night, Clear, Milky, Stars;
	Three TurnX, TurnY, TurnZ;
};
static constexpr size_t HourSize = sizeof(Hour) / sizeof(float);
static_assert(sizeof(Hour) == HourSize * sizeof(float));

/** Any time from 0 to 24, or beyond: 25 is 1 o'clock. */
inline Hour HourAt(const std::vector<Hour>& Day, double Clock)
{
	const double Turned = Clock / 24 - std::floor(Clock / 24), At = Turned * double(Day.size());
	const size_t I = size_t(At) % Day.size();
	const float K = float(At - std::floor(At));
	const float *A = &Day[I].SunDir.X, *B = &Day[(I + 1) % Day.size()].SunDir.X;
	Hour Out;
	float* To = &Out.SunDir.X;
	for (size_t N = 0; N < HourSize; N++) To[N] = A[N] + (B[N] - A[N]) * K;
	return Out;
}

/** The page dims its LEDs by day to 1 / 2.7. Here they always give the same light. Instead, everything else and the exposure change by as much, so the picture is the same. */
struct Balance
{
	float Candela; // for one unit of the page's light from sun, moon and sky
	float Steps;   // exposure, each step twice as bright
};
inline Balance BalanceAt(const Hour& Now, float CandelaPerUnit)
{
	const float Candela = CandelaPerUnit * 2.7f / (1 + 1.7f * Now.Night);
	return {Candela, std::log2(1.2f * Now.Exposure / Candela)}; // Unreal divides by 1.2
}
}
