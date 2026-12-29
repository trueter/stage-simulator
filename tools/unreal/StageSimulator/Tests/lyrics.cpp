// Checks how lyrics are read and when their lines burn, without Unreal. The words are made up.
#include "../Source/StageSimulator/Lyrics.h"
#include "../Source/StageSimulator/NowPlaying.h"
#include "../Source/StageSimulator/Writing.h"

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
	// Two places in turn: 0 and 5 burn in the first one, 1 and 6 in the second one, 4 in the first one
	Want(PlaceOf(Lines, 0) == 0 && PlaceOf(Lines, 1) == 1 && PlaceOf(Lines, 4) == 0 && PlaceOf(Lines, 5) == 1 && PlaceOf(Lines, 6) == 0, "the places");
	Want(BurnAt(Lines, 11)[0].Which == -1 && BurnAt(Lines, 11)[1].Which == -1, "nothing before the first line");
	Want(BurnAt(Lines, 11.99)[0].Which == -1 && BurnAt(Lines, 12.02)[0].Which == 0 && Near(BurnAt(Lines, 12.02)[0].Sung, .02), "it begins with the voice, not before");
	Want(BurnAt(Lines, 26)[0].Which == -1 && BurnAt(Lines, 26)[1].Which == -1 && BurnAt(Lines, 33)[0].Which == -1, "an empty sky in a break");
	const std::vector<Line> Quick = ReadLyrics("[00:10]one two\n[00:12]three four\n[00:14]five six\n[00:14.6]seven\n[00:15.1]eight");
	Want(BurnAt(Quick, 12.1)[1].Which == 1 && BurnAt(Quick, 12.1)[0].Which == 0 && BurnAt(Quick, 12.1)[0].Out > 0, "one goes out while the next one begins");
	for (const std::vector<Line>* All : {&Lines, &Quick})
	{
		std::array<Burning, 2> Before;
		for (double T = 0; T < 80; T += .01)
		{
			const std::array<Burning, 2> Now = BurnAt(*All, T);
			for (size_t P = 0; P < 2; P++)
			{
				Want(Now[P].Out >= 0 && Now[P].Out <= 1, "between 0 and 1");
				if (Now[P].Which == Before[P].Which) Want(Now[P].Out >= Before[P].Out, "it only goes forward");
				else if (Now[P].Which >= 0) Want(Before[P].Which == -1 && Now[P].Sung < .05, "a place is empty before the next line comes, and nothing burns out of nothing");
				if (Before[P].Which >= 0 && Now[P].Which == -1) Want(Before[P].Out > .9, "no line is cut off");
			}
			Before = Now;
		}
	}

	// The words of a line: a guess without times, by their letters and in time for the next line
	const Line& Guess = Lines[1];
	Want(!Guess.bKnown && Near(SungAt(Guess, 0, true), 0) && SungAt(Guess, 4, true) > .4 && SungAt(Guess, 4, true) < .8 && SungAt(Guess, 15, false) < 3.5, "a guess");
	Want(SungAt(Lines[5], 3, false) < 3 && Lines[4].Sung.back().At <= .88 && Quick[2].Sung.back().At <= .6 * .88 + 1e-9, "not longer than there is room");
	const std::vector<Line> Exact = ReadLyrics("[00:10.00]<00:10.20>Sand <00:11.00>and <00:11.40>stars<00:12.00>\n[00:14.00]");
	Want(Exact.size() == 2 && Exact[0].bKnown && Exact[0].Words == "Sand and stars", "words with times");
	Want(Near(SungAt(Exact[0], 0, true), .2) && Near(SungAt(Exact[0], 5, true), 1) && Near(SungAt(Exact[0], 9, true), 1.4) && Near(SungAt(Exact[0], 14, false), 2), "their times");
	const std::vector<Line> File = ReadLyricsfile("version: '1.0'\nmetadata:\n  title: Sand\n  duration_ms: 60000\nlines:\n- text: Don't wait here\n  start_ms: 9850\n  end_ms: 20000\n  words:\n  - text: 'Don''t '\n    start_ms: 10023\n  - text: 'wait '\n    start_ms: 10500\n  - text: here\n    start_ms: 16000\n- text: 'It''s dust: all of it'\n  start_ms: 20000\n  end_ms: 22000\n- text: \"\\u0e44\\u0e1f\" # fire\n  start_ms: 25000\n  words: []\nplain: |-\n  Don't wait here\n\n  - text: no\n");
	Want(File.size() == 5 && File[0].Words == "Don't wait here" && File[0].bKnown && Near(File[0].At, 9.85), "the first line of a file");
	Want(Near(SungAt(File[0], 6, true), .65) && Near(SungAt(File[0], 11, true), 6.15) && SungAt(File[0], 11, false) < 3.5, "a word begins when it says, and ends before a rest");
	Want(File[2].Words == "It's dust: all of it" && !File[2].bKnown && File[3].Words.empty() && File[4].Words == "\xe0\xb9\x84\xe0\xb8\x9f", "lines without words of their own");
	Want(ReadLyricsfile("").empty() && ReadLyricsfile("lines:\n  - text: x\n").empty() && ReadLyricsfile("lines: []\nplain: x").empty(), "no times, no lines");
	for (const std::vector<Line>* All : {&Lines, &Quick, &Exact, &File})
		for (const Line& L : *All)
			for (size_t I = 1; I < L.Sung.size(); I++) Want(L.Sung[I].At >= L.Sung[I - 1].At && L.Sung[I].Byte >= L.Sung[I - 1].Byte && L.Sung.back().Byte == L.Words.size(), "the voice only goes forward, to the end");

	// The pen: an L with a dot above it, and a bar that touches it, as two letters of a word that takes two seconds
	Pen::Sheet Ink(80, 60);
	const auto Fill = [&Ink](int Left, int Top, int Right, int Bottom) { for (int Y = Top; Y < Bottom; Y++) for (int X = Left; X < Right; X++) Ink.At(X, Y) = 1; };
	Fill(10, 15, 16, 50);
	Fill(10, 44, 42, 50);
	Fill(10, 3, 16, 9);
	Fill(42, 15, 48, 50);
	Line Two{0, "Li", {{0, 0}, {2, 2}}, true, 0};
	const std::vector<float> Written = WrittenAt(Ink, {{0, 1, 8, 42, 0, 60}, {1, 2, 42, 50, 0, 60}}, Two, 1);
	const auto When = [&Written](int X, int Y) { return Written[size_t(Y * 80 + X)]; };
	Want(When(0, 0) < 0 && When(30, 20) < 0, "no ink, no time");
	Want(When(13, 17) >= 0 && When(13, 17) < .15 && When(13, 17) < When(13, 30) && When(13, 30) < When(13, 42) && When(13, 42) < When(25, 47) && When(25, 47) < When(38, 47), "down and then to the right");
	Want(When(13, 6) > When(38, 47) && When(45, 17) > When(13, 6) && When(45, 48) > When(45, 17) && When(45, 48) <= 2, "then the dot, then the next letter");
	for (int Y = 0; Y < 60; Y++) for (int X = 0; X < 80; X++) Want((When(X, Y) >= 0) == (Ink.At(X, Y) != 0), "all of the ink is written");

	Want(PlainTitle("Sand (feat. Somebody) - Remastered 2011") == "Sand" && PlainTitle("Sand - Live") == "Sand" && PlainTitle("(Sand)") == "(Sand)" && PlainTitle("Sand-Storm") == "Sand-Storm", "plain names");
	Want(BestVersion({{"A", 200, false, false}, {"A", 207, true, false}, {"A", 203, true, false}, {"B", 200, true, false}}, "A", 200) == 2, "the closest one of the artist that has times");
	Want(BestVersion({{"B", 201, true, false}, {"A", 240, true, false}}, "A", 200) == 0, "another artist, if only that one is as long");
	Want(BestVersion({{"A", 240, true, false}, {"A", 200, false, false}}, "A", 200) == -1, "none that fits");

	Want(BestVersion({{"A", 200, true, false}, {"A", 202, true, true}, {"A", 206, true, true}}, "A", 200) == 1, "rather one that knows the words, if it is about as long");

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
