#include "PlanNotes.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Stage::Plan
{
	static double Far(const Spot& A, const Spot& B) { return std::hypot(A.X - B.X, A.Y - B.Y); }

	/** Leaves the part of a line from A to B that is between 0 and End, or not far from it. False if nothing is. */
	static bool Within(double A, double B, double End, double& From, double& To)
	{
		static constexpr double Around = 20;
		const double Way = B - A;
		if (std::fabs(Way) < 1e-9) return A > -Around && A < End + Around;
		const double T1 = (-Around - A) / Way, T2 = (End + Around - A) / Way;
		From = std::max(From, std::min(T1, T2));
		To = std::min(To, std::max(T1, T2));
		return From < To;
	}

	std::string Metres(double V)
	{
		char Out[32];
		std::snprintf(Out, sizeof(Out), "%.2f", V);
		return Out;
	}

	std::string Small(std::string Name)
	{
		for (char& C : Name)
			if (C >= 'A' && C <= 'Z') C = char(C - 'A' + 'a');
		for (size_t At = Name.find("dj "); At != std::string::npos; At = Name.find("dj ", At + 1))
			if (At == 0 || Name[At - 1] == ' ') Name.replace(At, 2, "DJ");
		return Name;
	}

	uint32_t ColorOf(Kind What, bool bFixed)
	{
		if (bFixed) return 0x0b6b3a;
		return What == Kind::Given ? 0x1b2026 : What == Kind::Estimate ? 0xb23c0a : What == Kind::Clash ? 0xa3126e : 0x0a55c4;
	}

	Notes Annotate(const Drawing& About, const Look& L, const std::vector<Measured>& Own, const std::map<std::string, double>& Fixes, const std::string& Open, const std::vector<Room>& Taken, const Letters& Width)
	{
		struct Item
		{
			std::string Code, Text;
			int Id;
			Kind What;
			bool bOpen;
			Spot A0 = {}, B0 = {}, A = {}, B = {}; // the ends on the thing itself, and those of the line beside it
			double Long = 0;
			bool bA = true, bB = true; // the ends can be seen. In perspective they may be behind the eye
		};
		std::vector<Item> Items;
		const auto Add = [&](Item I, const Span& S)
		{
			Vec A = S.A + S.Aside, B = S.B + S.Aside;
			I.bA = L.Shows(A);
			I.bB = L.Shows(B);
			if (!L.Cut(A, B)) return;
			I.A = L.ToScreen(A);
			I.B = L.ToScreen(B);
			I.A0 = I.bA && L.Shows(S.A) ? L.ToScreen(S.A) : I.A;
			I.B0 = I.bB && L.Shows(S.B) ? L.ToScreen(S.B) : I.B;
			I.Long = Far(I.A, I.B);
			Items.push_back(std::move(I));
		};
		for (const Measured& M : Own)
			if (M.On == L.On) Add({"", Metres(Distance(M.A, M.B)) + " m", M.Id, Kind::Own, false}, {true, M.A, M.B, {}});
		for (const Reading& R : About.Readings)
		{
			const Span& S = R.At[size_t(L.On)];
			if (!S.bThere) continue;
			const auto Fix = Fixes.find(R.Code);
			Add({R.Code, Fix != Fixes.end() ? "\xE2\x86\x92 " + Metres(Fix->second) : R.Text, 0, R.What, R.Code == Open}, S);
		}
		std::stable_sort(Items.begin(), Items.end(), [](const Item& A, const Item& B)
		{
			if (A.bOpen != B.bOpen) return A.bOpen;
			if ((A.What == Kind::Own) != (B.What == Kind::Own)) return A.What == Kind::Own;
			return A.Long < B.Long;
		});

		struct Dot
		{
			Spot At;
			size_t Of;
		};
		std::vector<Dot> Dots; // along every line
		for (size_t I = 0; I < Items.size(); I++)
		{
			const Item& D = Items[I];
			double From = 0, To = 1; // in perspective a line can be endless, so only the part near the window counts
			if (L.bPerspective && (!Within(D.A.X, D.B.X, L.Wide, From, To) || !Within(D.A.Y, D.B.Y, L.High, From, To))) continue;
			const int N = std::max(1, int(std::ceil(std::min(D.Long * (To - From), 20000.) / 7)));
			for (int K = 0; K <= N; K++)
			{
				const double T = From + (To - From) * K / N;
				Dots.push_back({{D.A.X + (D.B.X - D.A.X) * T, D.A.Y + (D.B.Y - D.A.Y) * T}, I});
			}
		}

		Notes Out;
		std::vector<Spot> Used;
		const auto Spots = [](const Spot& At, double Ux, double Uy, double Wide)
		{
			std::vector<Spot> C;
			for (double T = -Wide / 2 + 7; T <= Wide / 2 - 7 + .1; T += std::max(6., (Wide - 14) / 5)) C.push_back({At.X + Ux * T, At.Y + Uy * T});
			return C;
		};
		const auto IsFree = [&](const std::vector<Spot>& C)
		{
			return std::all_of(C.begin(), C.end(), [&](const Spot& P) { return std::all_of(Used.begin(), Used.end(), [&](const Spot& Q) { return Far(P, Q) > 15; }); });
		};
		const auto IsInside = [&](const std::vector<Spot>& C)
		{
			return std::all_of(C.begin(), C.end(), [&](const Spot& P)
			{
				if (P.X <= 9 || P.X >= L.Wide - 9 || P.Y <= 9 || P.Y >= L.High - 9) return false;
				return std::none_of(Taken.begin(), Taken.end(), [&](const Room& R) { return P.X > R.Left - 8 && P.X < R.Right + 8 && P.Y > R.Top - 8 && P.Y < R.Bottom + 8; });
			});
		};
		const auto IsClear = [&](const std::vector<Spot>& C, size_t Me) // a label never sits on another measurement's line
		{
			return std::all_of(C.begin(), C.end(), [&](const Spot& P)
			{
				return std::all_of(Dots.begin(), Dots.end(), [&](const Dot& Q)
				{
					const double Dx = Q.At.X - P.X, Dy = Q.At.Y - P.Y;
					return Q.Of == Me || Dx * Dx + Dy * Dy > 81;
				});
			});
		};

		struct Tag
		{
			Plate Back;
			Label Front;
			std::vector<Stroke> Cross;
			std::vector<Notes::Zone> Zones;
		};
		std::vector<Tag> Tags;
		for (size_t Me = 0; Me < Items.size(); Me++)
		{
			const Item& D = Items[Me];
			const Spot &A = D.A, &B = D.B;
			if (D.Long < 3) continue;
			const bool bFixed = Fixes.count(D.Code) > 0;
			const uint32_t Color = ColorOf(D.What, bFixed);
			const double Ux = (B.X - A.X) / D.Long, Uy = (B.Y - A.Y) / D.Long;
			const double CodeWide = D.Code.empty() ? 0 : Width(D.Code, true) + 3, WordsWide = Width(D.Text, false), Wide = 13 + CodeWide + WordsWide + (D.Id ? 22 : 0);
			double Tx = Ux, Ty = Uy; // the way the label is read
			if (Tx < -.02 || (std::fabs(Tx) <= .02 && Ty > 0))
			{
				Tx = -Tx;
				Ty = -Ty;
			}

			// On the line first, then beside it
			const bool bShort = D.Long <= Wide + 14;
			std::vector<double> Tries;
			if (bShort) Tries = {D.Long / 2, D.Long * .15, D.Long * .85, D.Long + Wide / 2 + 7, -Wide / 2 - 7};
			else
				for (const double T : {.5, .35, .65, .22, .78})
					if (T * D.Long > Wide / 2 + 5 && T * D.Long < D.Long - Wide / 2 - 5) Tries.push_back(T * D.Long);
			const double O = (A.X - D.A0.X) * -Uy + (A.Y - D.A0.Y) * Ux < -1 ? -14 : 14;
			const std::array<double, 3> Beside = bShort ? std::array<double, 3>{O, -O, 0} : std::array<double, 3>{0, O, -O};
			bool bFound = false;
			Spot Best;
			std::vector<Spot> Covers;
			double Along = 0;
			for (const double Q : Beside)
			{
				for (const double T : Tries)
				{
					if (bShort && (Q == 0) == (T >= 0 && T <= D.Long)) continue;
					const Spot At = {A.X + Ux * T - Uy * Q, A.Y + Uy * T + Ux * Q};
					std::vector<Spot> C = Spots(At, Tx, Ty, Wide);
					if (!IsFree(C) || !IsInside(C) || !IsClear(C, Me)) continue;
					bFound = true;
					Best = At;
					Covers = std::move(C);
					Along = T;
					break;
				}
				if (bFound) break;
			}
			if (!bFound && D.Id) // what someone just measured always shows its number
			{
				bFound = true;
				Best = {(A.X + B.X) / 2, (A.Y + B.Y) / 2};
				Covers = Spots(Best, Tx, Ty, Wide);
				Along = D.Long / 2;
			}

			const auto Extend = [&](const Spot& From, const Spot& To) // from the thing to the line
			{
				const double Way = Far(From, To);
				if (Way < 8) return;
				const double X = (To.X - From.X) / Way, Y = (To.Y - From.Y) / Way;
				Out.Strokes.push_back({{From.X + X * 4, From.Y + Y * 4}, {To.X + X * 5, To.Y + Y * 5}, Color, .7, .55});
			};
			const auto Tick = [&](const Spot& P)
			{
				const double X = 3.2 * (Ux - Uy), Y = 3.2 * (Uy + Ux);
				Out.Strokes.push_back({{P.X - X, P.Y - Y}, {P.X + X, P.Y + Y}, Color, 2});
			};
			Extend(D.A0, A);
			Extend(D.B0, B);
			const Spot From = bFound && Along < 0 ? Spot{A.X - Ux * 7, A.Y - Uy * 7} : A, To = bFound && Along > D.Long ? Spot{B.X + Ux * 7, B.Y + Uy * 7} : B;
			Out.Strokes.push_back({From, To, Color, D.bOpen ? 2.6 : D.Id ? 1.8 : 1.1, 1, D.What == Kind::Estimate ? 5. : 0., 3});
			if (D.bA) Tick(A);
			if (D.bB) Tick(B);
			const Target Is = {D.Code, D.Id, false};
			Out.Zones.push_back({Is, false, A, B});

			if (bFound)
			{
				Used.insert(Used.end(), Covers.begin(), Covers.end());
				Tag T;
				const double Angle = std::atan2(Ty, Tx), Start = -(CodeWide + WordsWide) / 2 - (D.Id ? 10 : 0);
				T.Back = {Best, Angle, Wide, 18, D.bOpen ? Color : 0xffffff, D.bOpen ? 1. : .95};
				T.Front = {Best, Angle, D.Code, D.Text, Start, Start + CodeWide, D.bOpen ? 0xffffffu : Color, false};
				T.Zones.push_back({Is, true, Best, Best, Angle, Wide, 18});
				if (D.Id)
				{
					const auto On = [&](double X, double Y) { return Spot{Best.X + Tx * X - Ty * Y, Best.Y + Ty * X + Tx * Y}; };
					const double X = Wide / 2 - 17;
					T.Cross = {{On(X, -3.5), On(X + 7, 3.5), Color, 2, 1, 0, 0, true}, {On(X, 3.5), On(X + 7, -3.5), Color, 2, 1, 0, 0, true}};
					T.Zones.push_back({{"", D.Id, true}, true, On(Wide / 2 - 12, 0), {}, Angle, 28, 28});
				}
				Tags.push_back(std::move(T));
			}
			else if (A.X + B.X > 0 && A.X + B.X < 2 * L.Wide && A.Y + B.Y > 0 && A.Y + B.Y < 2 * L.High) Out.Hidden++;
		}

		for (const Word& W : About.Words)
		{
			if (W.On != L.On || !L.Shows(W.At)) continue;
			const Spot At = L.ToScreen(W.At);
			const double Wide = Width(W.Text, false);
			const std::vector<Spot> C = Spots(At, 1, 0, Wide + 10);
			if (!IsFree(C)) continue;
			Used.insert(Used.end(), C.begin(), C.end());
			Out.Labels.push_back({At, 0, "", W.Text, 0, -Wide / 2, 0x66737e, true});
		}
		for (Tag& T : Tags)
		{
			Out.Plates.push_back(T.Back);
			Out.Labels.push_back(std::move(T.Front));
			Out.Strokes.insert(Out.Strokes.end(), T.Cross.begin(), T.Cross.end());
			Out.Zones.insert(Out.Zones.end(), T.Zones.begin(), T.Zones.end());
		}
		return Out;
	}

	bool Notes::Hit(const Spot& P, bool bBare, Target& Out) const
	{
		for (auto Z = Zones.rbegin(); Z != Zones.rend(); ++Z)
		{
			if (Z->bLabel)
			{
				const double Dx = P.X - Z->A.X, Dy = P.Y - Z->A.Y, C = std::cos(Z->Angle), S = std::sin(Z->Angle);
				if (std::fabs(Dx * C + Dy * S) > Z->Wide / 2 || std::fabs(Dy * C - Dx * S) > Z->High / 2) continue;
			}
			else
			{
				const double Dx = Z->B.X - Z->A.X, Dy = Z->B.Y - Z->A.Y, Long = Dx * Dx + Dy * Dy;
				const double T = Long > 0 ? std::min(1., std::max(0., ((P.X - Z->A.X) * Dx + (P.Y - Z->A.Y) * Dy) / Long)) : 0;
				if (Far(P, {Z->A.X + Dx * T, Z->A.Y + Dy * T}) > (bBare ? 2 : 11)) continue;
			}
			Out = Z->Is;
			return true;
		}
		return false;
	}
}
