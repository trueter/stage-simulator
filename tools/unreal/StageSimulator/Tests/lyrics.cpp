// Checks how lyrics are read and when their lines burn, without Unreal. The words are made up.
#include "../Source/StageSimulator/Lyrics.h"
#include "../Source/StageSimulator/NowPlaying.h"

#include <cstdio>
#include <cstdlib>

static void Want(bool bIt, const char* What)
{
	if (bIt) return;
	std::printf("not so: %s\n", What);
	std::exit(1);
}
static bool Near(double A, double B) { return std::fabs(A - B) < 1e-6; }

int main()
{
	using namespace Stage;
	const std::vector<Line> Lines = ReadLyrics("[ar:Nobody]\r\n[offset:+500]\r\n[00:20.50] The desert hums \r\n[00:12.5][01:02:25]Come [softly] closer\n[00:24.00]\n[00:30.00] \xe2\x99\xaa \n[00:40.0]\xe0\xb9\x84\xe0\xb8\x9f\nno time\n[broken\n[00:41]Now");
	Want(Lines.size() == 7, "seven lines");
	Want(Near(Lines[0].At, 12) && Lines[0].Words == "Come [softly] closer", "the first line, half a second earlier");
	Want(Near(Lines[1].At, 20) && Lines[1].Words == "The desert hums", "nothing round the words");
	Want(Lines[2].Words.empty() && Lines[3].Words.empty(), "a break, and notes alone");
	Want(Lines[4].Words == "\xe0\xb9\x84\xe0\xb8\x9f" && Near(Lines[5].At, 40.5), "Thai letters");
	Want(Near(Lines[6].At, 61.75) && Lines[6].Words == Lines[0].Words, "a line that comes back");
	Want(ReadLyrics("").empty() && ReadLyrics("only words\nand more").empty(), "no times, no lines");

	Want(LineAt(Lines, 11.9) == -1 && LineAt(Lines, 12) == 0 && LineAt(Lines, 500) == 6, "which line it is");
	Want(NextWords(Lines, -1) == 0 && NextWords(Lines, 1) == 4 && NextWords(Lines, 6) == -1, "the next line with words");
	Want(BurnAt(Lines, 11).Which == -1, "nothing before the first line");
	Want(BurnAt(Lines, 11.8).Which == 0 && BurnAt(Lines, 11.8).Lit < 1, "it catches fire a little before");
	Want(BurnAt(Lines, 15).Which == 0 && Near(BurnAt(Lines, 15).Lit, 1), "it burns");
	Want(BurnAt(Lines, 19.5).Lit > 1 && BurnAt(Lines, 19.7).Which == 1, "it goes out before the next one");
	Want(BurnAt(Lines, 26).Which == -1 && BurnAt(Lines, 33).Which == -1, "an empty sky in a break");
	Want(BurnAt(Lines, 52).Which == 5 && BurnAt(Lines, 53).Which == -1, "no line burns for minutes");
	double Before = 0;
	for (double T = 0; T < 80; T += .01) // never two lines at once, and never out of nothing
	{
		const Burning Now = BurnAt(Lines, T);
		const double Lit = Now.Which < 0 ? 0 : Now.Lit;
		Want(Lit >= 0 && Lit <= 2, "between 0 and 2");
		Want(Lit >= Before || Lit < .1, "it only goes forward");
		Before = Lit;
	}

	Want(PlainTitle("Sand (feat. Somebody) - Remastered 2011") == "Sand" && PlainTitle("Sand - Live") == "Sand" && PlainTitle("(Sand)") == "(Sand)" && PlainTitle("Sand-Storm") == "Sand-Storm", "plain names");
	Want(BestVersion({{"A", 200, false}, {"A", 207, true}, {"A", 203, true}, {"B", 200, true}}, "A", 200) == 2, "the closest one of the artist that has times");
	Want(BestVersion({{"B", 201, true}, {"A", 240, true}}, "A", 200) == 0, "another artist, if only that one is as long");
	Want(BestVersion({{"A", 240, true}, {"A", 200, false}}, "A", 200) == -1, "none that fits");

	Song Its;
	Its.Is = Song::State::Playing;
	Its.At = 10;
	Its.Read = 100;
	Want(Near(Its.Where(102.5), 12.5), "it goes on between two looks");
	Its.Is = Song::State::Paused;
	Want(Near(Its.Where(102.5), 10) && Its.HasSong(), "a pause stands still");
	std::printf("fine\n");
	return 0;
}
