#include "LedGrid.h"

#include <algorithm>
#include <cmath>

Stage::Grid Stage::MakeGrid(const std::vector<GridLight>& Lights, double Cell)
{
	Grid Out;
	Out.Cell = Cell;
	for (int A = 0; A < 3; A++)
	{
		double From = 0, To = 0;
		for (size_t I = 0; I < Lights.size(); I++)
		{
			const double Low = Lights[I].At[A] - Lights[I].Reach, High = Lights[I].At[A] + Lights[I].Reach;
			From = I ? std::min(From, Low) : Low;
			To = I ? std::max(To, High) : High;
		}
		Out.Corner[A] = From;
		Out.Count[A] = std::max(1, int(std::ceil((To - From) / Cell)));
	}

	const size_t All = size_t(Out.Count[0]) * Out.Count[1] * Out.Count[2];
	Out.Cells.resize(All + 1);
	size_t Here = 0;
	for (int Z = 0; Z < Out.Count[2]; Z++)
		for (int Y = 0; Y < Out.Count[1]; Y++)
			for (int X = 0; X < Out.Count[0]; X++, Here++)
			{
				Out.Cells[Here] = uint32_t(Out.Cells.size());
				const int At[3] = {X, Y, Z};
				for (size_t I = 0; I < Lights.size(); I++)
				{
					double Away = 0; // square of the way from the light to the nearest point of the cell
					for (int A = 0; A < 3; A++)
					{
						const double Low = Out.Corner[A] + At[A] * Cell, Way = std::max({Low - Lights[I].At[A], Lights[I].At[A] - Low - Cell, 0.0});
						Away += Way * Way;
					}
					if (Away < Lights[I].Reach * Lights[I].Reach) Out.Cells.push_back(uint32_t(I));
				}
			}
	Out.Cells[All] = uint32_t(Out.Cells.size());
	return Out;
}
