// Looks for songs in a folder as rekordbox keeps it, without Unreal, for saved.test.ts: saved <folder> <id> <id> ...   says for each what it has found.
#include "../Source/StageSimulator/SavedSongs.h"

#include <chrono>
#include <cstdio>

int main(int Count, char** Words)
{
	Stage::SavedSongs Songs(Words[1]);
	for (int I = 2; I < Count; I++)
	{
		Songs.Want(Words[I]);
		Stage::SavedSong Now;
		while ((Now = Songs.Now()).Is == Stage::SavedSong::State::Looking) std::this_thread::sleep_for(std::chrono::milliseconds(2));
		static const char* const States[] = {"looking", "missing", "no rekordbox", "found"};
		std::printf("%s %s %zu %zu\n", Now.Id.c_str(), States[int(Now.Is)], Now.Dat.size(), Now.Ext.size());
	}
	Songs.Want("spotify:track:another"); // and it ends at once
	return 0;
}
