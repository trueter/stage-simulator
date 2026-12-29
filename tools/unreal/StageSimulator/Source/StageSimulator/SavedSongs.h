// Finds what rekordbox keeps on this computer about a song from Spotify: the files ANLZ0000.DAT and .EXT with its beats and parts. tools/rekordbox/song.ts reads what is in them.
// It only reads, and rekordbox may stay open. Knows nothing about Unreal, so Tests/saved.cpp can try it without.
#pragma once

#include <condition_variable>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>

namespace Stage
{
	struct SavedSong
	{
		enum class State
		{
			Looking,
			Missing, // rekordbox has not analysed this song
			NoRekordbox,
			Found
		};
		State Is = State::Looking;
		std::string Id;
		std::string Dat, Ext; // the bytes of both files. Ext is empty if there is only the first one
	};

	/** Looks on a thread of its own, because there can be thousands of folders. */
	class SavedSongs
	{
	public:
		/** Folder: rekordbox's own, as UTF-8. */
		explicit SavedSongs(std::string Folder);
		~SavedSongs();
		SavedSongs(const SavedSongs&) = delete;
		SavedSongs& operator=(const SavedSongs&) = delete;

		/** Id: as Spotify calls the song, such as spotify:track:... */
		void Want(const std::string& Id);
		/** What is known about the song that was wanted last. */
		SavedSong Now();

	private:
		void Run();
		/** Reads the names of all songs. */
		void ReadNames();

		const std::string Folder;
		std::mutex Lock; // guards the next three
		std::condition_variable Bell;
		std::string Wanted;
		SavedSong Its;
		bool bStop = false;
		std::unordered_map<std::string, std::string> Names; // the .DAT of each song from Spotify. Only for the thread
		bool bThere = false;
		std::thread Thread; // last, so that it starts when all else is ready
	};
}
