// The lines of a song with the second at which each is sung, and each of their words, as in an .lrc file or a Lyricsfile, and which version of them fits a song.
// Many versions only know the times of the lines. Then the words share the time of their line, by their letters, which is a guess.
// Knows nothing about Unreal, so Tests/lyrics.cpp checks it without.
#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdlib>
#include <string>
#include <string_view>
#include <vector>

namespace Stage
{
	/** Where in a line the voice is at a moment. Two at the same byte: one word ends there and the next one begins later. */
	struct Knot
	{
		size_t Byte = 0; // of the words, UTF-8
		double At = 0;   // seconds after the line has begun
	};

	struct Line
	{
		double At = 0; // seconds
		std::string Words; // empty where nobody sings
		std::vector<Knot> Sung; // from the first byte to the last
		bool bKnown = false; // the times of its words are written, not guessed
		double Until = 0; // it stays for so many seconds. 0: until it makes room for another one
	};

	/** A line burns no longer than this. */
	inline constexpr double LongestLine = 12;

	/** When the voice comes to a byte. bBegins: what begins there, otherwise what ends there. */
	inline double SungAt(const Line& Its, size_t Byte, bool bBegins)
	{
		const std::vector<Knot>& K = Its.Sung;
		if (K.empty()) return 0;
		size_t I = 0;
		if (bBegins) while (I + 1 < K.size() && K[I + 1].Byte <= Byte) I++;
		else
		{
			while (I + 1 < K.size() && K[I].Byte < Byte) I++;
			if (I > 0 && K[I].Byte > Byte) I--;
		}
		if (K[I].Byte >= Byte || I + 1 >= K.size() || K[I + 1].Byte == K[I].Byte) return K[I].At;
		return K[I].At + (K[I + 1].At - K[I].At) * double(Byte - K[I].Byte) / double(K[I + 1].Byte - K[I].Byte);
	}

	namespace Read
	{
		inline std::string_view Trim(std::string_view In)
		{
			while (!In.empty() && static_cast<unsigned char>(In.front()) <= ' ') In.remove_prefix(1);
			while (!In.empty() && static_cast<unsigned char>(In.back()) <= ' ') In.remove_suffix(1);
			return In;
		}

		/** Digits with one point or colon before the hundredths. -1 if it is none. */
		inline double Number(std::string_view In)
		{
			double Out = 0, Part = 0;
			for (const char C : In)
			{
				if (C >= '0' && C <= '9')
				{
					Out = Part > 0 ? Out + (C - '0') * Part : Out * 10 + (C - '0');
					Part /= 10;
				}
				else if ((C == '.' || C == ':') && Part <= 0) Part = .1;
				else return -1;
			}
			return In.empty() ? -1 : Out;
		}

		/** Minutes, a colon and seconds. -1 if it is none. */
		inline double Time(std::string_view In)
		{
			const size_t Colon = In.find(':');
			if (Colon == std::string_view::npos) return -1;
			const double Minutes = Number(In.substr(0, Colon)), Seconds = Number(In.substr(Colon + 1));
			return Minutes < 0 || Seconds < 0 ? -1 : Minutes * 60 + Seconds;
		}

		/** The letter that begins at a byte, and how many bytes it has. */
		inline unsigned Letter(std::string_view In, size_t At, size_t& Long)
		{
			const unsigned char First = static_cast<unsigned char>(In[At]);
			Long = std::min<size_t>(First < 0x80 ? 1 : First < 0xE0 ? 2 : First < 0xF0 ? 3 : 4, In.size() - At);
			unsigned Out = Long == 1 ? First : First & (0xFFu >> (Long + 1));
			for (size_t I = 1; I < Long; I++) Out = Out << 6 | (static_cast<unsigned char>(In[At + I]) & 0x3Fu);
			return Out;
		}

		/** How long a letter takes to sing, beside the others. */
		inline double Weight(unsigned Letter)
		{
			if ((Letter >= 0x300 && Letter < 0x370) || Letter == 0xE31 || (Letter >= 0xE34 && Letter <= 0xE3A) || (Letter >= 0xE47 && Letter <= 0xE4E)) return 0; // marks above and below, as in Thai
			if (Letter >= 0x3040 && Letter < 0x3100) return 1.8; // each a syllable, as in Japanese
			if ((Letter >= 0x3400 && Letter < 0xA000) || (Letter >= 0xAC00 && Letter < 0xD7B0)) return 2.5; // Chinese and Korean
			return 1;
		}

		/** Only notes, which stand for music without words. */
		inline bool IsMusic(std::string_view In) { return In.find_first_not_of("\xe2\x99\xaa\xab\xac ") == std::string_view::npos; }

		/** Gives every line the times of its words. A guess where they are not written: as fast as people usually sing, but in time for the next line. */
		inline void Finish(std::vector<Line>& Lines)
		{
			constexpr double PerLetter = .15, Pause = .35; // seconds. Checked with 1,004 lines of 22 English songs that have a time for each word (lrclib.net, 29 December 2026): half of the guessed words are within .23 s, and the middle one is .1 s late
			std::stable_sort(Lines.begin(), Lines.end(), [](const Line& A, const Line& B) { return A.At < B.At; });
			for (size_t I = 0; I < Lines.size(); I++)
			{
				Line& Its = Lines[I];
				if (Its.Words.empty()) continue;
				const double Room = I + 1 < Lines.size() ? std::min(Lines[I + 1].At - Its.At, LongestLine) : LongestLine;
				std::vector<double> Before; // the weight of all that comes before a letter
				std::vector<size_t> Bytes;
				double All = 0;
				for (size_t At = 0, Long = 0; At < Its.Words.size(); At += Long)
				{
					Bytes.push_back(At);
					Before.push_back(All);
					All += Weight(Letter(Its.Words, At, Long));
				}
				if (Its.Sung.empty())
				{
					const double Takes = std::max(.1, std::min(Room * .88, Pause + All * PerLetter));
					for (size_t K = 0; K < Bytes.size(); K++) Its.Sung.push_back({Bytes[K], Takes * Before[K] / std::max(All, 1.)});
					Its.Sung.push_back({Its.Words.size(), Takes});
				}
				else if (Its.Sung.back().Byte < Its.Words.size()) // nobody has written when the last word ends
				{
					const size_t From = Its.Sung.back().Byte;
					double Left = 0;
					for (size_t K = 0; K < Bytes.size(); K++) if (Bytes[K] == From) Left = All - Before[K];
					const double Begins = Its.Sung.back().At;
					Its.Sung.push_back({Its.Words.size(), Begins + std::max(.1, std::min(Room - Begins, Pause + Left * PerLetter))});
				}
				if (Its.bKnown) for (size_t K = 1; K < Its.Sung.size(); K++) // most files only write when a word begins. Nobody sings it until the next one after a rest
				{
					const Knot A = Its.Sung[K - 1], B = Its.Sung[K];
					double Heavy = 0;
					for (size_t At = A.Byte, Long = 0; At < B.Byte; At += Long) Heavy += Weight(Letter(Its.Words, At, Long));
					const double Most = .4 + Heavy * 1.3 * PerLetter;
					if (B.Byte > A.Byte && B.At - A.At > Most) Its.Sung.insert(Its.Sung.begin() + std::ptrdiff_t(K++), Knot{B.Byte, A.At + Most});
				}
				if (Its.Sung.front().Byte > 0) Its.Sung.insert(Its.Sung.begin(), Knot{0, 0});
				double Last = 0;
				for (Knot& K : Its.Sung) // only forward, whatever is written
				{
					K.Byte = std::min(K.Byte, Its.Words.size());
					Last = K.At = std::min(LongestLine, std::max(Last, K.At));
				}
			}
		}
	}

	/** Reads [1:02.50]words, and words with times of their own: [1:02.50]<1:02.50>two <1:03.10>words. A line can have several times, and [offset:250] moves all of them a quarter of a second earlier. Whatever else stands in brackets at the beginning, such as [ar:...], is no line. */
	inline std::vector<Line> ReadLyrics(std::string_view Text)
	{
		using namespace Read;
		std::vector<Line> Out;
		double Earlier = 0;
		while (!Text.empty())
		{
			const size_t End = std::min(Text.find('\n'), Text.size());
			std::string_view One = Trim(Text.substr(0, End));
			Text.remove_prefix(std::min(End + 1, Text.size()));
			std::vector<double> Times;
			while (!One.empty() && One[0] == '[')
			{
				const size_t Close = One.find(']'), Colon = One.find(':');
				if (Close == std::string_view::npos || Colon == std::string_view::npos || Colon > Close) break; // [Chorus] is part of the words
				const std::string_view Right = One.substr(Colon + 1, Close - Colon - 1);
				if (const double At = Time(One.substr(1, Close - 1)); At >= 0) Times.push_back(At);
				else if (One.substr(1, Colon - 1) == "offset")
				{
					const std::string_view Its = Trim(Right);
					const bool bMinus = !Its.empty() && Its[0] == '-';
					const double V = Number(!Its.empty() && (bMinus || Its[0] == '+') ? Its.substr(1) : Its);
					if (V >= 0) Earlier = (bMinus ? -V : V) / 1000;
				}
				One = Trim(One.substr(Close + 1));
			}
			if (Times.empty()) continue;
			Line New;
			for (size_t I = 0; I < One.size(); I++)
			{
				const size_t Close = One[I] == '<' ? One.find('>', I) : std::string_view::npos;
				const double At = Close == std::string_view::npos ? -1 : Time(One.substr(I + 1, Close - I - 1));
				if (At < 0) New.Words += One[I];
				else
				{
					New.Sung.push_back({New.Words.size(), At - Times[0]});
					I = Close;
				}
			}
			New.Words = std::string(One.empty() ? One : New.Words.substr(0, New.Words.find_last_not_of(' ') + 1));
			if (IsMusic(New.Words)) New = Line();
			New.bKnown = !New.Sung.empty();
			for (const double At : Times)
			{
				New.At = At;
				Out.push_back(New);
			}
		}
		for (Line& L : Out) L.At = std::max(0., L.At - Earlier);
		Finish(Out);
		return Out;
	}

	/** Reads the lines of a Lyricsfile, https://github.com/tranxuanthang/lyricsfile, which is YAML. It knows only as much of that as such files use: "lines" with text, start_ms, end_ms and words, which have the same. */
	inline std::vector<Line> ReadLyricsfile(std::string_view Text)
	{
		using namespace Read;
		/** What stands behind a colon, without its quotes. */
		const auto Value = [](std::string_view In)
		{
			In = Trim(In);
			std::string Out;
			if (In.size() < 2 || (In[0] != '\'' && In[0] != '"'))
			{
				if (const size_t Remark = In.find(" #"); Remark != std::string_view::npos) In = Trim(In.substr(0, Remark));
				return std::string(In == "null" || In == "~" ? std::string_view() : In);
			}
			const char Quote = In[0];
			for (size_t I = 1; I < In.size(); I++)
			{
				if (In[I] == Quote)
				{
					if (Quote == '"' || I + 1 >= In.size() || In[I + 1] != '\'') break;
					I++;
				}
				else if (Quote == '"' && In[I] == '\\' && I + 1 < In.size())
				{
					const char C = In[++I];
					const size_t Long = C == 'x' ? 2 : C == 'u' ? 4 : C == 'U' ? 8 : 0;
					if (!Long) Out += C == 'n' || C == 't' || C == 'r' || C == '_' ? ' ' : C;
					else
					{
						const unsigned V = unsigned(std::strtoul(std::string(In.substr(I + 1, Long)).c_str(), nullptr, 16));
						if (V < 0x80) Out += char(V);
						else if (V < 0x800) { Out += char(0xC0 | V >> 6); Out += char(0x80 | (V & 0x3F)); }
						else if (V < 0x10000) { Out += char(0xE0 | V >> 12); Out += char(0x80 | (V >> 6 & 0x3F)); Out += char(0x80 | (V & 0x3F)); }
						else { Out += char(0xF0 | V >> 18); Out += char(0x80 | (V >> 12 & 0x3F)); Out += char(0x80 | (V >> 6 & 0x3F)); Out += char(0x80 | (V & 0x3F)); }
						I += Long;
					}
					continue;
				}
				Out += In[I];
			}
			return Out;
		};
		struct FPiece
		{
			std::string Text;
			double From = -1, To = -1; // seconds
		};
		struct FWhole
		{
			FPiece Its;
			std::vector<FPiece> Words;
		};
		std::vector<FWhole> All;
		bool bLines = false;
		size_t Deep = std::string_view::npos; // how far the lines are to the right. Their words are further
		FPiece* Now = nullptr;
		while (!Text.empty())
		{
			const size_t End = std::min(Text.find('\n'), Text.size());
			std::string_view One = Text.substr(0, End);
			Text.remove_prefix(std::min(End + 1, Text.size()));
			size_t Left = std::min(One.find_first_not_of(' '), One.size());
			One = Trim(One);
			if (One.empty() || One[0] == '#') continue;
			const bool bNew = One[0] == '-' && (One.size() == 1 || One[1] == ' ');
			if (Left == 0 && !bNew)
			{
				bLines = One.substr(0, 6) == "lines:";
				Now = nullptr;
				continue;
			}
			if (!bLines) continue;
			if (bNew)
			{
				if (Deep == std::string_view::npos) Deep = Left;
				if (Left <= Deep) Now = &All.emplace_back().Its;
				else if (!All.empty()) Now = &All.back().Words.emplace_back();
				One = Trim(One.substr(1));
			}
			const size_t Colon = One.find(':');
			if (!Now || Colon == std::string_view::npos) continue;
			const std::string_view Key = One.substr(0, Colon);
			if (Key == "text") Now->Text = Value(One.substr(Colon + 1));
			else if (Key == "start_ms" || Key == "end_ms")
			{
				const double V = Number(Value(One.substr(Colon + 1)));
				if (V >= 0) (Key == "start_ms" ? Now->From : Now->To) = V / 1000;
			}
		}
		std::vector<Line> Out;
		for (const FWhole& One : All)
		{
			Line New;
			New.At = One.Its.From;
			if (New.At < 0) continue;
			for (const FPiece& Word : One.Words)
			{
				if (Word.From >= 0)
				{
					New.Sung.push_back({New.Words.size(), Word.From - New.At});
					New.bKnown = true;
				}
				New.Words += Word.Text;
				if (Word.To >= 0) New.Sung.push_back({New.Words.size(), Word.To - New.At});
			}
			if (!New.bKnown) // the line as a whole
			{
				New.Words = One.Its.Text;
				New.Sung.clear();
			}
			New.Words.resize(New.Words.find_last_not_of(' ') + 1);
			if (IsMusic(New.Words)) New.Words.clear();
			const double End = One.Its.To;
			Out.push_back(New);
			if (End > New.At) Out.push_back({End, std::string(), {}, false, 0}); // nobody sings from there, unless the next line begins at the same moment
		}
		Finish(Out);
		return Out;
	}

	/** Which line is sung at a second. -1 before the first one. */
	inline int LineAt(const std::vector<Line>& Lines, double Second)
	{
		return int(std::upper_bound(Lines.begin(), Lines.end(), Second, [](double At, const Line& L) { return At < L.At; }) - Lines.begin()) - 1;
	}

	/** The next line with words after one, or with bBack the one before. -1 if there is none. */
	inline int NextWords(const std::vector<Line>& Lines, int After, bool bBack = false)
	{
		for (int I = bBack ? After - 1 : After + 1; I >= 0 && I < int(Lines.size()); I += bBack ? -1 : 1)
			if (!Lines[size_t(I)].Words.empty()) return I;
		return -1;
	}

	/** Lines burn in two places in turn, so that one can still be read while the next one begins. */
	inline int PlaceOf(const std::vector<Line>& Lines, int Which)
	{
		int Out = 0;
		for (int I = 0; I < Which; I++) Out ^= Lines[size_t(I)].Words.empty() ? 0 : 1;
		return Out;
	}

	/** What burns in one of the two places. */
	struct Burning
	{
		int Which = -1;  // a line, or -1 for nothing
		double Sung = 0; // seconds since it has begun
		double Out = 0;  // from 0 to 1 it goes out
	};

	/** How long a line takes to go out. */
	inline constexpr double GoesOut = .5;

	/** When a line begins to go out: once the next one has begun, but not before all of it is sung, and not long after that. */
	inline double LeavesAt(const std::vector<Line>& Lines, int Which)
	{
		const Line& Its = Lines[size_t(Which)];
		if (Its.Until > 0) return Its.At + Its.Until;
		const double Ends = Its.At + (Its.Sung.empty() ? 0 : Its.Sung.back().At);
		const int Next = NextWords(Lines, Which), After = Next < 0 ? -1 : NextWords(Lines, Next);
		double Out = Ends + 2.5;
		if (Next >= 0) Out = std::min(Out, std::max(Ends + .2, Lines[size_t(Next)].At));
		if (After >= 0) Out = std::min(Out, Lines[size_t(After)].At - GoesOut - .1); // that one needs its place
		return std::max(Its.At + .1, Out);
	}

	/** The first line to be seen in each place at a second. */
	inline std::array<Burning, 2> BurnAt(const std::vector<Line>& Lines, double Second)
	{
		std::array<Burning, 2> Out;
		int Which = LineAt(Lines, Second);
		if (Which >= 0 && Lines[size_t(Which)].Words.empty()) Which = NextWords(Lines, Which, true);
		for (int I = 0; I < 2 && Which >= 0; I++, Which = NextWords(Lines, Which, true))
		{
			const double Goes = (Second - LeavesAt(Lines, Which)) / GoesOut;
			if (Goes < 1) Out[size_t(PlaceOf(Lines, Which))] = {Which, Second - Lines[size_t(Which)].At, std::max(0., Goes)};
		}
		return Out;
	}

	/** The name of a song without what a shop adds to it: "Song (feat. Somebody) - Remastered 2011" is "Song". A name that is nothing else stays as it is. */
	inline std::string PlainTitle(const std::string& Title)
	{
		const std::string_view All(Title);
		size_t End = All.size();
		for (const std::string_view Mark : {" (", " [", " - "})
			if (const size_t At = All.find(Mark); At != std::string_view::npos && At > 0) End = std::min(End, At);
		return std::string(All.substr(0, End));
	}

	/** One version of the lyrics, as somebody has sent it in. */
	struct Version
	{
		std::string Artist;
		double Length = 0; // seconds
		bool bTimes = false; // it says when each line is sung
		bool bWords = false; // and each word
	};

	/** Versions further away belong to another recording, whose lines come at other times. */
	inline constexpr double MostApart = 10; // seconds

	/** Which version fits best: one with times, by the same artist if there is one, and as long as the song. Times for each word are worth three seconds. -1 if none fits. */
	inline int BestVersion(const std::vector<Version>& All, const std::string& Artist, double Length)
	{
		const auto Same = [&Artist](const std::string& Other) { return !Other.empty() && !Artist.empty() && (Artist.find(Other) != std::string::npos || Other.find(Artist) != std::string::npos); };
		int Best = -1;
		double Least = 0;
		for (size_t I = 0; I < All.size(); I++)
		{
			const double Apart = std::fabs(All[I].Length - Length);
			if (!All[I].bTimes || Apart > MostApart) continue;
			const double Score = Apart + (Same(All[I].Artist) ? 0 : 2 * MostApart) - (All[I].bWords ? 3 : 0);
			if (Best >= 0 && Score >= Least) continue;
			Best = int(I);
			Least = Score;
		}
		return Best;
	}
}
