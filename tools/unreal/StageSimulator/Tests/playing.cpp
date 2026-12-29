// Says which song Spotify plays on this computer, without Unreal: playing 5   looks for five seconds. app.test.ts only wants to know that it ends in time, because a machine for tests has no Spotify.
#include "../Source/StageSimulator/NowPlaying.h"

#include <cstdio>
#include <cstdlib>
#include <thread>

int main(int Count, char** Words)
{
	const double Seconds = Count > 1 ? std::atof(Words[1]) : 1, From = Stage::SecondsNow();
	Stage::NowPlaying Its;
	do
	{
		std::this_thread::sleep_for(std::chrono::milliseconds(500));
		const Stage::Song Now = Its.Now();
		static const char* const States[] = {"closed", "empty", "paused", "playing"};
		std::printf("%s %s \"%s\" \"%s\" \"%s\" %.2f of %.2f. %s\n", States[int(Now.Is)], Now.Id.c_str(), Now.Title.c_str(), Now.Artist.c_str(), Now.Album.c_str(), Now.Where(Stage::SecondsNow()), Now.Length, Its.Problem().c_str());
	} while (Stage::SecondsNow() - From < Seconds);
	return 0;
}
