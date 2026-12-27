// Where the laser points: its patterns, and what stops each beam. The same sums as in laser-beams.ts of the page.
// Knows nothing about Unreal, so Tests/beams.cpp runs it and laser.test.ts compares it with the page. Metres as on the page: x to the audience's right, y up, z towards the audience.
#pragma once

#include <algorithm>
#include <cmath>
#include <vector>

namespace Stage
{
/** In the order of LASER_PATTERNS in packages/lights/src/patterns.ts. */
enum class LaserPattern { Fan, Wave, Cone, Scissors, Cross, LiquidSky, Tunnel };

struct LaserSettings
{
	bool bOn = true;
	LaserPattern Pattern = LaserPattern::Fan;
	bool bRainbow = false;
	float Colour[3] = {0, 1, 0}; // unless it is a rainbow. As light, not as in a web colour
	double Beams = 14, Spread = 70, Tilt = -4, Speed = .5, Bright = .8; // spread and tilt in degrees
	double Rotation = 0; // degrees a second, clockwise as the audience sees it
};

/** A box that stops beams: Back leads from a place on the stage into the box, column by column. */
struct LaserBlock
{
	double Back[12];
	double Edges[6]; // x from and to, then y and z
};

/** What a beam can hit. The roof is a square grid of heights between two corners, 99 where there is none. */
struct LaserRoom
{
	double From[3] = {};
	std::vector<LaserBlock> Blocks;
	int Grid = 0;
	double Left = 0, Back = 0, Right = 0, Front = 0;
	std::vector<float> Heights;
};

struct LaserBeam
{
	double End[3];
	bool bStops; // something is there that it lands on
	float Colour[3];
};

static constexpr int MostBeams = 72;    // and the corners of a sheet of light
static constexpr double BeamFar = 70;   // metres. A beam that hits nothing ends here
static constexpr double Turn = 6.2832;  // once round, as the page writes it

/** These patterns are sheets of light, the others single beams. */
inline bool IsSheet(LaserPattern P) { return P == LaserPattern::LiquidSky || P == LaserPattern::Tunnel; }

/** Hue: 0 and 1 are red. */
inline void Rainbow(double Hue, float (&Out)[3])
{
	for (int C = 0; C < 3; C++)
	{
		const double At = std::fmod(Hue + (4 - C) / 3., 1.); // red a third ahead, blue a third behind
		Out[C] = float(At < 1 / 6. ? At * 6 : At < .5 ? 1 : At < 2 / 3. ? (2 / 3. - At) * 6 : 0);
	}
}

/** How far away a beam meets a block, or BeamFar. */
inline double HitBlock(const LaserBlock& B, const double (&From)[3], const double (&Way)[3])
{
	double Near = -1e30, Far = 1e30;
	for (int I = 0; I < 3; I++)
	{
		const double Begins = B.Back[I] * From[0] + B.Back[3 + I] * From[1] + B.Back[6 + I] * From[2] + B.Back[9 + I];
		const double Goes = B.Back[I] * Way[0] + B.Back[3 + I] * Way[1] + B.Back[6 + I] * Way[2], Low = B.Edges[I * 2], High = B.Edges[I * 2 + 1];
		if (std::abs(Goes) < 1e-9)
		{
			if (Begins < Low || Begins > High) return BeamFar;
			continue;
		}
		const double One = (Low - Begins) / Goes, Other = (High - Begins) / Goes;
		Near = std::max(Near, std::min(One, Other));
		Far = std::min(Far, std::max(One, Other));
	}
	return Near > .02 && Near <= Far ? Near : BeamFar;
}

inline double RoofAt(const LaserRoom& Room, double X, double Z)
{
	if (!Room.Grid) return 99;
	const double Column = std::floor((X - Room.Left) / (Room.Right - Room.Left) * (Room.Grid - 1) + .5), Row = std::floor((Z - Room.Back) / (Room.Front - Room.Back) * (Room.Grid - 1) + .5);
	return Column < 0 || Row < 0 || Column >= Room.Grid || Row >= Room.Grid ? 99 : double(Room.Heights[size_t(Row) * size_t(Room.Grid) + size_t(Column)]);
}

/** How far a beam travels. */
inline double Land(const LaserRoom& Room, const double (&Way)[3])
{
	double Far = BeamFar;
	if (Way[1] < -.001) Far = std::min(Far, -Room.From[1] / Way[1]);
	for (const LaserBlock& B : Room.Blocks) Far = std::min(Far, HitBlock(B, Room.From, Way));
	const double Under = std::min(Far, 16.);
	for (double S = .4; S < Under; S += .25)
		if (Room.From[1] + Way[1] * S > RoofAt(Room, Room.From[0] + Way[0] * S, Room.From[2] + Way[2] * S)) return S - .1;
	return Far;
}

/** How far a pattern has turned after some seconds, in radians. Without a rotation it goes back to level, the shorter way. */
inline double TurnFurther(double Turned, double Rotation, double Seconds)
{
	constexpr double Round = 2 * 3.14159265358979;
	return Rotation != 0 ? std::fmod(Turned + Rotation * Round / 360 * Seconds, Round) : (Turned - Round * std::floor(Turned / Round + .5)) * std::exp(-4 * Seconds);
}

/** Every beam at this moment, in seconds. Turned: how far the pattern has turned round its middle, in radians. */
inline std::vector<LaserBeam> BeamsNow(const LaserSettings& L, double Time, double Turned, const LaserRoom& Room)
{
	const bool bSheet = IsSheet(L.Pattern);
	const int Count = bSheet ? MostBeams : std::clamp(int(std::floor(L.Beams + .5)), 1, MostBeams), Half = (Count + 1) / 2;
	const double Degree = 3.14159265358979 / 180, Wide = L.Spread * Degree, Up = L.Tilt * Degree, S = Time * L.Speed, Ahead = std::cos(Turned), Across = std::sin(Turned);
	const auto Share = [](int I, int Of) { return Of > 1 ? double(I) / (Of - 1) - .5 : 0; }; // from -.5 to .5
	std::vector<LaserBeam> Out;
	for (int I = 0; I < Count; I++)
	{
		double Side = 0, Lift = 0, High = 1; // High: a pattern that is less high than wide keeps its outline while it turns
		switch (L.Pattern)
		{
		case LaserPattern::Fan:
			Side = Share(I, Count) * Wide * (.75 + .25 * std::sin(S * 1.3)) + std::sin(S * .7) * .18;
			break;
		case LaserPattern::Wave:
			Side = Share(I, Count) * Wide;
			Lift = .13 * std::sin(I * .7 + S * 3);
			break;
		case LaserPattern::Cone:
			High = .6;
			Side = std::cos(double(I) / Count * Turn) * Wide / 2;
			Lift = std::sin(double(I) / Count * Turn) * Wide / 2 * High;
			break;
		case LaserPattern::Scissors:
		{
			const int Way = I % 2 ? 1 : -1;
			Side = Share(I / 2, Half) * Wide * .45 + Way * std::sin(S * 1.6) * Wide * .4;
			Lift = Way * .06 * std::cos(S);
			break;
		}
		case LaserPattern::Cross:
		{
			const double Along = Share(I % Half, Half) * Wide;
			High = .6;
			(I < Half ? Side : Lift) = I < Half ? Along : Along * High;
			break;
		}
		case LaserPattern::LiquidSky:
			Side = Share(I, Count) * Wide * 1.25;
			Lift = .05 * std::sin(S * 1.4) + .012 * std::sin(I * .35 + S * 4);
			break;
		case LaserPattern::Tunnel:
			High = .75;
			Side = std::cos(double(I) / (Count - 1) * Turn) * Wide / 3;
			Lift = std::sin(double(I) / (Count - 1) * Turn) * Wide / 3 * High;
			break;
		}
		const double Right = Side * Ahead + Lift / High * Across, Rise = Up + (Lift / High * Ahead - Side * Across) * High;
		const double Way[3] = {std::sin(Right) * std::cos(Rise), std::sin(Rise), std::cos(Right) * std::cos(Rise)}, Far = Land(Room, Way);
		LaserBeam B{{Room.From[0] + Way[0] * Far, Room.From[1] + Way[1] * Far, Room.From[2] + Way[2] * Far}, Far < BeamFar - 1, {L.Colour[0], L.Colour[1], L.Colour[2]}};
		if (L.bRainbow)
		{
			Rainbow(double(I) / Count + Time * L.Speed * .12, B.Colour);
		}
		Out.push_back(B);
	}
	return Out;
}

/** The light of the haze round the laser, as scene.ts of the page has it. Haze: 0 to 1. */
inline void GlowLight(const LaserSettings& L, double Time, float Night, float Haze, float (&Out)[3])
{
	if (L.bRainbow) Rainbow(std::fmod(Time * .1, 1.), Out);
	else for (int C = 0; C < 3; C++) Out[C] = L.Colour[C];
	for (float& One : Out) One *= 1.1f * float(L.Bright) * .0026f * Haze * Night * Night;
}

/** How bright the beams show in the dust, and the spots where they end. Night: 0 by day, 1 at night. */
inline float DustLight(const LaserSettings& L, float Night) { return float(L.Bright) * (.02f + .42f * Night * Night); }
inline float SpotLight(const LaserSettings& L, float Night) { return float(L.Bright) * (IsSheet(L.Pattern) ? .5f : 3.f) * (.15f + Night); }
}
