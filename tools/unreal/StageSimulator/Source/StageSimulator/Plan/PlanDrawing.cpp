#include "PlanDrawing.h"

#include <algorithm>
#include <cmath>
#include <locale>
#include <sstream>

namespace Stage::Plan
{
	static constexpr double Degree = 3.14159265358979 / 180, Floor = .3, Nearest = .6, Furthest = 60; // the last three in metres, as in StageCamera.cpp
	static constexpr double HighNearest = 60, HighFurthest = 2600, HighAside = 3000, HighFlattest = 43 * Degree; // the same from far above

	double Distance(const Vec& A, const Vec& B) { return std::sqrt(Dot(A - B, A - B)); }

	const char* NameOf(Sheet S)
	{
		static const char* const Names[] = {"plan", "front", "side", "3d"};
		return Names[int(S)];
	}

	bool SheetOf(const std::string& Name, Sheet& Out)
	{
		for (int I = 0; I < Sheets; I++)
			if (Name == NameOf(Sheet(I)))
			{
				Out = Sheet(I);
				return true;
			}
		return false;
	}

	static std::vector<Vec> Points(std::istringstream& From)
	{
		std::vector<Vec> Out;
		for (Vec P; From >> P.X >> P.Y >> P.Z;) Out.push_back(P);
		return Out;
	}

	/** What is left of a line, without the space before it. */
	static std::string Rest(std::istringstream& From)
	{
		std::string Out;
		std::getline(From >> std::ws, Out);
		return Out;
	}

	bool Drawing::Load(const std::string& Text)
	{
		*this = Drawing();
		std::istringstream All(Text);
		std::string Line, Part;
		int Seen = 0;
		while (std::getline(All, Line))
		{
			if (!Line.empty() && Line.back() == '\r') Line.pop_back();
			std::istringstream In(Line);
			In.imbue(std::locale::classic());
			std::string Is, Id;
			In >> Is;
			Sheet On = Sheet::Plan;
			if (Is == "title") Title = Rest(In);
			else if (Is == "date") Date = Rest(In);
			else if (Is == "called") Called = Rest(In);
			else if (Is == "legend")
			{
				Legend L;
				In >> std::hex >> L.Color >> std::dec >> L.bDashes;
				L.Name = Rest(In);
				Legends.push_back(L);
			}
			else if (Is == "question")
			{
				Question Q;
				In >> Q.Code;
				Q.Ask = Rest(In);
				Questions.push_back(Q);
			}
			else if (Is == "assumed" && !Questions.empty()) Questions.back().Assumed = Rest(In);
			else if (Is == "how" && !Questions.empty()) Questions.back().How = Rest(In);
			else if (Is == "task") Task += (Task.empty() ? "" : "\n") + (Line.size() > 5 ? Line.substr(5) : "");
			else if (Is == "first")
			{
				while (In >> Id) First.push_back(Id);
			}
			else if (Is == "sheet")
			{
				In >> Id;
				if (!SheetOf(Id, On)) return false;
				Page& P = Pages[size_t(On)];
				In >> P.Left >> P.Right >> P.Bottom >> P.Top;
				P.Name = Rest(In);
				Seen++;
				// Its hint is in the next line
				if (!std::getline(All, Line) || Line.compare(0, 5, "hint ") != 0) return false;
				P.Hint = Line.substr(5);
			}
			else if (Is == "word")
			{
				Word W;
				In >> Id >> W.At.X >> W.At.Y >> W.At.Z;
				if (!SheetOf(Id, W.On)) return false;
				W.Text = Rest(In);
				Words.push_back(W);
			}
			else if (Is == "part") Part = Rest(In);
			else if (Is == "reading")
			{
				Reading R;
				In >> R.Code >> Id;
				R.What = Id == "given" ? Kind::Given : Id == "clash" ? Kind::Clash : Kind::Estimate;
				R.Name = Rest(In);
				R.Part = Part;
				Readings.push_back(R);
			}
			else if (Is == "says" && !Readings.empty()) Readings.back().Text = Rest(In);
			else if (Is == "why" && !Readings.empty()) Readings.back().Why = Rest(In);
			else if (Is == "at" && !Readings.empty())
			{
				In >> Id;
				const std::vector<Vec> P = Points(In);
				if (!SheetOf(Id, On) || P.size() != 3) return false;
				Readings.back().At[size_t(On)] = {true, P[0], P[1], P[2]};
			}
			else if (Is == "solid")
			{
				Body B;
				In >> std::hex >> B.Color >> std::dec >> B.Side >> B.Width;
				Bodies.push_back(B);
			}
			else if (Is == "faces" && !Bodies.empty()) Bodies.back().Faces = Points(In);
			else if (Is == "edges" && !Bodies.empty()) Bodies.back().Edges = Points(In);
			else if (Is == "lines")
			{
				Lines L;
				In >> std::hex >> L.Color >> std::dec >> L.Width >> L.Dash >> L.bSnaps >> Id;
				std::istringstream Ids(Id);
				if (Id == "all") L.On.fill(true);
				else while (std::getline(Ids, Id, ','))
				{
					if (!SheetOf(Id, On)) return false;
					L.On[size_t(On)] = true;
				}
				Wires.push_back(L);
			}
			else if (Is == "through" && !Wires.empty()) Wires.back().Points = Points(In);
			else if (!Is.empty()) return false;
		}
		for (const Body& B : Bodies)
			if (B.Faces.empty() || B.Faces.size() % 3 || B.Edges.size() % 2) return false;
		for (const Lines& L : Wires)
			if (L.Points.size() % 2) return false;
		for (const std::string& Code : First)
			if (!Find(Code)) return false;
		return Seen == Sheets && !Readings.empty() && !Bodies.empty();
	}

	const Reading* Drawing::Find(const std::string& Code) const
	{
		for (const Reading& R : Readings)
			if (R.Code == Code) return &R;
		return nullptr;
	}

	Ray Look::Through(const Spot& At) const
	{
		static constexpr double Backwards = 100; // without perspective it begins in front of everything
		const Vec Aside = Right * ((At.X - Middle.X) / K) + Up * ((Middle.Y - At.Y) / K);
		return bPerspective ? Ray{Eye, Ahead + Aside} : Ray{Aside - Ahead * Backwards, Ahead};
	}

	bool Look::Cut(Vec& A, Vec& B) const
	{
		const bool bA = Shows(A), bB = Shows(B);
		if (bA && bB) return true;
		if (!bA && !bB) return false;
		const double Da = Depth(A), T = (Closest - Da) / (Depth(B) - Da);
		(bA ? B : A) = A + (B - A) * T;
		return true;
	}

	int Look::Cut(const Vec* Three, std::array<Vec, 4>& Out) const
	{
		int Left = 0;
		for (int I = 0; I < 3; I++)
		{
			Vec A = Three[I], B = Three[(I + 1) % 3];
			const bool bA = Shows(A);
			if (bA) Out[size_t(Left++)] = A;
			if (bA != Shows(B) && Cut(A, B)) Out[size_t(Left++)] = bA ? B : A;
		}
		return Left;
	}

	void View::Resize(double InWide, double InHigh, const Room& InWindow)
	{
		Window = InWindow;
		if (Wide == InWide && High == InHigh) return;
		Wide = InWide;
		High = InHigh;
		for (Place& P : Places)
			if (!P.bMoved) P.bSet = false; // fits again
	}

	View::Place& View::Of(Sheet On)
	{
		Place& P = Places[size_t(On)];
		if (P.bSet) return P;
		const Drawing::Page& B = About.Pages[size_t(On)];
		P = {true, false, std::min(Wide / (B.Right - B.Left), High / (B.Top - B.Bottom)), (B.Left + B.Right) / 2, (B.Bottom + B.Top) / 2};
		return P;
	}

	/** Azimuth: turned to the right from the way the audience looks. Height: how far it looks down. */
	static void Face(Look& L, double Azimuth, double Height)
	{
		L.Right = {std::cos(Azimuth), 0, std::sin(Azimuth)};
		L.Up = Cross(L.Right, {std::sin(Azimuth) * std::cos(Height), -std::sin(Height), -std::cos(Azimuth) * std::cos(Height)});
		L.Ahead = Cross(L.Up, L.Right);
	}

	Look View::Seen(Sheet On)
	{
		Look L;
		L.On = On;
		L.Wide = Wide;
		L.High = High;
		if (On == Sheet::Solid && Stage)
		{
			L.bPerspective = true;
			Face(L, Stage->Azimuth, Stage->Height);
			L.Eye = Stage->Target - L.Ahead * Stage->Distance;
			L.Middle = {(Window.Left + Window.Right) / 2, (Window.Top + Window.Bottom) / 2};
			L.K = (Window.Bottom - Window.Top) / 2 / std::tan(Stage->Fov * Degree / 2);
			return L;
		}
		const Place& P = Of(On);
		L.K = P.K;
		L.Middle = {Wide / 2 - P.X * P.K, High / 2 + P.Y * P.K};
		if (On == Sheet::Solid)
		{
			Face(L, Azimuth, Height);
			return L;
		}
		L.Right = {1, 0, 0};
		L.Up = {0, 1, 0};
		if (On == Sheet::Plan) L.Up = {0, 0, -1};
		if (On == Sheet::Side) L.Right = {0, 0, 1};
		L.Ahead = Cross(L.Up, L.Right);
		return L;
	}

	void View::Zoom(Sheet On, double By, const Spot& Round)
	{
		if (On == Sheet::Solid && Stage) // closer to the point that it turns round, which moves so that the pointer stays where it is
		{
			const Look L = Seen(On);
			const double Before = Stage->Distance, Wanted = Before / By;
			if (Wanted < Nearest && !Stage->bHigh) Stage->Target = Stage->Target + L.Ahead * std::min(1., 1.4 * std::log(By)); // on past it, so that it never feels stuck
			Stage->Distance = Stage->bHigh ? std::min(HighFurthest, std::max(HighNearest, Wanted)) : std::min(Furthest, std::max(Nearest, Wanted));
			Stage->Target = Stage->Target + (L.Right * (Round.X - L.Middle.X) + L.Up * (L.Middle.Y - Round.Y)) * ((Before - Stage->Distance) / L.K);
			Stage->bGone = true;
			Stage->Hold();
			return;
		}
		Place& P = Of(On);
		const double Dx = Round.X - Wide / 2, Dy = High / 2 - Round.Y, K = std::min(400., std::max(8., P.K * By));
		P.X += Dx / P.K - Dx / K;
		P.Y += Dy / P.K - Dy / K;
		P.K = K;
		P.bMoved = true;
	}

	void View::Move(Sheet On, double Dx, double Dy)
	{
		if (On == Sheet::Solid && Stage)
		{
			const Look L = Seen(On);
			Stage->Target = Stage->Target + (L.Up * Dy - L.Right * Dx) * (Stage->Distance / L.K);
			Stage->bGone = true;
			Stage->Hold();
			return;
		}
		Place& P = Of(On);
		P.X -= Dx / P.K;
		P.Y += Dy / P.K;
		P.bMoved = true;
	}

	void View::Turn(double Dx, double Dy)
	{
		if (Stage)
		{
			const double Rate = 360 * Degree / std::max(1., Window.Bottom - Window.Top); // as fast as on the stage, so that a drag can go on from one to the other
			Stage->Azimuth += Dx * Rate;
			Stage->Height += Dy * Rate;
			Stage->bGone = true;
			Stage->Hold();
			return;
		}
		Azimuth += Dx * .008;
		Height = std::max(.05, std::min(1.5, Height + Dy * .008));
	}

	void View::Fit(Sheet On)
	{
		Places[size_t(On)] = Place();
		if (On != Sheet::Solid) return;
		Stage.reset();
		Azimuth = -.62;
		Height = .5;
	}

	// ---- As on the stage ----
	void View::GoTo(const Stand& From)
	{
		const Vec Way = From.Target - From.At;
		const double Long = std::max(Distance(From.At, From.Target), .01);
		Stage = Camera{From.Target, From.Home, std::atan2(Way.X, -Way.Z), std::asin(std::min(1., std::max(-1., -Way.Y / Long))), Long, From.Fov, From.bHigh};
	}

	std::optional<Stand> View::Standing() const
	{
		if (!Stage) return {};
		Look L;
		Face(L, Stage->Azimuth, Stage->Height);
		return Stand{Stage->Target - L.Ahead * Stage->Distance, Stage->Target, Stage->Fov, Stage->bHigh, Stage->Home};
	}

	/** The limits of StageCamera.cpp, in metres. */
	void View::Camera::Hold()
	{
		const double Aside = bHigh ? HighAside : 60;
		Target.X = std::min(Home.X + Aside, std::max(Home.X - Aside, Target.X));
		Target.Y = std::min(20., std::max(Floor + .1, Target.Y));
		Target.Z = std::min(Home.Z + Aside, std::max(Home.Z - Aside, Target.Z));
		if (bHigh)
		{
			Height = std::min(89 * Degree, std::max(HighFlattest, Height));
			return;
		}
		const double Lowest = -std::asin(std::min(1., (Target.Y - Floor) / Distance)); // looking up from the ground
		Height = std::min(89 * Degree, std::max({-77 * Degree, Lowest, Height}));
	}
}
