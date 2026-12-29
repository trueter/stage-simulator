// Words as a picture for the fire: it says how far each spot is from the next letter, as the picture of the symbols does (fire-shapes.ts), and when that letter is sung.
// Mac/WordPicture.mm and Windows/WordPicture.cpp draw the letters with the fonts of the system, so that every writing works, Thai and Japanese too. Knows nothing about Unreal, so Tests/words.cpp can check it without.
#pragma once

#include "Lyrics.h"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

namespace Stage
{
	/** Where a letter stands, together with its marks. */
	struct LetterAt
	{
		size_t From = 0, To = 0; // bytes of the words, UTF-8
		float Left = 0, Right = 0, Top = 0, Bottom = 0; // pixels. All letters of a row have the same Top and Bottom
	};

	/** Brightness of each pixel, row by row from the top: 0 is empty, 255 is inside a letter. */
	struct Ink
	{
		int Wide = 0, High = 0;
		std::vector<uint8_t> Pixels;
		std::vector<LetterAt> Letters;
	};

	/** How many bytes of UTF-8 stand before each of these units of UTF-16, and at last before the end. */
	template <typename TUnit>
	std::vector<size_t> BytesBefore(const TUnit* Units, size_t Count)
	{
		std::vector<size_t> Out(Count + 1);
		for (size_t I = 0; I < Count; I++)
		{
			const unsigned U = unsigned(Units[I]) & 0xFFFFu;
			Out[I + 1] = Out[I] + (U < 0x80 ? 1 : U < 0x800 ? 2 : U >= 0xD800 && U < 0xDC00 ? 4 : U >= 0xDC00 && U < 0xE000 ? 0 : 3);
		}
		return Out;
	}

	/** Draws words in the middle of a picture, in one or two rows, as large as fits into Room pixels across and Rows pixels up, and says where each letter stands. False if the system cannot. Words: UTF-8. */
	bool DrawInk(const std::string& Words, int Room, int Rows, Ink& Out);

	/** How the picture is to be read, as SHAPES in fire-shapes.ts. All in half heights of the words. */
	struct WordSizes
	{
		int Wide = 3072, High = 512; // pixels
		float Reach = 1.4f;          // from the middle to the upper edge, with room for flames
		float Nearest = -.08f, Far = .48f;
		float Unit() const { return High / (2 * Reach); } // pixels of one half height
		float Across() const { return Wide / (2 * Unit()); } // from the middle to the side
	};

	struct WordPicture
	{
		std::vector<uint16_t> Pixels; // Wide x High x 2: how far, and when, both 0 to 65535. With only 256 steps, a flame would show them on its way through a letter. Empty if there is nothing to see
		float Half = 0;              // from the middle to the end of the longest row
	};

	/** The square of how far each spot of a row is from the next one that has a number, on top of that number. By Felzenszwalb and Huttenlocher, "Distance Transforms of Sampled Functions". */
	inline void NearestInRow(float* Row, int Count, int Step, std::vector<float>& Copy, std::vector<int>& From, std::vector<float>& Edge)
	{
		constexpr float Endless = 1e20f;
		Copy.resize(size_t(Count));
		From.resize(size_t(Count));
		Edge.resize(size_t(Count) + 1);
		for (int I = 0; I < Count; I++) Copy[size_t(I)] = Row[ptrdiff_t(I) * Step];
		int Last = -1;
		for (int I = 0; I < Count; I++)
		{
			const float Its = Copy[size_t(I)];
			if (Its >= Endless) continue;
			float Meets = -Endless;
			while (Last >= 0)
			{
				const int J = From[size_t(Last)];
				Meets = ((Its - Copy[size_t(J)]) / float(I - J) + float(I + J)) / 2;
				if (Meets > Edge[size_t(Last)]) break;
				Last--;
				Meets = -Endless;
			}
			From[size_t(++Last)] = I;
			Edge[size_t(Last)] = Meets;
		}
		if (Last < 0) return;
		for (int I = 0, K = 0; I < Count; I++)
		{
			while (K < Last && Edge[size_t(K) + 1] < float(I)) K++;
			const float Off = float(I - From[size_t(K)]);
			Row[ptrdiff_t(I) * Step] = Off * Off + Copy[size_t(From[size_t(K)])];
		}
	}

	/** Pixels from each spot to the next one that is ink, or that is not. */
	inline std::vector<float> Nearest(const Ink& From, bool bInk)
	{
		std::vector<float> Out(From.Pixels.size()), Copy, Edge;
		std::vector<int> Places;
		for (size_t I = 0; I < Out.size(); I++) Out[I] = (From.Pixels[I] > 127) == bInk ? 0.f : 1e20f;
		for (int X = 0; X < From.Wide; X++) NearestInRow(&Out[size_t(X)], From.High, From.Wide, Copy, Places, Edge);
		for (int Y = 0; Y < From.High; Y++) NearestInRow(&Out[size_t(Y) * size_t(From.Wide)], From.Wide, 1, Copy, Places, Edge);
		for (float& V : Out) V = std::sqrt(V);
		return Out;
	}

	/** White in the second number of a spot. In seconds after the line has begun. */
	inline constexpr float LatestLetter = 12.8f;

	/** When each spot of the picture begins to burn, 0 to 65535: with the letter that it belongs to, from its left to its right. */
	inline void Times(const Ink& Letters, const Line& Its, std::vector<uint16_t>& Pixels)
	{
		std::vector<LetterAt> Rows; // one for each row, only for its Top and Bottom
		for (const LetterAt& L : Letters.Letters)
			if (std::none_of(Rows.begin(), Rows.end(), [&L](const LetterAt& R) { return std::fabs(R.Top - L.Top) < 1; })) Rows.push_back(L);
		std::vector<std::vector<uint16_t>> Whens;
		for (const LetterAt& R : Rows)
		{
			std::vector<float> When(size_t(Letters.Wide), -1.f);
			for (size_t I = 0; I < Letters.Letters.size(); I++)
			{
				const LetterAt& L = Letters.Letters[I];
				if (std::fabs(R.Top - L.Top) >= 1) continue;
				const bool bBetween = Its.Words[L.From] == ' ' && I + 1 < Letters.Letters.size() && std::fabs(Letters.Letters[I + 1].Top - L.Top) < 1; // a space takes the whole rest between two words, so that the glow of the first one does not end at a sharp edge
				const float From = float(SungAt(Its, L.From, true)), To = std::max(From, float(SungAt(Its, L.To, bBetween)));
				for (int X = std::max(0, int(L.Left)); X < std::min(Letters.Wide, int(std::ceil(L.Right))); X++) When[size_t(X)] = From + (To - From) * std::clamp((float(X) + .5f - L.Left) / std::max(1.f, L.Right - L.Left), 0.f, 1.f);
			}
			float Last = 0;
			for (const float W : When) if (W >= 0) { Last = W; break; } // left of the first letter, as that one
			std::vector<uint16_t> Out;
			for (const float W : When)
			{
				if (W >= 0) Last = W;
				Out.push_back(uint16_t(std::lround(std::clamp(Last / LatestLetter, 0.f, 1.f) * 65535)));
			}
			Whens.push_back(Out);
		}
		if (Whens.empty()) return;
		for (int Y = 0; Y < Letters.High; Y++)
		{
			size_t Best = 0;
			const auto Off = [&](size_t I) { return std::fabs((Rows[I].Top + Rows[I].Bottom) / 2 - float(Y)); };
			for (size_t I = 1; I < Rows.size(); I++) if (Off(I) < Off(Best)) Best = I;
			for (int X = 0; X < Letters.Wide; X++) Pixels[(size_t(Y) * size_t(Letters.Wide) + size_t(X)) * 2 + 1] = Whens[Best][size_t(X)];
		}
	}

	/** Takes a tenth of a second or less, so not on the thread that draws. */
	inline WordPicture PictureOf(const Ink& Letters, const Line& Its, const WordSizes& Sizes)
	{
		WordPicture Out;
		if (Letters.Wide != Sizes.Wide || Letters.High != Sizes.High || Letters.Pixels.size() != size_t(Sizes.Wide) * size_t(Sizes.High)) return Out;
		int Left = Letters.Wide, Right = -1;
		for (int Y = 0; Y < Letters.High; Y++) for (int X = 0; X < Letters.Wide; X++)
		{
			if (Letters.Pixels[size_t(Y) * size_t(Letters.Wide) + size_t(X)] <= 127) continue;
			Left = std::min(Left, X);
			Right = std::max(Right, X);
		}
		if (Right < 0) return Out;
		const std::vector<float> Outside = Nearest(Letters, true), Inside = Nearest(Letters, false);
		Out.Half = float(std::max(Letters.Wide - 2 * Left, 2 * (Right + 1) - Letters.Wide)) / 2 / Sizes.Unit();
		Out.Pixels.resize(Outside.size() * 2);
		for (size_t I = 0; I < Outside.size(); I++) Out.Pixels[I * 2] = uint16_t(std::lround(std::clamp(((Outside[I] - Inside[I]) / Sizes.Unit() - Sizes.Nearest) / Sizes.Far, 0.f, 1.f) * 65535));
		Times(Letters, Its, Out.Pixels);
		return Out;
	}

	/** Empty if there are no words, or the system cannot draw them. */
	inline WordPicture PictureOf(const Line& Its, const WordSizes& Sizes)
	{
		Ink Letters;
		Letters.Wide = Sizes.Wide;
		Letters.High = Sizes.High;
		const int Room = int((Sizes.Across() - .45f) * 2 * Sizes.Unit()), Rows = int(2 * Sizes.Unit());
		return DrawInk(Its.Words, Room, Rows, Letters) ? PictureOf(Letters, Its, Sizes) : WordPicture();
	}
}
