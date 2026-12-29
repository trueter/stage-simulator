// Runs plan mode without Unreal: plan <plan.txt> [wiring.txt]   Reads orders, one a line, and prints what came of them. plan.test.ts uses it.
#include "plain-output.h"
#include <cstdio>
#include <fstream>
#include <iostream>
#include <sstream>

#include "../Source/StageSimulator/Plan/PlanBoard.h"
#include "../Source/StageSimulator/Plan/PlanPainter.h"

using namespace Stage::Plan;

int main(int Count, char** Values)
{
	std::ifstream File(Count > 1 ? Values[1] : "");
	std::stringstream Text;
	Text << File.rdbuf();
	Board Plan;
	if (!Plan.Load(Text.str())) return std::puts("The drawing cannot be read"), 1;
	const auto AddWiring = [Count, Values](Board& To)
	{
		if (Count < 3) return true;
		std::ifstream Second(Values[2]);
		std::stringstream Words;
		Words << Second.rdbuf();
		return To.LoadWiring(Words.str());
	};
	if (!AddWiring(Plan)) return std::puts("The wiring cannot be read"), 1;
	double Wide = 1, High = 1, Scale = 1;
	std::vector<Room> Taken;
	std::optional<Room> Window;
	for (std::string Line; std::getline(std::cin, Line);)
	{
		std::istringstream In(Line);
		std::string Order, Name;
		In >> Order;
		Spot P, Q;
		bool bAlt = false, bShift = false;
		if (Order == "size")
		{
			In >> Wide >> High >> Scale;
			Taken.clear();
			for (Room R; In >> R.Left >> R.Top >> R.Right >> R.Bottom;) Taken.push_back(R);
			Plan.Resize(Wide, High, Taken, Window ? *Window : Room{0, 0, Wide, High});
		}
		else if (Order == "window") // the drawing is only a part of the app's window
		{
			Room W;
			In >> W.Left >> W.Top >> W.Right >> W.Bottom;
			Window = W;
			Plan.Resize(Wide, High, Taken, W);
		}
		else if (Order == "stage") // opens as the camera of the stage sees it
		{
			Stand S;
			In >> S.At.X >> S.At.Y >> S.At.Z >> S.Target.X >> S.Target.Y >> S.Target.Z >> S.Fov >> S.bHigh >> S.Home.X >> S.Home.Y >> S.Home.Z;
			Plan.GoTo(S);
		}
		else if (Order == "standing")
		{
			const std::optional<Stand> S = Plan.Standing();
			if (S) std::printf("%.4f %.4f %.4f %.4f %.4f %.4f %.4f\n", S->At.X, S->At.Y, S->At.Z, S->Target.X, S->Target.Y, S->Target.Z, S->Fov);
			else std::puts("nowhere");
		}
		else if (Order == "sheet")
		{
			Sheet S;
			In >> Name;
			if (!SheetOf(Name, S)) return 1;
			Plan.Go(S);
		}
		else if (Order == "move" && In >> P.X >> P.Y >> bAlt >> bShift)
		{
			Plan.Move(P, bAlt, bShift);
			const Marks& M = Plan.AtPointer();
			std::string Out = M.bTip ? M.Large : "nothing";
			for (const std::string& S : M.Small) Out += "|" + S;
			std::printf("%s|%.2f %.2f\n", Out.c_str(), M.At.X, M.At.Y);
		}
		else if (Order == "click" && In >> P.X >> P.Y >> bAlt >> bShift)
		{
			Plan.Move(P, bAlt, bShift);
			Plan.Down(P, true);
			Plan.Up(P, bAlt, bShift);
			std::printf("%s|%s\n", Plan.Tool().Say().c_str(), Plan.Picked() ? Plan.Picked()->Code.c_str() : "");
		}
		else if (Order == "drag" && In >> P.X >> P.Y >> Q.X >> Q.Y)
		{
			Plan.Down(P, true);
			Plan.Move(Q, false, false);
			Plan.Up(Q, false, false);
		}
		else if (Order == "grab" && In >> P.X >> P.Y >> bShift) Plan.Grab(P, !bShift); // a hand that comes from the stage with the button down
		else if (Order == "hand" && In >> P.X >> P.Y) Plan.Move(P, false, false);
		else if (Order == "let" && In >> P.X >> P.Y)
		{
			Plan.Up(P, false, false);
			std::printf("%s|%s\n", Plan.HasGone() ? "gone" : "still there", Plan.Picked() ? Plan.Picked()->Code.c_str() : "");
		}
		else if (Order == "zoom" && In >> Scale >> P.X >> P.Y) Plan.Zoom(Scale, P);
		else if (Order == "fit") Plan.Fit();
		else if (Order == "undo") Plan.Undo();
		else if (Order == "tool") Plan.TurnOn(!Plan.Tool().IsOn());
		else if (Order == "pick")
		{
			In >> Name;
			Plan.Pick(Name);
			std::printf("%s\n", NameOf(Plan.On()));
		}
		else if (Order == "fix")
		{
			std::string Size;
			In >> Name >> Size;
			Plan.Fix(Name, Size);
		}
		else if (Order == "measure") // as an agent does
		{
			Sheet S = Sheet::Plan;
			Vec A, B;
			In >> Name >> A.X >> A.Y >> A.Z >> B.X >> B.Y >> B.Z;
			if (!SheetOf(Name, S)) return 1;
			std::printf("%d\n", Plan.Measure(S, A, B));
		}
		else if (Order == "remove")
		{
			int Id = 0;
			In >> Id;
			std::printf("%s\n", Plan.Remove(Id) ? "removed" : "not there");
		}
		else if (Order == "wiring")
		{
			bool bIt = false;
			In >> bIt;
			Plan.Show(bIt);
			std::printf("%s, %s, %zu\n", Plan.IsWiring() ? "wiring" : "stage", Plan.Get().Called.c_str(), Plan.Fixes());
		}
		else if (Order == "task") std::printf("%s\n", Plan.Get().Task.c_str());
		else if (Order == "letter") std::printf("%s\n\n", Plan.Letter().c_str());
		else if (Order == "keep") std::printf("%s\n", Plan.Keep().c_str());
		else if (Order == "again") // as if the app had been closed and opened
		{
			const std::string Kept = Plan.Keep();
			Board Other;
			if (!Other.Load(Text.str()) || !AddWiring(Other)) return 1;
			Other.Restore(Kept);
			std::printf("%s\n", Other.Keep() == Kept ? "same" : "different");
		}
		else if (Order == "screen")
		{
			Vec V;
			In >> V.X >> V.Y >> V.Z;
			const Spot S = Plan.Seen().ToScreen(V);
			std::printf("%.4f %.4f\n", S.X, S.Y);
		}
		else if (Order == "labels")
		{
			for (const Label& L : Plan.Over().Labels) std::printf("%s|%s|%.2f|%.2f|%.4f|%06x|%.2f|%.2f|%d\n", L.Code.c_str(), L.Words.c_str(), L.At.X, L.At.Y, L.Angle, L.Color, L.CodeAt, L.WordsAt, L.bHalo);
			std::printf("%d without room, a bar of %g m\n\n", Plan.Over().Hidden, Plan.Bar());
		}
		else if (Order == "paint")
		{
			std::string Bare; // without the measurements
			In >> Name >> Scale >> Bare;
			const int W = int(Wide * Scale + .5), H = int(High * Scale + .5);
			std::vector<uint32_t> Pixels(size_t(W) * size_t(H));
			const Painter All(Plan.Get(), Plan.Seen(), Bare.empty() ? Plan.Over() : Notes(), Scale, W, H);
			for (int Y = 0; Y < H; Y += 64) All.Paint(Y, Y + 64, Pixels.data()); // in stripes, as the app does
			std::ofstream Out(Name, std::ios::binary);
			Out << "P6 " << W << ' ' << H << " 255\n";
			for (const uint32_t C : Pixels) Out << char(C >> 16) << char(C >> 8) << char(C);
		}
		else return std::printf("Unknown order: %s\n", Line.c_str()), 1;
		std::fflush(stdout);
	}
}
