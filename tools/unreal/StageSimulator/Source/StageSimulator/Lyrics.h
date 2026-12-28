// The lines of a song with the second at which each is sung, as in an .lrc file, and which version of them fits a song.
// Knows nothing about Unreal, so Tests/lyrics.cpp checks it without.
#pragma once

#include <algorithm>
#include <cmath>
#include <string>
#include <string_view>
#include <vector>

namespace Stage
{
	struct Line
	{
		double At = 0; // seconds
		std::string Words; // empty where nobody sings
	};

	/** Reads [1:02.50]words. A line can have several times, and [offset:250] moves all of them a quarter of a second earlier. Whatever else stands in brackets at the beginning, such as [ar:...], is no line. */
	inline std::vector<Line> ReadLyrics(std::string_view Text)
	{
		const auto Trim = [](std::string_view In)
		{
			while (!In.empty() && static_cast<unsigned char>(In.front()) <= ' ') In.remove_prefix(1);
			while (!In.empty() && static_cast<unsigned char>(In.back()) <= ' ') In.remove_suffix(1);
			return In;
		};
		/** Digits with one point or colon before the hundredths. -1 if it is none. */
		const auto Number = [](std::string_view In)
		{
			double Out = 0, Part = 0;
			for (const char C : In)
			{
				if (C >= '0' && C <= '9')
				{
					Out = Part ? Out + (C - '0') * Part : Out * 10 + (C - '0');
					Part /= 10;
				}
				else if ((C == '.' || C == ':') && !Part) Part = .1;
				else return -1.;
			}
			return In.empty() ? -1. : Out;
		};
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
				if (Close == std::string_view::npos) break;
				if (Colon == std::string_view::npos || Colon > Close) break; // [Chorus] is part of the words
				const std::string_view Left = One.substr(1, Colon - 1), Right = One.substr(Colon + 1, Close - Colon - 1);
				const double Minutes = Number(Left), Seconds = Number(Right);
				if (Minutes >= 0 && Seconds >= 0) Times.push_back(Minutes * 60 + Seconds);
				else if (Left == "offset")
				{
					const std::string_view Its = Trim(Right);
					const bool bMinus = !Its.empty() && Its[0] == '-';
					const double V = Number(!Its.empty() && (bMinus || Its[0] == '+') ? Its.substr(1) : Its);
					if (V >= 0) Earlier = (bMinus ? -V : V) / 1000;
				}
				One = Trim(One.substr(Close + 1));
			}
			if (One.find_first_not_of("\xe2\x99\xaa\xab\xac ") == std::string_view::npos) One = {}; // only notes, which stand for music without words
			for (const double At : Times) Out.push_back({At, std::string(One)});
		}
		for (Line& L : Out) L.At = std::max(0., L.At - Earlier);
		std::stable_sort(Out.begin(), Out.end(), [](const Line& A, const Line& B) { return A.At < B.At; });
		return Out;
	}

	/** Which line is sung at a second. -1 before the first one. */
	inline int LineAt(const std::vector<Line>& Lines, double Second)
	{
		return int(std::upper_bound(Lines.begin(), Lines.end(), Second, [](double At, const Line& L) { return At < L.At; }) - Lines.begin()) - 1;
	}

	/** A line burns no longer than this, so that a long part without words has an empty sky. */
	inline constexpr double LongestLine = 12;
	/** When it has to be out: just before the next one, or after LongestLine. */
	inline double EndOf(const std::vector<Line>& Lines, int Which)
	{
		const double At = Lines[size_t(Which)].At, Latest = At + LongestLine;
		return size_t(Which) + 1 < Lines.size() ? std::min(Latest, Lines[size_t(Which) + 1].At) : Latest;
	}

	/** What burns at a second of the song. */
	struct Burning
	{
		int Which = -1; // a line, or -1 for an empty sky
		double Lit = 0; // from 0 to 1 it catches fire, from 1 to 2 it goes out, see FireSymbol in Shaders/Fire.ush
	};

	/** A line begins to burn a little before it is sung, and has gone out when the next one begins to burn. */
	inline Burning BurnAt(const std::vector<Line>& Lines, double Second)
	{
		constexpr double Early = .35, Lights = .8, GoesOut = .5; // seconds
		const int Which = LineAt(Lines, Second + Early);
		if (Which < 0 || Lines[size_t(Which)].Words.empty()) return {};
		const double Long = EndOf(Lines, Which) - Lines[size_t(Which)].At, Passed = Second + Early - Lines[size_t(Which)].At;
		if (Passed >= Long) return {};
		const double Catches = std::min(Lights, Long * .4), Ends = std::min(GoesOut, Long * .25);
		return {Which, Passed < Catches ? Passed / Catches : 1 + std::max(0., 1 - (Long - Passed) / Ends)};
	}

	/** The next line with words after one. -1 if there is none. */
	inline int NextWords(const std::vector<Line>& Lines, int After)
	{
		for (size_t I = size_t(After + 1); I < Lines.size(); I++)
			if (!Lines[I].Words.empty()) return int(I);
		return -1;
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
	};

	/** Versions further away belong to another recording, whose lines come at other times. */
	inline constexpr double MostApart = 10; // seconds

	/** Which version fits best: one with times, by the same artist if there is one, and as long as the song. -1 if none fits. */
	inline int BestVersion(const std::vector<Version>& All, const std::string& Artist, double Length)
	{
		const auto Same = [&Artist](const std::string& Other) { return !Other.empty() && !Artist.empty() && (Artist.find(Other) != std::string::npos || Other.find(Artist) != std::string::npos); };
		int Best = -1;
		double Least = 0;
		for (size_t I = 0; I < All.size(); I++)
		{
			const double Apart = std::fabs(All[I].Length - Length);
			if (!All[I].bTimes || Apart > MostApart) continue;
			const double Score = Apart + (Same(All[I].Artist) ? 0 : 2 * MostApart);
			if (Best >= 0 && Score >= Least) continue;
			Best = int(I);
			Least = Score;
		}
		return Best;
	}
}
