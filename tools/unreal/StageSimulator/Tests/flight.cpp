// Presses the buttons of the demo flight without Unreal, for flight.test.ts.
// flight <folder>   "way" has 64-bit numbers: how many points, their seconds, the pace, the seven curves with their slopes, how many parts, and when each begins
// It reads one line for each press, such as "step 0.1", and answers with a line: second, on, paused, following, then the camera where the flight is, hour, part and laser, and then the camera on its way into the flight.
#include "../Source/StageSimulator/Flight.h"

#include <cstdio>
#include <fstream>
#include <iostream>
#include <string>

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	std::ifstream File(std::string(Words[1]) + "/way", std::ios::binary);
	const auto Number = [&]
	{
		double Out = 0;
		File.read(reinterpret_cast<char*>(&Out), sizeof(Out));
		return Out;
	};
	const auto Numbers = [&](size_t Many)
	{
		std::vector<double> Out(Many);
		for (double& One : Out) One = Number();
		return Out;
	};
	Stage::FlightWay Way;
	const size_t Points = size_t(Number());
	Way.Seconds = Numbers(Points);
	Way.Pace = Number();
	for (Stage::FlightCurve* C : {&Way.Hour, &Way.X, &Way.Y, &Way.Z, &Way.Pan, &Way.Tilt, &Way.Lens})
	{
		C->At = Numbers(Points);
		C->Slope = Numbers(Points);
	}
	Way.Parts = Numbers(size_t(Number()));
	if (!File || !Way.IsThere()) return 2;

	Stage::FlightClock Clock;
	Stage::FlightJoin Join;
	std::string Press;
	while (std::cin >> Press)
	{
		double V = 0;
		double Passed = 0;
		if (Press == "start") Clock.Start(Way);
		else if (Press == "stop") Clock.Stop();
		else if (Press == "next") Clock.Next(Way);
		else if (Press == "previous") Clock.Previous(Way);
		else if (std::cin >> V; Press == "pause") Clock.Pause(V > 0);
		else if (Press == "follow") Clock.Follow(V > 0);
		else if (Press == "seek") Clock.Seek(Way, V);
		else if (Press == "step") Clock.Step(Way, Passed = V);
		else if (Press == "join") // V: how long
		{
			Stage::FlightPose P;
			std::cin >> P.X >> P.Y >> P.Z >> P.Pan >> P.Tilt >> P.Lens;
			Join.Begin(P, V, Clock.IsPaused());
		}
		else return 3;
		const Stage::FlightMoment M = Way.At(Clock.Now());
		const Stage::FlightPose J = Join.Step(M.Pose, Passed, Clock.IsPaused());
		std::printf("%.12g %d %d %d", Clock.Now(), Clock.IsOn(), Clock.IsPaused(), Clock.IsFollowing());
		for (const double N : {M.Pose.X, M.Pose.Y, M.Pose.Z, M.Pose.Pan, M.Pose.Tilt, M.Pose.Lens, M.Hour, double(M.Part), M.Laser, J.X, J.Y, J.Z, J.Pan, J.Tilt, J.Lens}) std::printf(" %.12g", N);
		std::printf("\n");
	}
	return 0;
}
