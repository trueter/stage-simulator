#include "PlanBoard.h"

#include <algorithm>
#include <cmath>
#include <locale>
#include <sstream>

namespace Stage::Plan
{
	void Board::Changed()
	{
		bFresh = bMarked = false;
		Changes++;
	}

	void Board::Go(Sheet To)
	{
		if (Open == To) return;
		Open = To;
		const Reading* R = Picked();
		if (R && !R->At[size_t(To)].bThere) Chosen.clear();
		Ruler.Leave();
		Changed();
	}

	void Board::Show(bool bIt)
	{
		if (bIt == bWiring || !HasWiring()) return;
		std::swap(About, Other); // everything else holds on to About itself
		bWiring = bIt;
		Chosen.clear();
		bDown = false;
		Ruler.Restart();
		Ruler.Leave();
		Changed();
	}

	bool Board::Reach(const std::string& Code)
	{
		if (About.Find(Code)) return true;
		if (!Other.Find(Code)) return false;
		Show(!bWiring);
		return true;
	}

	void Board::GoTo(const Stand& Place)
	{
		Go(Sheet::Solid);
		Eye.GoTo(Place);
		Changed();
	}

	void Board::Resize(double InWide, double InHigh, const std::vector<Room>& Taken, const Room& InWindow)
	{
		const auto IsSame = [](const Room& A, const Room& B) { return A.Left == B.Left && A.Top == B.Top && A.Right == B.Right && A.Bottom == B.Bottom; };
		if (Wide == InWide && High == InHigh && IsSame(Window, InWindow) && std::equal(Busy.begin(), Busy.end(), Taken.begin(), Taken.end(), IsSame)) return;
		Wide = InWide;
		High = InHigh;
		Busy = Taken;
		Window = InWindow;
		Eye.Resize(Wide, High, Window);
		Changed();
	}

	void Board::Write(Letters In)
	{
		Width = std::move(In);
		Changed();
	}

	// ---- The hand ----
	void Board::Down(const Spot& At, bool bIsMain)
	{
		bDown = true;
		bMain = bIsMain;
		Last = At;
		Moved = 0;
	}

	void Board::Grab(const Spot& At, bool bIsMain)
	{
		Down(At, bIsMain);
		Moved = Slack;
	}

	void Board::Move(const Spot& At, bool bAlt, bool bShift)
	{
		if (!bDown)
		{
			if (!Ruler.IsOn()) return;
			Target Hit;
			const bool bLabel = !Ruler.HasBegun() && !Ruler.Is(Plan::Hold::Free) && !Ruler.Is(Plan::Hold::Line) && Over().Hit(At, true, Hit);
			Ruler.Point(At, bAlt, bShift);
			if (bLabel) Ruler.Leave();
			bMarked = false;
			return;
		}
		const double Dx = At.X - Last.X, Dy = At.Y - Last.Y;
		Moved += std::fabs(Dx) + std::fabs(Dy);
		Last = At;
		if (Moved < Slack) return;
		Ruler.Leave();
		if (Open == Sheet::Solid && bMain) Eye.Turn(Dx, Dy);
		else Eye.Move(Open, Dx, Dy);
		Changed();
	}

	void Board::Up(const Spot& At, bool bAlt, bool bShift)
	{
		if (!bDown) return;
		bDown = false;
		if (Moved >= Slack || !bMain) return;
		Target Hit;
		const bool bHit = Over().Hit(At, Ruler.IsOn(), Hit);
		if (bHit && Hit.bCross && !Ruler.HasBegun())
		{
			Remove(Hit.Own);
			return;
		}
		const bool bLabel = bHit && !Ruler.HasBegun() && !Ruler.Is(Plan::Hold::Free) && !Ruler.Is(Plan::Hold::Line) && !bAlt && !bShift;
		bool bNew = false;
		if (Ruler.IsOn() && !bLabel)
		{
			AtPointer(); // so that it knows the view
			Ruler.Click(At, bAlt, bShift, bNew);
			bMarked = false;
			if (bNew)
			{
				Kept++;
				Changed();
			}
			if (!Chosen.empty()) Pick("");
			return;
		}
		Pick(bHit ? Hit.Code : "");
	}

	void Board::Leave()
	{
		Ruler.Leave();
		bMarked = false;
	}

	void Board::Zoom(double By, const Spot& Round)
	{
		Eye.Zoom(Open, By, Round);
		Changed();
	}

	void Board::Fit()
	{
		Eye.Fit(Open);
		Changed();
	}

	// ---- Measuring by hand ----
	void Board::TurnOn(bool bIt)
	{
		Ruler.TurnOn(bIt);
		bMarked = false;
	}

	void Board::Hold(Plan::Hold K, bool bIsDown)
	{
		if (bIsDown && !Ruler.IsOn()) return;
		AtPointer(); // so that it knows what the pointer is on
		Ruler.Press(K, bIsDown);
		bMarked = false;
	}

	void Board::Stick(Plan::Hold K)
	{
		Ruler.Stick(K);
		bMarked = false;
	}

	bool Board::Restart()
	{
		bMarked = false;
		return Ruler.Restart();
	}

	void Board::Undo()
	{
		if (Ruler.HasBegun())
		{
			Restart();
			return;
		}
		if (Ruler.Made().empty()) return;
		Ruler.RemoveLast();
		Kept++;
		Changed();
	}

	void Board::Clear()
	{
		Ruler.Clear();
		Kept++;
		Changed();
	}

	int Board::Measure(Sheet Where, const Vec& A, Vec B)
	{
		if (Where == Sheet::Plan) B.Y = A.Y;
		if (Where == Sheet::Front) B.Z = A.Z;
		if (Where == Sheet::Side) B.X = A.X;
		Ruler.Add(Where, A, B);
		Kept++;
		Changed();
		return Ruler.Made().back().Id;
	}

	bool Board::Remove(int Id)
	{
		const size_t Before = Ruler.Made().size();
		Ruler.Remove(Id);
		if (Ruler.Made().size() == Before) return false;
		Kept++;
		Changed();
		return true;
	}

	// ---- One measurement, and what people found on site ----
	void Board::Pick(const std::string& Code)
	{
		if (Chosen == Code) return;
		Chosen = Code;
		if (const Reading* R = Picked(); R && !R->At[size_t(Open)].bThere)
			for (int I = 0; I < Sheets; I++)
				if (R->At[size_t(I)].bThere)
				{
					Go(Sheet(I));
					break;
				}
		Changed();
	}

	double Board::Fixed(const std::string& Code) const
	{
		const auto Found = Sizes.find(Code);
		return Found == Sizes.end() ? 0 : Found->second;
	}

	void Board::Fix(const std::string& Code, const std::string& Typed)
	{
		std::string Text = Typed;
		std::replace(Text.begin(), Text.end(), ',', '.');
		std::istringstream In(Text);
		In.imbue(std::locale::classic());
		double V = 0;
		In >> V;
		if (V > 0 && V < 100) Sizes[Code] = V;
		else Sizes.erase(Code);
		Kept++;
		Changed();
	}

	size_t Board::Fixes() const
	{
		return size_t(std::count_if(About.Readings.begin(), About.Readings.end(), [this](const Reading& R) { return Fixed(R.Code) > 0; }));
	}

	std::string Board::Letter() const
	{
		std::string Out = "Corrections to the " + About.Title + " " + About.Called + " of " + About.Date;
		for (const Reading& R : About.Readings)
		{
			const double V = Fixed(R.Code);
			if (V <= 0) continue;
			Out += "\n" + R.Code + " (" + R.Part + ": " + Small(R.Name) + ") is " + Metres(V) + " m. The drawing says " + R.Text + " m.";
		}
		return Out;
	}

	// ---- To keep for the next time ----
	std::string Board::Keep() const
	{
		std::ostringstream Out;
		Out.imbue(std::locale::classic());
		Out.precision(9);
		for (const auto& [Code, V] : Sizes) Out << "fix " << Code << ' ' << V << '\n';
		for (const Measured& M : Ruler.Made()) Out << "measured " << NameOf(M.On) << ' ' << M.A.X << ' ' << M.A.Y << ' ' << M.A.Z << ' ' << M.B.X << ' ' << M.B.Y << ' ' << M.B.Z << '\n';
		if (!bHelp) Out << "help no\n";
		return Out.str();
	}

	void Board::Restore(const std::string& Text)
	{
		std::istringstream All(Text);
		for (std::string Line; std::getline(All, Line);)
		{
			std::istringstream In(Line);
			In.imbue(std::locale::classic());
			std::string Is, Id;
			In >> Is >> Id;
			double V = 0;
			Sheet S = Sheet::Plan;
			Vec A, B;
			if (Is == "fix" && In >> V && V > 0 && (About.Find(Id) || Other.Find(Id))) Sizes[Id] = V; // a measurement that neither drawing has any more is dropped
			else if (Is == "measured" && SheetOf(Id, S) && In >> A.X >> A.Y >> A.Z >> B.X >> B.Y >> B.Z) Ruler.Add(S, A, B);
			else if (Is == "help") bHelp = Id != "no";
		}
		Changed();
	}

	// ---- To draw ----
	const Look& Board::Seen()
	{
		if (!bFresh)
		{
			bFresh = true;
			Now = Eye.Seen(Open);
			Labels = Annotate(About, Now, Ruler.Made(), Sizes, Chosen, Busy, Width ? Width : [](const std::string& W, bool) { return double(W.size()) * 7; });
			Ruler.Seen(Now);
		}
		return Now;
	}

	const Notes& Board::Over()
	{
		Seen();
		return Labels;
	}

	const Marks& Board::AtPointer()
	{
		Seen();
		if (!bMarked)
		{
			bMarked = true;
			Pointer = Ruler.Show();
		}
		return Pointer;
	}

	double Board::Bar()
	{
		const double K = Seen().K;
		if (Now.bPerspective) return 0;
		for (const double M : {1., 2., 5.})
			if (M * K > 44) return M;
		return 10;
	}
}
