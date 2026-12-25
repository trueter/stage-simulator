#include "PlanMeasure.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <unordered_map>

namespace Stage::Plan
{
	static constexpr double Catch = 13, GroundEnds = 40; // pixels to catch a point; metres of ground
	static constexpr uint32_t Blue = 0x0a55c4;

	double GridStep(double K)
	{
		for (const double S : {.05, .1, .25, .5, 1., 5.})
			if (S * K >= 16) return S;
		return 5;
	}

	static Vec Unit(const Vec& V) { return V * (1 / std::sqrt(Dot(V, V))); }

	std::array<Vec, 2> FaceAxes(const Vec& Normal)
	{
		if (std::fabs(Normal.Y) > .999) return {Vec{1, 0, 0}, Vec{0, 0, 1}};
		const Vec Across = Unit(Cross({0, 1, 0}, Normal));
		return {Across, Unit(Cross(Normal, Across))};
	}

	Vec OnGrid(const Vec& P, const std::array<Vec, 2>& Axes, double Step)
	{
		Vec Out = P;
		for (const Vec& D : Axes) Out = Out + D * (std::floor(Dot(P, D) / Step + .5) * Step - Dot(P, D));
		return Out;
	}

	Vec Straight(const Vec& From, const Vec& To, const std::array<Vec, 2>& Axes)
	{
		const double X = Dot(To - From, Axes[0]), Y = Dot(To - From, Axes[1]);
		return std::fabs(X) >= std::fabs(Y) ? From + Axes[0] * X : From + Axes[1] * Y;
	}

	std::optional<double> HeightAt(const Vec& Foot, const Spot& At, const Look& L)
	{
		// So many pixels above the middle, in metres. In perspective that is for a metre in front of the eye
		const double V = (L.Middle.Y - At.Y) / L.K, Above = Dot(Foot - L.Eye, L.Up);
		if (L.Up.Y < .2) return {};
		if (!L.bPerspective) return std::max(0., Foot.Y + (V - Above) / L.Up.Y);
		const double Gain = L.Up.Y - V * L.Ahead.Y; // going up also comes nearer, or goes away
		if (Gain < .1) return {};
		return std::max(0., Foot.Y + (V * L.Depth(Foot) - Above) / Gain);
	}

	void Measuring::Remove(int Id)
	{
		List.erase(std::remove_if(List.begin(), List.end(), [Id](const Measured& M) { return M.Id == Id; }), List.end());
	}

	void Measuring::RemoveLast()
	{
		if (!List.empty()) List.pop_back();
	}

	bool Measuring::Restart()
	{
		const bool bHad = Start || Foot;
		Start.reset();
		Foot.reset();
		if (Held[size_t(Hold::Line)] && Aimed) Foot = Aimed->P;
		return bHad;
	}

	void Measuring::TurnOn(bool bIt)
	{
		bOn = bIt;
		Restart();
		if (bOn) return;
		Stuck = {};
		Pointer.reset();
	}

	void Measuring::Press(Hold K, bool bDown)
	{
		if (Held[size_t(K)] == bDown) return;
		if (K == Hold::Line && !Stuck[size_t(K)])
		{
			Foot.reset();
			if (bDown && Aimed) Foot = Aimed->P;
		}
		Held[size_t(K)] = bDown;
	}

	void Measuring::Stick(Hold K)
	{
		Stuck[size_t(K)] = !Stuck[size_t(K)];
		if (K == Hold::Line) Foot.reset();
	}

	void Measuring::Seen(const Look& L)
	{
		if (Now && Now->On != L.On)
		{
			Restart();
			Foot.reset();
		}
		Now = L;
		bLaid = false;
	}

	// ---- From the screen to the stage ----
	/** What a look along this way meets first. */
	std::optional<Measuring::Touch> Measuring::Cast(const Ray& Along) const
	{
		std::optional<Touch> Best;
		const double Least = Now->bPerspective ? Look::Closest : 0;
		for (const Body& B : About.Bodies)
		{
			if (!Drawing::Shows(B, Now->On)) continue;
			for (size_t I = 0; I < B.Faces.size(); I += 3)
			{
				const Vec &A = B.Faces[I], E1 = B.Faces[I + 1] - A, E2 = B.Faces[I + 2] - A, Side = Cross(Along.Way, E2);
				const double Area = Dot(E1, Side); // of the face as it is seen, twice
				if (std::fabs(Area) < 1e-12) continue;
				const Vec To = Along.From - A;
				const double Kb = Dot(To, Side) / Area; // how much of its second corner is in this point
				if (Kb < 0 || Kb > 1) continue;
				const Vec Turned = Cross(To, E1);
				const double Kc = Dot(Along.Way, Turned) / Area;
				if (Kc < 0 || Kb + Kc > 1) continue;
				const double Far = Dot(E2, Turned) / Area;
				if (Far < Least || (Best && Best->Far <= Far)) continue;
				Best = Touch{Far, Unit(Cross(E1, E2))};
			}
		}
		return Best;
	}

	/** The stage's points as they lie on the screen. Of several in one place, the one in front counts. */
	void Measuring::LayOut()
	{
		Points.clear();
		bLaid = true;
		std::unordered_map<int64_t, size_t> There;
		const auto Put = [&](const Vec& P, Snap Is)
		{
			if (!Now->Shows(P)) return;
			const Spot S = Now->ToScreen(P);
			if (S.X < -Catch || S.Y < -Catch || S.X > Now->Wide + Catch || S.Y > Now->High + Catch) return;
			const SnapPoint New = {P, Is, S.X, S.Y, Now->Depth(P), Is == Snap::Mark ? 1 : -1};
			const auto [Found, bNew] = There.try_emplace(int64_t(std::floor(S.X + .5)) * 100000 + int64_t(std::floor(S.Y + .5)), Points.size());
			if (bNew)
			{
				Points.push_back(New);
				return;
			}
			SnapPoint& Old = Points[Found->second];
			if (Is == Snap::Mark ? Old.Is != Snap::Mark || New.Depth < Old.Depth : Old.Is != Snap::Mark && New.Depth < Old.Depth) Old = New;
		};
		const auto PutAll = [&](const std::vector<Vec>& Ends)
		{
			for (size_t I = 0; I < Ends.size(); I += 2)
			{
				Put(Ends[I], Snap::Corner);
				Put(Ends[I + 1], Snap::Corner);
				if (Distance(Ends[I], Ends[I + 1]) > .3) Put((Ends[I] + Ends[I + 1]) * .5, Snap::Middle);
			}
		};
		for (const Body& B : About.Bodies)
			if (Drawing::Shows(B, Now->On)) PutAll(B.Edges);
		for (const Lines& L : About.Wires)
			if (L.bSnaps && L.On[size_t(Now->On)]) PutAll(L.Points);
		for (const Reading& R : About.Readings)
		{
			const Span& S = R.At[size_t(Now->On)];
			if (!S.bThere) continue;
			Put(S.A, Snap::Mark);
			Put(S.B, Snap::Mark);
		}
	}

	bool Measuring::InSight(SnapPoint& S) const
	{
		if (S.Shown < 0)
		{
			const Ray Along = Now->Through({S.X, S.Y});
			const std::optional<Touch> Before = Cast(Along);
			S.Shown = !Before || Before->Far >= Dot(S.P - Along.From, Now->Ahead) - .03;
		}
		return S.Shown > 0;
	}

	/** Plan, front and side measure on the paper, as builders do. */
	Vec Measuring::Flat(const Vec& P) const
	{
		return Now->On == Sheet::Solid ? P : Now->Right * Dot(P, Now->Right) + Now->Up * Dot(P, Now->Up);
	}

	std::optional<Measuring::Aim> Measuring::Closest(const Spot& At)
	{
		if (Start && Now->Shows(*Start))
		{
			const Spot S = Now->ToScreen(*Start);
			if (std::hypot(S.X - At.X, S.Y - At.Y) < Catch) return Aim{*Start, Snap::Mark, {}, {}};
		}
		if (!bLaid) LayOut();
		std::vector<std::pair<double, SnapPoint*>> Near;
		for (SnapPoint& S : Points)
		{
			const double Far = std::hypot(S.X - At.X, S.Y - At.Y) + (S.Is == Snap::Middle ? 3 : S.Is == Snap::Mark ? -6 : 0);
			if (Far < Catch) Near.push_back({Far, &S});
		}
		std::stable_sort(Near.begin(), Near.end(), [](const auto& A, const auto& B) { return A.first < B.first; });
		for (const auto& N : Near)
			if (InSight(*N.second)) return Aim{Flat(N.second->P), N.second->Is, {}, {}};
		return {};
	}

	std::optional<Measuring::Aim> Measuring::Find(const Spot& At)
	{
		const Look& L = *Now;
		const Ray Along = L.Through(At);
		const bool bFree = Is(Hold::Free), bLine = Is(Hold::Line);
		const std::optional<Aim> Near = bFree ? std::nullopt : Closest(At);
		if (L.On != Sheet::Solid)
		{
			const Vec Here = Flat(Along.From);
			const std::array<Vec, 2> Grid = {L.Right, L.Up};
			Aim A;
			if (Near) A = *Near;
			else if (bFree) A = {Here, Snap::Free, {}, {}};
			else A = {OnGrid(Here, Grid, GridStep(L.K)), Snap::Grid, Grid, {}};
			if (bLine && Start) A.P = Straight(*Start, A.P, Grid);
			return A;
		}
		if (bLine && Foot)
		{
			const std::optional<double> H = HeightAt(*Foot, At, L);
			if (!H || !L.Shows({Foot->X, *H, Foot->Z})) return {};
			const double Fine = L.Fine({Foot->X, *H, Foot->Z}), Step = GridStep(Fine);
			const bool bLevel = Near && std::fabs(Near->P.Y - *H) * L.Up.Y * Fine < Catch; // level with a corner, if that is where the pointer is
			return Aim{{Foot->X, bLevel ? Near->P.Y : bFree ? *H : std::floor(*H / Step + .5) * Step, Foot->Z}, Snap::Height, {}, Foot};
		}
		if (Near) return Near;
		// The surface under the pointer, or else the ground
		const std::optional<Touch> Hit = Cast(Along);
		const bool bGround = Along.Way.Y < -1e-6; // in perspective there is a sky too
		const double Down = bGround ? -Along.From.Y / Along.Way.Y : 0;
		const bool bSolid = Hit && (!bGround || Hit->Far < Down + .001);
		if (!bSolid && !bGround) return {};
		const Vec P = Along.From + Along.Way * (bSolid ? Hit->Far : Down);
		if (!bSolid && (std::fabs(P.X) > GroundEnds || std::fabs(P.Z) > GroundEnds)) return {};
		if (bFree) return Aim{P, Snap::Free, {}, {}};
		const std::array<Vec, 2> Grid = FaceAxes(bSolid ? Hit->Normal : Vec{0, 1, 0});
		return Aim{OnGrid(P, Grid, GridStep(L.Fine(P))), Snap::Grid, Grid, {}};
	}

	void Measuring::Point(const Spot& At, bool bAlt, bool bShift)
	{
		Pointer = At;
		if (!bOn) return;
		Press(Hold::Free, bAlt);
		Press(Hold::Line, bShift);
	}

	bool Measuring::Click(const Spot& At, bool bAlt, bool bShift, bool& bChanged)
	{
		bChanged = false;
		if (!bOn || !Now) return false;
		Point(At, bAlt, bShift);
		Aimed = Find(At);
		if (!Aimed) return true;
		if (Is(Hold::Line) && Now->On == Sheet::Solid && !Foot) Foot = Aimed->P;
		else
		{
			if (!Start) Start = Aimed->P;
			else if (Distance(*Start, Aimed->P) > .01)
			{
				Add(Now->On, *Start, Aimed->P);
				Start.reset();
				bChanged = true;
			}
			if (!Held[size_t(Hold::Line)]) Foot.reset();
		}
		return true;
	}

	// ---- What shows at the pointer ----
	/** The parts of a distance: sideways, up, and so on. */
	std::string Measuring::Split(const Vec& A, const Vec& B) const
	{
		const Vec D = B - A;
		const auto M = [](double V) { return Metres(std::fabs(V)); };
		if (Now->On == Sheet::Solid) return M(std::hypot(D.X, D.Z)) + " along the ground, " + M(D.Y) + " in height";
		return M(Dot(D, Now->Right)) + (Now->On == Sheet::Side ? " deep, " : " across, ") + M(Dot(D, Now->Up)) + (Now->On == Sheet::Plan ? " deep" : " in height");
	}

	std::vector<Stroke> SignOf(Snap Is, const Spot& At)
	{
		std::vector<Stroke> Out;
		const auto To = [&](double Ax, double Ay, double Bx, double By) { Out.push_back({{At.X + Ax, At.Y + Ay}, {At.X + Bx, At.Y + By}, Blue, 2}); };
		switch (Is)
		{
		case Snap::Corner:
			To(-6.5, -5.5, 6.5, -5.5);
			To(-6.5, 5.5, 6.5, 5.5);
			To(-5.5, -5.5, -5.5, 5.5);
			To(5.5, -5.5, 5.5, 5.5);
			break;
		case Snap::Middle:
			To(0, -6.5, 6.5, 5);
			To(6.5, 5, -6.5, 5);
			To(-6.5, 5, 0, -6.5);
			break;
		case Snap::Mark:
			for (int I = 0; I < 21; I++) // the last one lies on the first, so that no gap shows
			{
				const double A = I * .314159265, B = A + .314159265;
				To(6 * std::cos(A), 6 * std::sin(A), 6 * std::cos(B), 6 * std::sin(B));
			}
			break;
		case Snap::Grid:
			To(-7, 0, 7, 0);
			To(0, -7, 0, 7);
			break;
		case Snap::Free:
			To(-5, -5, 5, 5);
			To(5, -5, -5, 5);
			break;
		case Snap::Height: To(-7, 0, 7, 0); break;
		}
		return Out;
	}

	Marks Measuring::Show()
	{
		Marks Out;
		Aimed.reset();
		if (!Now) return Out;
		const Look& L = *Now;
		if (bOn && Pointer) Aimed = Find(*Pointer);
		if (Aimed && !L.Shows(Aimed->P)) Aimed.reset();
		const double Fine = Aimed ? L.Fine(Aimed->P) : L.K, Step = GridStep(Fine);
		if (Aimed && Aimed->Grid)
		{
			const Spot C = L.ToScreen(Aimed->P);
			const int N = std::min(6, int(std::floor(84 / (Step * Fine))));
			for (int I = -N; I <= N; I++)
				for (int J = -N; J <= N; J++)
				{
					const Vec P = Aimed->P + (*Aimed->Grid)[0] * (I * Step) + (*Aimed->Grid)[1] * (J * Step);
					if (!L.Shows(P)) continue;
					const Spot S = L.ToScreen(P);
					const double Far = std::hypot(S.X - C.X, S.Y - C.Y);
					if (Far < 84) Out.Dots.push_back({S, 1.5, 1 - Far / 90, Blue});
				}
		}
		const auto Line = [&](const Spot& A, const Spot& B, double Width) { Out.Strokes.push_back({A, B, Blue, Width}); };
		const auto Shape = [&](Snap Is, const Vec& P)
		{
			if (!L.Shows(P)) return;
			const std::vector<Stroke> Sign = SignOf(Is, L.ToScreen(P));
			Out.Strokes.insert(Out.Strokes.end(), Sign.begin(), Sign.end());
		};
		if (Foot && L.On == Sheet::Solid) Shape(Snap::Grid, *Foot);
		if (Aimed && Aimed->Foot)
		{
			Vec Low = *Aimed->Foot, Tip = Aimed->P;
			L.Cut(Low, Tip); // what is aimed at can be seen
			const Spot A = L.ToScreen(Low), B = L.ToScreen(Tip);
			const double Long = std::hypot(B.X - A.X, B.Y - A.Y);
			const auto At = [&](double T) { return Spot{A.X + (B.X - A.X) * T / Long, A.Y + (B.Y - A.Y) * T / Long}; };
			for (double T = 0; T < std::min(Long, 8000.); T += 8) Line(At(T), At(std::min(T + 4, Long)), 1.4);
		}
		if (Start)
		{
			Vec A = *Start, B = Aimed ? Aimed->P : *Start;
			if (Aimed && L.Cut(A, B)) Line(L.ToScreen(A), L.ToScreen(B), 1.8);
			if (L.Shows(*Start)) Out.Dots.push_back({L.ToScreen(*Start), 6, 1, 0xffffff});
			Shape(Snap::Mark, *Start);
		}
		if (!Aimed) return Out;
		Shape(Aimed->Is, Aimed->P);
		Out.bTip = true;
		Out.At = L.ToScreen(Aimed->P);
		if (Start)
		{
			Out.Large = Metres(Distance(*Start, Aimed->P)) + " m";
			Out.Small.push_back(Split(*Start, Aimed->P));
		}
		static const char* const Names[] = {"Corner", "Middle of the edge", "End of a measurement", "", "Any point", ""};
		char Grid[48];
		std::snprintf(Grid, sizeof(Grid), "Grid, every %g m", Step);
		Out.Small.push_back(Aimed->Is == Snap::Height ? Metres(Aimed->P.Y) + " m above the ground" : Aimed->Is == Snap::Grid ? Grid : Names[size_t(Aimed->Is)]);
		return Out;
	}

	std::string Measuring::Say() const
	{
		const std::string Which = Start ? "second" : "first";
		if (Now && Now->On == Sheet::Solid && Is(Hold::Line))
		{
			if (!Foot) return "Click the spot to go up from.";
			if (Now->Up.Y < .2) return "Drag to look from lower down first. Heights cannot be set from above.";
			return "Move up, then click to set the " + Which + " point.";
		}
		return "Click the " + Which + " point.";
	}
}
