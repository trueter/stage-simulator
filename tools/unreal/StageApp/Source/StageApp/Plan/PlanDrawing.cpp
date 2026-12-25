#include "PlanDrawing.h"

#include <algorithm>
#include <cmath>
#include <locale>
#include <sstream>

namespace Stage::Plan
{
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

	void View::Resize(double InWide, double InHigh)
	{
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

	Look View::Seen(Sheet On)
	{
		const Place& P = Of(On);
		Look L;
		L.On = On;
		L.X = P.X;
		L.Y = P.Y;
		L.K = P.K;
		L.Wide = Wide;
		L.High = High;
		L.Right = {1, 0, 0};
		L.Up = {0, 1, 0};
		if (On == Sheet::Plan) L.Up = {0, 0, -1};
		if (On == Sheet::Side) L.Right = {0, 0, 1};
		if (On == Sheet::Solid)
		{
			L.Right = {std::cos(Azimuth), 0, std::sin(Azimuth)};
			L.Up = Cross(L.Right, {std::sin(Azimuth) * std::cos(Height), -std::sin(Height), -std::cos(Azimuth) * std::cos(Height)});
		}
		L.Ahead = Cross(L.Up, L.Right);
		return L;
	}

	void View::Zoom(Sheet On, double By, const Spot& Round)
	{
		Place& P = Of(On);
		const double Dx = Round.X - Wide / 2, Dy = High / 2 - Round.Y, K = std::min(400., std::max(8., P.K * By));
		P.X += Dx / P.K - Dx / K;
		P.Y += Dy / P.K - Dy / K;
		P.K = K;
		P.bMoved = true;
	}

	void View::Move(Sheet On, double Dx, double Dy)
	{
		Place& P = Of(On);
		P.X -= Dx / P.K;
		P.Y += Dy / P.K;
		P.bMoved = true;
	}

	void View::Turn(double Dx, double Dy)
	{
		Azimuth += Dx * .008;
		Height = std::max(.05, std::min(1.5, Height + Dy * .008));
	}

	void View::Fit(Sheet On)
	{
		Places[size_t(On)] = Place();
		if (On != Sheet::Solid) return;
		Azimuth = -.62;
		Height = .5;
	}
}
