// How the stage opens, without Unreal: when which light is due and where the camera is.
// The same sums as in packages/core/src/opening.ts of the page. Tests/opening.cpp runs them and opening.test.ts compares.
#pragma once

#include <algorithm>
#include <cmath>

namespace Stage
{
	/** Metres as on the page: x to the audience's right, y up, z towards the audience. */
	struct OpeningEye
	{
		double At[3] = {}, Look[3] = {}, Fov = 50;
	};

	struct Opening
	{
		static constexpr double Closer = .1; // later, the camera comes closer by this share of its way to what it looks at

		double Long = 1;                // seconds until all lights are on, in the time of the lights
		double Laser[2] = {0, 1};       // when it comes, and when all of it is there
		double Seconds = 1, Dark = 0;   // the first time: how long the camera takes, and when the lights begin
		OpeningEye From, By;            // where it starts, and what pulls its way aside. By has no lens
		double Quick = 1;               // later: how long all of it takes

		/** How far something is between two seconds, from 0 to 1. It begins and ends softly. */
		static double Risen(double Begins, double Ends, double T)
		{
			const double K = std::clamp((T - Begins) / (Ends - Begins), 0., 1.);
			return K * K * (3 - 2 * K);
		}

		/** Seconds that the whole opening takes. */
		double For(bool bFirst) const { return bFirst ? std::max(Seconds, Dark + Long) : Quick; }
		/** The second of the lights at second T of the opening. */
		double LightsAt(bool bFirst, double T) const { return bFirst ? std::max(0., T - Dark) : T / Quick * Long; }
		/** How much of the laser is there, from 0 to 1. */
		double LaserAt(bool bFirst, double T) const { return Risen(Laser[0], Laser[1], LightsAt(bFirst, T)); }
		/** Where the camera is on its way to To. */
		OpeningEye EyeAt(bool bFirst, double T, const OpeningEye& To) const
		{
			OpeningEye Out = To;
			if (!bFirst)
			{
				const double Left = 1 - std::clamp(T / Quick, 0., 1.), Far = 1 + Closer * Left * Left * Left;
				for (int I = 0; I < 3; I++) Out.At[I] = To.Look[I] + (To.At[I] - To.Look[I]) * Far;
				return Out;
			}
			const double K = Risen(0, Seconds, T), V = 1 - K;
			const auto Bend = [K, V](double A, double B, double C) { return V * V * A + 2 * K * V * B + K * K * C; };
			for (int I = 0; I < 3; I++)
			{
				Out.At[I] = Bend(From.At[I], By.At[I], To.At[I]);
				Out.Look[I] = Bend(From.Look[I], By.Look[I], To.Look[I]);
			}
			Out.Fov = From.Fov + (To.Fov - From.Fov) * K;
			return Out;
		}
	};
}
