// Prints where the beams of the laser end, for laser.test.ts.
// beams <folder> <seconds> <pattern, by its number> <beams> <spread> <tilt> <speed> <1 for a rainbow> <red> <green> <blue> <how far it had turned, in radians> <rotation> <seconds since then>
// "room" has 64-bit numbers: where the laser stands, the grid of the roof and its corners, the number of blocks, and 18 numbers for each. "heights" has the roof as 32-bit numbers.
// It writes 64-bit numbers for every beam: where it ends, 1 if it lands on something, and red, green and blue.
#include "../Source/StageLight/LaserBeams.h"
#include "room.h"

int main(int Count, char** Words)
{
	if (Count != 15) return 1;
	Folder = Words[1];
	const auto Number = [&](int I) { return std::atof(Words[I]); };
	Stage::LaserSettings L;
	L.Pattern = Stage::LaserPattern(int(Number(3)));
	L.Beams = Number(4);
	L.Spread = Number(5);
	L.Tilt = Number(6);
	L.Speed = Number(7);
	L.bRainbow = Number(8) > 0;
	for (int I = 0; I < 3; I++) L.Colour[I] = float(Number(9 + I));
	for (const Stage::LaserBeam& B : Stage::BeamsNow(L, Number(2), Stage::TurnFurther(Number(12), Number(13), Number(14)), ReadRoom()))
	{
		const double Out[] = {B.End[0], B.End[1], B.End[2], B.bStops ? 1. : 0., B.Colour[0], B.Colour[1], B.Colour[2]};
		std::fwrite(Out, sizeof(double), 7, stdout);
	}
	return 0;
}
