// Lyrics in the sky are not available on Linux yet: see AStageLyrics::IsHere. FreeType and HarfBuzz, which Unreal has, could draw the letters.
#include "../WordPicture.h"

bool Stage::DrawInk(const std::string&, int, int, const std::string&, Ink&) { return false; }
