// Which song Spotify plays on this computer, and where in it. It only reads: it never starts Spotify, and never plays, stops or skips anything.
// Mac/NowPlaying.mm asks Spotify's app itself, Windows/NowPlaying.cpp the media controls of Windows. On Linux nobody does yet. No account and nothing of Spotify's developer tools. Knows nothing about Unreal, so Tests/playing.cpp can try it without.
#pragma once

#include <chrono>
#include <memory>
#include <string>

namespace Stage
{
	/** Of a clock that only goes forward. */
	inline double SecondsNow() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

	struct Song
	{
		enum class State
		{
			Closed, // Spotify is not open, or nobody may ask it
			Empty,  // it is open, without a song
			Paused,
			Playing
		};
		State Is = State::Closed;
		/** Another one means another song. A jump within a song only changes At. On a Mac Spotify's own, such as spotify:track:..., on Windows made from the names. */
		std::string Id;
		std::string Title, Artist, Album;
		double Length = 0; // seconds
		double At = 0;     // the second of the song
		double Read = 0;   // when it was there, in SecondsNow()

		bool HasSong() const { return Is == State::Paused || Is == State::Playing; }
		/** The second of the song at a moment. */
		double Where(double Now) const { return Is == State::Playing ? At + (Now - Read) : At; }
	};

	/** Looks about once a second from its beginning to its end, on a thread of its own. */
	class NowPlaying
	{
	public:
		NowPlaying();
		~NowPlaying();
		NowPlaying(const NowPlaying&) = delete;
		NowPlaying& operator=(const NowPlaying&) = delete;

		Song Now() const;
		/** Why it cannot know, for people, or empty. It goes on trying. */
		std::string Problem() const;
		/** One for all who want to know, so that Spotify is asked only once. It ends with the last of them. For one thread. */
		static std::shared_ptr<NowPlaying> Same()
		{
			static std::weak_ptr<NowPlaying> Its;
			std::shared_ptr<NowPlaying> Out = Its.lock();
			if (!Out) Its = Out = std::make_shared<NowPlaying>();
			return Out;
		}

	private:
		struct Eye; // of this system
		std::shared_ptr<Eye> Own;
	};
}
