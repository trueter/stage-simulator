// The demo flight without Unreal: where the camera and the clock are at any second, and what its buttons do.
// The same sums as in packages/core/src/flight.ts and packages/viewer/src/playback.ts of the page. Tests/flight.cpp runs them and flight.test.ts compares.
#pragma once

#include <algorithm>
#include <cmath>
#include <vector>

namespace Stage
{
	/** A value at each point of the way, and how fast it changes there. */
	struct FlightCurve
	{
		std::vector<double> At, Slope;
	};

	/** Metres as on the page: x to the audience's right, y up, z towards the audience. Pan and tilt in radians: pan 0 looks towards the audience, a quarter turn along x. */
	struct FlightPose
	{
		double X = 0, Y = 0, Z = 0, Pan = 0, Tilt = 0, Lens = 50;
	};

	struct FlightMoment
	{
		FlightPose Pose;
		double Hour = 0; // past 24 on the second day
		int Part = 0;
		double Laser = 0; // from 0 to 1: it comes and goes softly between two parts
	};

	/** A smooth way from 0 to 1. */
	inline double Ease(double K)
	{
		K = std::clamp(K, 0., 1.);
		return K * K * (3 - 2 * K);
	}

	/** The poses between two others, turning the short way round. */
	inline FlightPose Between(const FlightPose& A, const FlightPose& B, double K)
	{
		const auto Mix = [K](double From, double To) { return From + (To - From) * K; };
		return {Mix(A.X, B.X), Mix(A.Y, B.Y), Mix(A.Z, B.Z), A.Pan + std::remainder(B.Pan - A.Pan, 2 * 3.14159265358979323846) * K, Mix(A.Tilt, B.Tilt), Mix(A.Lens, B.Lens)};
	}

	struct FlightWay
	{
		static constexpr double Soft = 1.5; // seconds in which the laser comes, and goes
		static constexpr double Hair = 1e-6; // the start of a part belongs to it, also after rounding

		std::vector<double> Seconds; // of the points, in the time of the table
		double Pace = 1;             // the flight goes through the table so many times as fast
		FlightCurve Hour, X, Y, Z, Pan, Tilt, Lens;
		std::vector<double> Parts;   // when each begins, in seconds as it plays

		bool IsThere() const { return Seconds.size() > 1 && !Parts.empty(); }
		double Long() const { return Seconds.back() / Pace; }
		int PartAt(double T) const
		{
			int Part = int(Parts.size()) - 1;
			while (Part > 0 && T < Parts[size_t(Part)] - Hair) Part--;
			return Part;
		}
		double Ends(int Part) const { return size_t(Part) + 1 < Parts.size() ? Parts[size_t(Part) + 1] : Long(); }

		FlightMoment At(double T) const
		{
			T = std::clamp(T, 0., Long());
			const double Its = T * Pace;
			size_t I = 0;
			while (I + 2 < Seconds.size() && Its >= Seconds[I + 1]) I++;
			const double Step = Seconds[I + 1] - Seconds[I], U = (Its - Seconds[I]) / Step, V = 1 - U;
			const auto On = [&](const FlightCurve& C)
			{
				return V * V * ((1 + 2 * U) * C.At[I] + U * Step * C.Slope[I]) + U * U * ((3 - 2 * U) * C.At[I + 1] - V * Step * C.Slope[I + 1]);
			};
			FlightMoment Out;
			Out.Pose = {On(X), On(Y), On(Z), On(Pan), On(Tilt), On(Lens)};
			Out.Hour = On(Hour);
			Out.Part = PartAt(T);
			Out.Laser = std::clamp(std::min(T - Parts[size_t(Out.Part)], Ends(Out.Part) - T) / Soft, 0., 1.);
			return Out;
		}
	};

	/** Where the flight is, whether it runs, and whether the camera flies along. */
	class FlightClock
	{
	public:
		/** Going back within so many seconds after a part began goes to the part before. Later it starts the same part again. */
		static constexpr double Again = 2;

		bool IsOn() const { return bOn; }
		bool IsPaused() const { return bPaused; }
		/** Whoever looks around for themselves keeps their view when they jump to another part. */
		bool IsFollowing() const { return bFollowing; }
		double Now() const { return T; }

		/** Goes on from where it was stopped, or from the beginning after the end. */
		void Start(const FlightWay& Way)
		{
			if (bOn) return;
			if (T >= Way.Long() - .1) T = 0;
			bOn = bFollowing = true;
			bPaused = false;
		}
		void Stop() { bOn = bPaused = bFollowing = false; }
		void Pause(bool bIt) { bPaused = bOn && bIt; }
		void Follow(bool bIt) { bFollowing = bOn && bIt; }
		void Seek(const FlightWay& Way, double To) { T = std::clamp(To, 0., Way.Long()); }
		/** There is none after the last one. */
		void Next(const FlightWay& Way)
		{
			const int Part = Way.PartAt(T);
			if (size_t(Part) + 1 < Way.Parts.size()) T = Way.Parts[size_t(Part) + 1];
		}
		void Previous(const FlightWay& Way)
		{
			const int Part = Way.PartAt(T);
			T = Way.Parts[size_t(T - Way.Parts[size_t(Part)] < Again ? std::max(0, Part - 1) : Part)];
		}
		/** Lets time pass. True when the flight has come to its end. */
		bool Step(const FlightWay& Way, double Seconds)
		{
			if (!bOn || bPaused) return false;
			T = std::min(Way.Long(), T + Seconds);
			return T >= Way.Long();
		}

	private:
		double T = 0;
		bool bOn = false, bPaused = false, bFollowing = false;
	};

	/** The camera's way from wherever it was into the flight, so that it never jumps. */
	class FlightJoin
	{
	public:
		/** bWaiting: the flight stands still just now. Then this goes on nevertheless. */
		void Begin(const FlightPose& Here, double InLong, bool bWaiting)
		{
			From = Here;
			Long = InLong;
			Passed = 0;
			bWaits = bWaiting;
		}
		void End() { Long = 0; }
		/** Where the camera is after some more seconds, if the flight is at Goal. */
		FlightPose Step(const FlightPose& Goal, double Seconds, bool bPaused)
		{
			if (Long <= 0) return Goal;
			if (!bPaused || bWaits) Passed += Seconds;
			if (Passed >= Long) End();
			return Long > 0 ? Between(From, Goal, Ease(Passed / Long)) : Goal;
		}

	private:
		FlightPose From;
		double Long = 0, Passed = 0;
		bool bWaits = false;
	};
}
