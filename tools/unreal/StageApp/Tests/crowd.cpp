// Lets the people of the app walk and dance without Unreal, for crowd.test.ts.
// crowd <folder> reads "solid" and "plan", see crowd-plan.h.
// On its input a line for each frame: seconds, beats, hour, amount, x, y and z of the camera, and 1 to write what came out: how many there are, and all cells, as 32-bit numbers.
#include "crowd-plan.h"

int main(int Count, char** Words)
{
	if (Count != 2) return 1;
	Stage::Crowd Crowd(ReadCrowdPlan(Words[1]));
	double Dt, Beat, Hour, Amount, X, Y, Z;
	int Wanted;
	while (std::scanf("%lf %lf %lf %lf %lf %lf %lf %d", &Dt, &Beat, &Hour, &Amount, &X, &Y, &Z, &Wanted) == 8)
	{
		Crowd.Update(Dt, Beat, Hour, Amount, X, Y, Z);
		if (!Wanted) continue;
		const float Out = float(Crowd.Number());
		std::fwrite(&Out, sizeof(Out), 1, stdout);
		std::fwrite(Crowd.Cells().data(), sizeof(float), Crowd.Cells().size(), stdout);
	}
	return 0;
}
