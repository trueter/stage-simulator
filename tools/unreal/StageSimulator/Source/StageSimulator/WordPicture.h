// Words as a picture for the fire: it says how far each spot is from the next letter, as the picture of the symbols does (fire-shapes.ts).
// Mac/WordPicture.mm and Windows/WordPicture.cpp draw the letters with the fonts of the system, so that every writing works, Thai and Japanese too. Knows nothing about Unreal, so Tests/words.cpp can check it without.
#pragma once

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
	};

	/** Draws words in the middle of a picture, in one or two rows, as large as fits into Room pixels across and Rows pixels up. False if the system cannot. Words: UTF-8. */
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
		std::vector<uint8_t> Pixels; // Wide x High. Empty if there is nothing to see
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

	/** Takes a tenth of a second or less, so not on the thread that draws. */
	inline WordPicture PictureOf(const Ink& Letters, const WordSizes& Sizes)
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
		Out.Pixels.resize(Outside.size());
		for (size_t I = 0; I < Outside.size(); I++) Out.Pixels[I] = uint8_t(std::lround(std::clamp(((Outside[I] - Inside[I]) / Sizes.Unit() - Sizes.Nearest) / Sizes.Far, 0.f, 1.f) * 255));
		return Out;
	}

	/** Empty if there are no words, or the system cannot draw them. */
	inline WordPicture PictureOf(const std::string& Words, const WordSizes& Sizes)
	{
		Ink Letters;
		Letters.Wide = Sizes.Wide;
		Letters.High = Sizes.High;
		const int Room = int((Sizes.Across() - .45f) * 2 * Sizes.Unit()), Rows = int(2 * Sizes.Unit());
		return DrawInk(Words, Room, Rows, Letters) ? PictureOf(Letters, Sizes) : WordPicture();
	}
}
