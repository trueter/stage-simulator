// Words as a picture for the fire: it says how far each spot is from the next letter, as the picture of the symbols does (fire-shapes.ts), and when that letter is sung.
// Mac/WordPicture.mm and Windows/WordPicture.cpp draw the letters as from a hand, with a font that comes with the app and knows Latin and Thai. Linux cannot yet. The fonts of the system help out for every other writing. Writing.h says when the pen is where. Knows nothing about Unreal, so Tests/words.cpp can check it without.
#pragma once

#include "Lyrics.h"
#include "Writing.h"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

namespace Stage
{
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

	/** Draws words in the middle of a picture, in one or two rows, as large as fits into Room pixels across and Rows pixels up, and says where each letter stands. False if the system cannot. Words: UTF-8. Font: the bytes of a font with letters as from a hand. If it lacks one of them, the font of the system takes its place. */
	bool DrawInk(const std::string& Words, int Room, int Rows, const std::string& Font, Ink& Out);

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

	/** The square of how far each spot of a row is from the next one that has a number, on top of that number. Which: which one that is. By Felzenszwalb and Huttenlocher, "Distance Transforms of Sampled Functions". */
	inline void NearestInRow(float* Row, int Count, int Step, std::vector<float>& Copy, std::vector<int>& From, std::vector<float>& Edge, std::vector<int>* Which = nullptr)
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
			if (Which) (*Which)[size_t(I)] = From[size_t(K)];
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

	/** When each spot of the picture begins to burn, 0 to 65535: when it is written, or what is written next to it. Half as fine as the letters, which nobody can see. */
	inline void Times(const Ink& Letters, const Line& Its, std::vector<uint16_t>& Pixels)
	{
		const int Wide = Letters.Wide / 2, High = Letters.High / 2;
		Pen::Sheet On(Wide, High);
		for (int Y = 0; Y < High; Y++) for (int X = 0; X < Wide; X++)
		{
			const size_t At = size_t(Y * 2) * size_t(Letters.Wide) + size_t(X * 2);
			On.At(X, Y) = Letters.Pixels[At] + Letters.Pixels[At + 1] + Letters.Pixels[At + size_t(Letters.Wide)] + Letters.Pixels[At + size_t(Letters.Wide) + 1] > 2 * 255;
		}
		std::vector<float> When = WrittenAt(On, Letters.Letters, Its, 2);
		std::vector<float> Far(When.size()), Copy, Edge;
		std::vector<int> Places, Row(When.size()), One(size_t(std::max(Wide, High)));
		for (size_t I = 0; I < Far.size(); I++) Far[I] = When[I] >= 0 ? 0.f : 1e20f;
		for (int X = 0; X < Wide; X++)
		{
			std::fill(One.begin(), One.end(), 0);
			NearestInRow(&Far[size_t(X)], High, Wide, Copy, Places, Edge, &One);
			for (int Y = 0; Y < High; Y++) Row[size_t(Y) * size_t(Wide) + size_t(X)] = One[size_t(Y)];
		}
		for (int Y = 0; Y < High; Y++)
		{
			std::fill(One.begin(), One.end(), 0);
			NearestInRow(&Far[size_t(Y) * size_t(Wide)], Wide, 1, Copy, Places, Edge, &One);
			for (int X = 0; X < Wide; X++)
			{
				const size_t From = size_t(One[size_t(X)]);
				const float Moment = When[size_t(Row[size_t(Y) * size_t(Wide) + From]) * size_t(Wide) + From];
				const uint16_t White = uint16_t(std::lround(std::clamp(Moment / LatestLetter, 0.f, 1.f) * 65535));
				for (int K = 0; K < 4; K++) Pixels[(size_t(Y * 2 + K / 2) * size_t(Letters.Wide) + size_t(X * 2 + K % 2)) * 2 + 1] = White;
			}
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
	inline WordPicture PictureOf(const Line& Its, const WordSizes& Sizes, const std::string& Font)
	{
		Ink Letters;
		Letters.Wide = Sizes.Wide;
		Letters.High = Sizes.High;
		const int Room = int((Sizes.Across() - .45f) * 2 * Sizes.Unit()), Rows = int(2 * Sizes.Unit());
		return DrawInk(Its.Words, Room, Rows, Font, Letters) ? PictureOf(Letters, Its, Sizes) : WordPicture();
	}
}
