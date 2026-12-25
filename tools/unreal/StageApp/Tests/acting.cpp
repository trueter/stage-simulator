// Lets the recorded moves of the people play without Unreal, for acting.test.ts.
// acting <folder> reads "solid" and "plan", see crowd-plan.h, and "moves", numbers of 64 bits: kind, seconds, beats and speed of each.
// It runs the crowd for some minutes, 60 frames a second, and writes a line of numbers: see the end.
#include "crowd-plan.h"
#include "../Source/StageApp/Acting.h"

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	const std::string Folder = Words[1];
	Stage::Crowd Folk(ReadCrowdPlan(Folder));
	const std::vector<double> Numbers = ReadAll<double>(Folder + "/moves");
	std::vector<Stage::ActMove> Moves;
	for (size_t I = 0; I + 3 < Numbers.size(); I += 4) Moves.push_back({Stage::ActKind(int(Numbers[I])), Numbers[I + 1], Numbers[I + 2], Numbers[I + 3]});
	Stage::Acting Acts(Moves);
	if (!Acts.IsThere()) return 2;

	constexpr double Dt = 1. / 60, BeatsPerSecond = 2.03;
	struct { Stage::Act Does; double X = 0, Z = 0, Since = 0; int Guest = 0; } Before[Stage::CrowdPeople];
	double OffBeat = 0, Slides = 0, Walked = 0, Shortest = 1e9, Sum[4] = {}, Leap = 0;
	int Wrong = 0, News = 0;
	std::vector<char> Seen(Moves.size());
	for (int Frame = 0; Frame < 60 * 240; Frame++)
	{
		const double Beat = Frame * Dt * BeatsPerSecond;
		Folk.Update(Dt, Beat, 23, 1, 0, 1.7, 60);
		for (int I = 0; I < Stage::CrowdPeople; I++)
		{
			if (!Folk.IsOn(I)) continue;
			const Stage::CrowdPose Now = Folk.Pose(I);
			const Stage::Act Does = Acts.Update(I, Now, Dt, Beat);
			const Stage::ActMove& M = Moves[size_t(Does.Move)];
			auto& Was = Before[I];
			Sum[size_t(M.Kind)] += Dt;
			Seen[size_t(Does.Move)] = 1;
			if (Does.At < 0 || Does.At >= M.Seconds) Wrong++;
			if (Now.Guest == Was.Guest)
			{
				if (Does.bNew != (Does.Move != Was.Does.Move)) Wrong++;
				if (Does.bNew)
				{
					News++;
					Shortest = std::min(Shortest, Frame * Dt - Was.Since);
					Was.Since = Frame * Dt;
				}
				else // how far the move has gone on, against how far they have
				{
					const double On = std::fmod(Does.At - Was.Does.At + M.Seconds, M.Seconds);
					if (M.Kind != Stage::ActKind::Walk) Leap = std::max(Leap, On / Dt);
					else if (Now.Walks > .99)
					{
						const double Way = std::hypot(Now.X - Was.X, Now.Z - Was.Z);
						Walked += Way;
						Slides += std::abs(Way - On * M.Speed * Now.Size);
					}
				}
			}
			else
			{
				if (!Does.bNew || Does.Blend != 0) Wrong++;
				Was.Since = Frame * Dt;
			}
			if (M.Beats > 0)
			{
				const double Off = Does.At / M.Seconds * M.Beats - (Beat - Now.Lag) * Now.Half;
				OffBeat = std::max(OffBeat, std::abs(Off - std::floor(Off + .5)));
			}
			Was.Does = Does;
			Was.X = Now.X;
			Was.Z = Now.Z;
			Was.Guest = Now.Guest;
		}
	}
	int Used = 0;
	for (const char One : Seen) Used += One;
	std::printf("%d %d %g %g %g %g %g %g %g %g %d\n", Wrong, News, OffBeat, Slides / Walked, Shortest, Leap, Sum[0], Sum[1], Sum[2], Sum[3], Used);
	return 0;
}
