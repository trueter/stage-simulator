#include "PlanPainter.h"

#include <algorithm>
#include <cmath>
#include <limits>

namespace Stage::Plan
{
	static constexpr double Behind = 1.5, Skin = .0005, SkinShare = .00005; // how far a face steps back from its own edges: this many pixels of its slope, and half a millimetre, or in perspective this share of the way to it
	static constexpr double GapShare = .7;             // gaps are shorter than dashes

	static void Blend(uint32_t& Pixel, uint32_t Color, double Opacity)
	{
		if (Opacity >= 1)
		{
			Pixel = 0xff000000u | Color;
			return;
		}
		const uint32_t K = uint32_t(Opacity * 256 + .5);
		uint32_t Out = 0xff000000u;
		for (int Shift = 0; Shift < 24; Shift += 8)
		{
			const uint32_t Old = Pixel >> Shift & 255, New = Color >> Shift & 255;
			Out |= (Old * (256 - K) + New * K) >> 8 << Shift;
		}
		Pixel = Out;
	}

	Painter::Corner Painter::Place(const Vec& P, const Look& L) const
	{
		const Spot S = L.ToScreen(P);
		return {S.X * Scale, S.Y * Scale, L.bPerspective ? -1 / L.Depth(P) : L.Depth(P)};
	}

	Painter::Painter(const Drawing& About, const Look& L, const Notes& Notes, double InScale, int InWide, int InHigh) : Scale(InScale), Wide(InWide), High(InHigh)
	{
		for (const Lines& W : About.Wires)
			if (W.On[size_t(L.On)]) Add(W.Points, W.Color, W.Width, W.Dash, L);
		for (const Body& Solid : About.Bodies)
		{
			if (!Drawing::Shows(Solid, L.On)) continue;
			for (size_t I = 0; I < Solid.Faces.size(); I += 3)
			{
				std::array<Vec, 4> Left;
				const int Corners = L.Cut(&Solid.Faces[I], Left);
				for (int K = 2; K < Corners; K++) Add(Left[0], Left[size_t(K) - 1], Left[size_t(K)], Solid.Color, L);
			}
		}
		for (const Body& Solid : About.Bodies)
			if (Drawing::Shows(Solid, L.On)) Add(Solid.Edges, 0x20262c, Solid.Width, 0, L);
		for (const Stroke& S : Notes.Strokes) Add(S);
		for (const Plate& P : Notes.Plates) Boards.push_back({P.At.X * Scale, P.At.Y * Scale, std::cos(P.Angle), std::sin(P.Angle), P.Wide * Scale / 2, P.High * Scale / 2, P.Opacity, P.Color});
	}

	void Painter::Add(const Vec& A, const Vec& B, const Vec& C, uint32_t Color, const Look& L)
	{
		Face F;
		F.A = Place(A, L);
		F.B = Place(B, L);
		F.C = Place(C, L);
		const double X1 = F.B.X - F.A.X, Y1 = F.B.Y - F.A.Y, Z1 = F.B.Z - F.A.Z, X2 = F.C.X - F.A.X, Y2 = F.C.Y - F.A.Y, Z2 = F.C.Z - F.A.Z, Area = X1 * Y2 - X2 * Y1;
		F.Top = std::min({F.A.Y, F.B.Y, F.C.Y});
		F.Bottom = std::max({F.A.Y, F.B.Y, F.C.Y});
		if (std::fabs(Area) < 1e-6 || F.Bottom < 0 || F.Top > High || std::max({F.A.X, F.B.X, F.C.X}) < 0 || std::min({F.A.X, F.B.X, F.C.X}) > Wide) return; // seen from its side, or not at all
		F.Dx = (Z1 * Y2 - Z2 * Y1) / Area;
		F.Dy = (X1 * Z2 - X2 * Z1) / Area;
		F.Z0 = F.A.Z - F.Dx * F.A.X - F.Dy * F.A.Y;
		if (L.bPerspective) // a little further from the eye, which leaves it a flat face
		{
			F.Dx *= 1 - SkinShare;
			F.Dy *= 1 - SkinShare;
			F.Z0 *= 1 - SkinShare;
		}
		else F.Z0 += Skin;
		F.Z0 += Behind * std::max(std::fabs(F.Dx), std::fabs(F.Dy));
		F.Color = Color;
		Faces.push_back(F);
	}

	void Painter::Add(const std::vector<Vec>& Points, uint32_t Color, double Width, double Dash, const Look& L)
	{
		double Start = 0;
		for (size_t I = 0; I < Points.size(); I += 2)
		{
			const double Long = Distance(Points[I], Points[I + 1]), Thick = Width * Scale;
			Vec A = Points[I], B = Points[I + 1];
			if (L.Cut(A, B)) Edges.push_back({Place(A, L), Place(B, L), std::max(Thick, 1.) / 2, std::min(Thick, 1.), Color, Start + Distance(Points[I], A), Distance(A, B), Dash, Dash * GapShare, L.bPerspective});
			Start += Long;
		}
	}

	void Painter::Add(const Stroke& S)
	{
		const double Thick = S.Width * Scale, X = S.B.X - S.A.X, Y = S.B.Y - S.A.Y;
		(S.bOver ? Over : Under).push_back({{S.A.X * Scale, S.A.Y * Scale, 0}, {S.B.X * Scale, S.B.Y * Scale, 0}, std::max(Thick, 1.) / 2, S.Opacity * std::min(Thick, 1.), S.Color, 0, std::hypot(X, Y), S.Dash, S.Gap});
	}

	void Painter::Draw(const Edge& E, int First, int End, uint32_t* Pixels, const float* Depth) const
	{
		const double Dx = E.B.X - E.A.X, Dy = E.B.Y - E.A.Y, Square = Dx * Dx + Dy * Dy, Flat = std::sqrt(Square), Reach = E.Half + .5;
		const double Lowest = std::min(E.A.Y, E.B.Y) - Reach, Highest = std::max(E.A.Y, E.B.Y) + Reach, Left = std::min(E.A.X, E.B.X) - Reach, Right = std::max(E.A.X, E.B.X) + Reach;
		if (Right < 0 || Left > Wide) return;
		const double Even = E.Dash > 0 && E.Long > 0 ? Flat / E.Long : 0; // pixels for each unit along the line
		for (int Y = std::max(First, int(std::floor(std::max(Lowest, 0.)))); Y < End && Y <= Highest; Y++)
		{
			const double Py = Y + .5;
			double From = Left, To = Right;
			if (std::fabs(Dy) > 1e-9) // only where the line crosses this row
			{
				const double Middle = E.A.X + (Py - E.A.Y) * Dx / Dy, Around = Reach * Flat / std::fabs(Dy);
				From = std::max(From, Middle - Around);
				To = std::min(To, Middle + Around);
			}
			for (int X = int(std::floor(std::max(From, 0.))); X < Wide && X <= To; X++)
			{
				const double Px = X + .5;
				const double T = Square > 0 ? std::min(1., std::max(0., ((Px - E.A.X) * Dx + (Py - E.A.Y) * Dy) / Square)) : 0;
				double Cover = std::min(1., Reach - std::hypot(Px - E.A.X - Dx * T, Py - E.A.Y - Dy * T));
				if (Cover <= 0) continue;
				if (Depth && E.A.Z + (E.B.Z - E.A.Z) * T > Depth[size_t(Y - First) * size_t(Wide) + size_t(X)]) continue;
				if (Even > 0)
				{
					double Along = T, Fine = Even;
					if (E.bPerspective) // the dashes get shorter further away
					{
						const double Here = E.A.Z + (E.B.Z - E.A.Z) * T;
						Along = T * E.B.Z / Here;
						Fine *= Here * Here / (E.A.Z * E.B.Z);
					}
					const double At = std::fmod(E.Start + E.Long * Along, E.Dash + E.Gap);
					Cover *= std::min(1., std::max(0., std::min(At, E.Dash - At) * Fine + .5));
				}
				Blend(Pixels[size_t(Y) * size_t(Wide) + size_t(X)], E.Color, Cover * E.Opacity);
			}
		}
	}

	void Painter::Draw(const Board& B, int First, int End, uint32_t* Pixels) const
	{
		const double Round = 2 * Scale, Tall = std::fabs(B.Sin) * B.Wide + std::fabs(B.Cos) * B.High + 1, Broad = std::fabs(B.Cos) * B.Wide + std::fabs(B.Sin) * B.High + 1;
		for (int Y = std::max(First, int(std::floor(std::max(B.Y - Tall, 0.)))); Y < End && Y <= B.Y + Tall; Y++)
			for (int X = int(std::floor(std::max(B.X - Broad, 0.))); X < Wide && X <= B.X + Broad; X++)
			{
				const double Dx = X + .5 - B.X, Dy = Y + .5 - B.Y;
				const double Qx = std::fabs(Dx * B.Cos + Dy * B.Sin) - B.Wide + Round, Qy = std::fabs(Dy * B.Cos - Dx * B.Sin) - B.High + Round;
				const double Away = std::hypot(std::max(Qx, 0.), std::max(Qy, 0.)) + std::min(std::max(Qx, Qy), 0.) - Round; // more than 0 is outside
				const double Cover = std::min(1., .5 - Away);
				if (Cover > 0) Blend(Pixels[size_t(Y) * size_t(Wide) + size_t(X)], B.Color, Cover * B.Opacity);
			}
	}

	void Painter::Paint(int First, int End, uint32_t* Pixels) const
	{
		First = std::max(First, 0);
		End = std::min(End, High);
		if (First >= End) return;
		std::fill(Pixels + size_t(First) * size_t(Wide), Pixels + size_t(End) * size_t(Wide), 0xffffffffu);
		std::vector<float> Depth(size_t(End - First) * size_t(Wide), std::numeric_limits<float>::max());
		for (const Face& F : Faces)
		{
			const Corner* Sides[3][2] = {{&F.A, &F.B}, {&F.B, &F.C}, {&F.C, &F.A}};
			for (auto& S : Sides) // from top to bottom, so that two faces with the same edge end at the same pixel
				if (S[0]->Y > S[1]->Y || (S[0]->Y == S[1]->Y && S[0]->X > S[1]->X)) std::swap(S[0], S[1]);
			const int Last = std::min(End - 1, int(std::floor(std::min(F.Bottom, double(High)))));
			for (int Y = std::max(First, int(std::floor(std::max(F.Top, 0.)))); Y <= Last; Y++)
			{
				const double Py = Y + .5;
				double From = std::numeric_limits<double>::max(), To = -From;
				for (const auto& S : Sides)
				{
					if (Py < S[0]->Y || Py >= S[1]->Y) continue;
					const double X = S[0]->X + (Py - S[0]->Y) * (S[1]->X - S[0]->X) / (S[1]->Y - S[0]->Y);
					From = std::min(From, X);
					To = std::max(To, X);
				}
				if (From > To) continue;
				const int Begin = int(std::ceil(std::max(From, 0.) - .5)), Stop = int(std::ceil(std::min(To, double(Wide)) - .5));
				float* Z = Depth.data() + size_t(Y - First) * size_t(Wide);
				uint32_t* Row = Pixels + size_t(Y) * size_t(Wide);
				const double Z0 = F.Z0 + F.Dy * Py + F.Dx * .5;
				for (int X = std::max(Begin, 0); X < Stop; X++)
				{
					const float Here = float(Z0 + F.Dx * X);
					if (Here >= Z[X]) continue;
					Z[X] = Here;
					Row[X] = 0xff000000u | F.Color;
				}
			}
		}
		for (const Edge& E : Edges) Draw(E, First, End, Pixels, Depth.data());
		for (const Edge& E : Under) Draw(E, First, End, Pixels, nullptr);
		for (const Board& B : Boards) Draw(B, First, End, Pixels);
		for (const Edge& E : Over) Draw(E, First, End, Pixels, nullptr);
	}
}
