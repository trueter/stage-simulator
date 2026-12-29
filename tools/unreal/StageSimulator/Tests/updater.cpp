// Looks for a newer version in a folder of releases and loads it, for app.test.ts. Writes down each step.
//   updater <library> <releases> <root> <program> <packages> <manifest> <binaries>
#include "../Source/StageSimulator/Updater.h"
#include <chrono>
#include <cstdio>

using Stage::Updater;

static Updater::Status Wait(const Updater& U, Updater::Step During)
{
	while (U.Now().At == During) std::this_thread::sleep_for(std::chrono::milliseconds(10));
	return U.Now();
}

int main(int Count, char** Words)
{
	if (Count < 8) return 2;
	if (Updater("nowhere", Words[2]).IsThere()) return 3;
	const Updater::Place Where{Words[3], Words[4], Words[5], Words[6], Words[7]};
	Updater U(Words[1], Words[2], &Where);
	if (!U.IsThere())
	{
		std::printf("not there: %s\n", U.WhyNot().c_str());
		return 0;
	}
	U.Load(); // nothing to load yet
	if (U.Now().At != Updater::Step::Nothing || U.Replace()) return 4;
	U.Check();
	Updater::Status S = Wait(U, Updater::Step::Checking);
	if (S.At == Updater::Step::Newest) std::printf("newest\n");
	if (S.At == Updater::Step::Failed) std::printf("failed: %s\n", S.Problem.c_str());
	if (S.At != Updater::Step::Found) return 0;
	std::printf("found %s, %llu bytes, %s\n", S.Version.c_str(), static_cast<unsigned long long>(S.Bytes), S.bOnlyChanges ? "changes" : "all");
	U.Load();
	S = Wait(U, Updater::Step::Loading);
	std::printf("%s\n", S.At == Updater::Step::Loaded ? "loaded" : ("failed: " + S.Problem).c_str());
	return 0;
}
