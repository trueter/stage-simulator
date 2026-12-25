// Draws the picture of plan mode, without its words: faces in pale colours, edges that hide behind them, and what lies over them.
// It works on the processor, in stripes that can be done at the same time. The picture changes only when somebody moves it, so the graphics chip has nothing to do meanwhile.
#pragma once

#include "PlanNotes.h"

namespace Stage::Plan
{
	class Painter
	{
	public:
		/** Scale: pixels of the picture for each unit of the look. */
		Painter(const Drawing& About, const Look& L, const Notes& Over, double Scale, int InWide, int InHigh);

		/** Paints the rows from First up to, but not including, End. Pixels is the whole picture, blue in the lowest byte. */
		void Paint(int First, int End, uint32_t* Pixels) const;

	private:
		struct Corner
		{
			double X, Y, Z; // Z: how far away, in metres. In perspective -1 / metres, because that is what changes evenly on the screen
		};
		struct Face
		{
			Corner A, B, C;
			double Top, Bottom;
			double Dx, Dy, Z0; // its depth is Z0 + Dx * x + Dy * y
			uint32_t Color;
		};
		struct Edge
		{
			Corner A, B;
			double Half, Opacity;
			uint32_t Color;
			double Start = 0, Long = 0, Dash = 0, Gap = 0; // all measured along the line, in metres or in pixels
			bool bPerspective = false;
		};
		struct Board
		{
			double X, Y, Cos, Sin, Wide, High, Opacity;
			uint32_t Color;
		};
		void Add(const std::vector<Vec>& Points, uint32_t Color, double Width, double Dash, const Look& L);
		void Add(const Vec& A, const Vec& B, const Vec& C, uint32_t Color, const Look& L);
		void Add(const Stroke& S);
		Corner Place(const Vec& P, const Look& L) const;
		void Draw(const Edge& E, int First, int End, uint32_t* Pixels, const float* Depth) const;
		void Draw(const Board& B, int First, int End, uint32_t* Pixels) const;

		double Scale;
		int Wide, High;
		std::vector<Face> Faces;
		std::vector<Edge> Edges, Under, Over;
		std::vector<Board> Boards;
	};
}
