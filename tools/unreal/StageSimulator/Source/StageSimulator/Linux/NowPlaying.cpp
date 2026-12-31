// The app does not ask Spotify on Linux yet. Lyrics and chapters from rekordbox, which need it, are switched off there: see AStageLyrics::IsHere.
// Spotify for Linux says the song over D-Bus (MPRIS), and rekordbox does not exist there.
#include "../NowPlaying.h"

namespace Stage
{
	struct NowPlaying::Eye {};
	NowPlaying::NowPlaying() = default;
	NowPlaying::~NowPlaying() = default;
	Song NowPlaying::Now() const { return {}; }
	std::string NowPlaying::Problem() const { return "Asking Spotify for the song is not available on Linux"; }
}
