// The sandworms of "Play Dune" without Unreal: where every worm, its clouds of sand and its heaps are at any moment.
// The same sums as in events/afrikaburn-2027/extras/worms.ts of the page. Tests/worms.cpp runs them and worms.test.ts compares.
// Places are as on the page: metres, x to the audience's right, y up, z towards the audience.
#pragma once

#include <algorithm>
#include <cmath>
#include <vector>

namespace Stage
{
	static constexpr int WormPoints = 28; // along the middle of a worm, from the head
	/** What the shader wants to know about a worm, four numbers in each cell: the points along its middle, its side and length, then girth, how far the jaws are open, whether the tail gets thin and whether it is there,
	 * two places where sand rises and how much, the seconds of that sand and of a blow, how fast clods fall and whether there is a blow, and the place and force of it. */
	static constexpr int WormCells = WormPoints + 6;

	/** One that leaps again and again far out on the plain. */
	struct WormLeaps
	{
		double FromX, FromZ, ToX, ToZ, Girth, High, Long, Air, Every, Lead; // High and Long in metres, then seconds in the air, seconds between two leaps, and how long before the start its first one began
	};

	struct WormHeap
	{
		bool bShown = false;
		double X = 0, Z = 0;
		double Wide = 1, High = 0, Deep = 1; // half as wide and as deep as it is
		double Turn = 0;                     // round the upright line, counter-clockwise from above
	};

	/** The heaps of the worm beside the stage: where it comes out, where it dives in, the ridge above it while it travels, and the wave of a landing. Those far out have the first, the second and the last. */
	enum class WormHeaps { Out, In, Ridge, Wave };

	class Worms
	{
	public:
		struct Worm
		{
			double Girth = 1;
			std::vector<WormHeap> Heaps;
			WormHeap& Heap(WormHeaps Which) { return Heaps[Which == WormHeaps::Wave ? Heaps.size() - 1 : size_t(Which)]; }
			float Cells[WormCells][4] = {};
			bool IsThere() const { return Cells[WormPoints + 1][3] > 0; }

		private:
			friend class Worms;
			double Hit = -1;        // seconds since it landed
			double HitX = 0, HitZ = 0;
			std::vector<double> Pace; // when its head is how far along the leap
			double PaceWay = 0, PaceHigh = 0, PaceBody = 0;
			void Point(int I, double X, double Y, double Z) { Set(I, X, Y, Z, 0); }
			void Set(int Cell, double X, double Y, double Z, double W)
			{
				float* C = Cells[Cell];
				C[0] = float(X);
				C[1] = float(Y);
				C[2] = float(Z);
				C[3] = float(W);
			}
			void Body(double SideX, double SideZ, double Long, double Open, double Tail, bool bThere)
			{
				Set(WormPoints, SideX, 0, SideZ, Long);
				Set(WormPoints + 1, Girth, Open, Tail, bThere);
			}
			void Dust(int Which, double X, double Z, double Strong) { Set(WormPoints + 2 + Which, X, 0, Z, Strong); }
		};

		/** Edge: how far the stage reaches to the side. Crowd: what the one beside it looks at. */
		Worms(double InEdge, double InCrowdX, double InCrowdZ, const std::vector<WormLeaps>& InFar) : Edge(InEdge), CrowdX(InCrowdX), CrowdZ(InCrowdZ), Far(InFar), Herd(InFar.size() + 1)
		{
			Herd[0].Girth = 1.75;
			Herd[0].Heaps.resize(4);
			for (size_t I = 0; I < Far.size(); I++)
			{
				Herd[I + 1].Girth = Far[I].Girth;
				Herd[I + 1].Heaps.resize(3);
			}
		}

		/** The one beside the stage first. */
		const std::vector<Worm>& All() const { return Herd; }
		double Seconds() const { return T; }

		void Go(double InSeconds)
		{
			T = InSeconds;
			Near();
			for (size_t I = 0; I < Far.size(); I++) Leaps(Herd[I + 1], Far[I]);
		}

		/** How hard the ground trembles here. */
		double Trembles(double X, double Y, double Z) const
		{
			double K = 0;
			for (const Worm& M : Herd)
				if (M.Hit > 0 && M.Hit < 1.5) K += std::exp(-M.Hit * 3.2) * M.Girth * 9 / (std::sqrt((M.HitX - X) * (M.HitX - X) + Y * Y + (M.HitZ - Z) * (M.HitZ - Z)) + 6);
			return std::min(1.2, K);
		}

	private:
		struct Spot { double X, Z; };
		static constexpr double Pi = 3.14159265358979323846, Loop = 26; // seconds until the one beside the stage begins again

		static double Soft(double K)
		{
			K = std::max(0., std::min(1., K));
			return K * K * (3 - 2 * K);
		}
		static double Between(double At, double A, double B) { return Soft((At - A) / (B - A)); }

		static void Put(WormHeap& Heap, Spot At, double Wide, double High, double Deep, double Turned = 0) { Heap = {High > .02, At.X, At.Z, Wide, std::max(High, .001), Deep, Turned}; }

		/** Standing up out of the sand, bent towards To. */
		static void Rear(Worm& M, Spot At, Spot To, double S, double Rise, double Open)
		{
			const double R = M.Girth, Tall = R * 7.6 * Rise, Below = R * 3, Long = Tall + Below, Away = std::hypot(To.X - At.X, To.Z - At.Z), HX = (To.X - At.X) / Away, HZ = (To.Z - At.Z) / Away, SideX = -HZ, SideZ = HX;
			const double Bend = (1.35 + .22 * std::sin(S * .9) + .3 * Open) * Rise, Sway = std::sin(S * 1.25) * R * .8 * Rise, Step = Long / (WormPoints - 2);
			double X = 0, Y = -Below;
			for (int I = WormPoints - 1; I >= 0; I--)
			{
				const double K = std::max(0., ((WormPoints - 1 - I) * Step - Below) / std::max(Tall, .1)), A = Bend * K * K, Aside = Sway * K * K + R * 1.1 * Rise * std::sin(K * 4.4 - S * .8) * std::min(1., K * 2);
				M.Point(I, At.X + HX * X + SideX * Aside, Y, At.Z + HZ * X + SideZ * Aside);
				X += std::sin(A) * Step;
				Y += std::cos(A) * Step;
			}
			M.Body(SideX, SideZ, Long, Open, 0, Rise > .01);
		}

		// A leap: the body follows its head along an arch and dives straight down. It slows a little towards the top, falls faster than it rose and drives into the sand at full speed
		struct Way
		{
			double Total, Up, Down; // metres that the head goes, and when it comes out and dives in, as shares of the whole time
		};
		static constexpr int Steps = 160;
		static Way PaceOf(Worm& M, double Wide, double High, double Arch, double Body)
		{
			const double Total = Arch + Body + M.Girth * 2;
			if (M.Pace.empty() || M.PaceWay != Wide || M.PaceHigh != High || M.PaceBody != Body)
			{
				M.PaceWay = Wide;
				M.PaceHigh = High;
				M.PaceBody = Body;
				M.Pace.assign(1, 0);
				for (int I = 1; I <= Steps; I++)
				{
					const double D = (I - .5) / Steps * Total - M.Girth, H = D > 0 && D < Arch ? std::sin(D / Arch * Pi) : 0;
					M.Pace.push_back(M.Pace.back() + 1 / std::sqrt(D < Arch / 2 ? 1 - .72 * H : .28 + 1.9 * (1 - H)));
				}
			}
			const auto When = [&](double D)
			{
				const double F = (D + M.Girth) / Total * Steps;
				const int I = std::min(Steps - 1, int(std::floor(F)));
				return (M.Pace[size_t(I)] + (M.Pace[size_t(I) + 1] - M.Pace[size_t(I)]) * (F - I)) / M.Pace[Steps];
			};
			return {Total, When(0), When(Arch)};
		}
		static double HeadAt(const Worm& M, double Total, double K)
		{
			const double At = K * M.Pace[Steps];
			size_t I = 1;
			while (I < Steps && M.Pace[I] < At) I++;
			return (double(I) - 1 + (At - M.Pace[I - 1]) / (M.Pace[I] - M.Pace[I - 1])) / Steps * Total - M.Girth;
		}

		/** S: seconds since it took off. Air: the whole leap. Gives back how much sand rises where it comes out, and M.Hit. */
		static double Leap(Worm& M, Spot A, Spot B, double High, double S, double Air, double Body)
		{
			const double K = S / Air, Apart = std::hypot(B.X - A.X, B.Z - A.Z), W = Apart / 2, HX = (B.X - A.X) / Apart, HZ = (B.Z - A.Z) / Apart, Arch = Pi * std::sqrt((W * W + High * High) / 2);
			const Way Goes = PaceOf(M, W, High, Arch, Body);
			const double Head = HeadAt(M, Goes.Total, std::max(0., std::min(1., K)));
			for (int I = 0; I < WormPoints; I++)
			{
				const double D = Head - double(I) / (WormPoints - 2) * Body;
				if (D < 0) M.Point(I, A.X, D, A.Z);
				else if (D > Arch) M.Point(I, B.X, Arch - D, B.Z);
				else
				{
					const double G = D / Arch * Pi, Along = W * (1 - std::cos(G));
					M.Point(I, A.X + HX * Along, High * std::sin(G), A.Z + HZ * Along);
				}
			}
			M.Body(-HZ, HX, Body, .6 * Between(Head, 0, Arch * .3) * (1 - Between(Head, Arch * .75, Arch * .97)), 1, K > 0 && K < 1);
			const double Out = S - Goes.Up * Air;
			M.Hit = S - Goes.Down * Air;
			const bool bIn = M.Hit > 0;
			Blow(M, bIn ? B : A, bIn ? M.Hit : Out, bIn ? 1 : .55);
			return K > 0 && Head < Body + M.Girth ? Between(Head, -M.Girth, M.Girth) * (1 - Between(Head, Body - 2, Body + M.Girth)) : 0;
		}

		static void Blow(Worm& M, Spot At, double Age, double Force)
		{
			float* Dust = M.Cells[WormPoints + 4];
			Dust[3] = Age > 0 && Age < 3;
			if (Dust[3] <= 0) return;
			Dust[1] = float(Age);
			M.Set(WormPoints + 5, At.X, 0, At.Z, Force);
		}

		/** The landing: the rim of a crater that jumps up and settles, and a wave of sand that runs outwards. */
		static void Crater(Worm& M, Spot At, double Gone)
		{
			if (M.Hit <= 0) return;
			const double R = M.Girth, Hit = M.Hit, Up = Between(Hit, 0, .12), Left = 1 - Between(Hit, Gone - 2, Gone), Wide = R * (3 + 1.3 * Up), Out = R * (4 + 9 * (1 - std::exp(-Hit * 1.6)));
			Put(M.Heap(WormHeaps::In), At, Wide, R * (.5 + .75 * std::exp(-Hit * 2.2)) * Up * Left, Wide);
			M.HitX = At.X;
			M.HitZ = At.Z;
			if (Hit < 1.6) Put(M.Heap(WormHeaps::Wave), At, Out, R * .5 * std::exp(-Hit * 1.7) * Between(Hit, .05, .2) * (1 - Between(Hit, 1.1, 1.6)), Out);
		}

		static void Rest(Worm& M, double Falls)
		{
			for (WormHeap& Heap : M.Heaps) Heap.bShown = false;
			M.Cells[WormPoints + 4][2] = float(Falls);
		}

		void Near()
		{
			Worm& M = Herd[0];
			const double R = M.Girth, K = std::fmod(T, Loop);
			const Spot Home{Edge + 9, -5}, Start{Edge + 27, -13}, End{Edge + 6, -13}, Out{Edge + 34, -34};
			Rest(M, 9.8);
			M.Cells[WormPoints + 4][0] = float(T);
			M.Cells[WormPoints + 1][3] = M.Cells[WormPoints + 4][3] = 0;
			M.Cells[WormPoints + 2][3] = M.Cells[WormPoints + 3][3] = 0;
			M.Hit = -1;
			const auto Travel = [&](Spot A, Spot B, double U)
			{
				if (U <= 0 || U >= 1) return;
				const Spot H{A.X + (B.X - A.X) * U, A.Z + (B.Z - A.Z) * U};
				const double S = Between(U, 0, .15) * (1 - Between(U, .88, 1));
				Put(M.Heap(WormHeaps::Ridge), H, R * 4.6, R * .75 * S, R * 2.4, -std::atan2(B.Z - A.Z, B.X - A.X));
				M.Dust(1, H.X, H.Z, .55 * S);
			};
			Travel(Out, Home, K / 3);
			if (K > 2.6 && K < 14.6)
			{
				const double Rise = Between(K, 2.7, 5.4) * (1 - Between(K, 11.6, 14.4)), Stir = std::max(Between(K, 2.5, 3.2) * (1 - Between(K, 5, 7.5)), Between(K, 11.4, 12) * (1 - Between(K, 13.6, 14.6)));
				Rear(M, Home, {CrowdX, CrowdZ}, K, Rise, Between(K, 5, 6.4) * (1 - Between(K, 10.3, 11.6)) * (.86 + .14 * std::sin(K * 5)));
				Put(M.Heap(WormHeaps::Out), Home, R * 3.5, R * .62 * Between(K, 2.5, 4) * (1 - Between(K, 13.4, 14.6)), R * 3.5);
				M.Dust(0, Home.X, Home.Z, std::max(Stir, .16 * Rise));
			}
			Travel(Home, Start, (K - 14.4) / 3);
			if (K > 17 && K < 24.6)
			{
				const double Rises = Leap(M, Start, End, R * 3.1, K - 17.2, 4.4, R * 14);
				Put(M.Heap(WormHeaps::Out), Start, R * 3.3, R * .55 * Between(K, 17, 17.6) * (1 - Between(K, 21, 24)), R * 3.3);
				Crater(M, End, 4.4);
				M.Dust(0, Start.X, Start.Z, Rises);
				M.Dust(1, End.X, End.Z, M.Hit > 0 ? 1 - Between(M.Hit, .8, 3) : 0);
			}
			Travel(End, Out, (K - 22.4) / 3.5);
		}

		void Leaps(Worm& M, const WormLeaps& Its)
		{
			const double R = M.Girth;
			const Spot A{Its.FromX, Its.FromZ}, B{Its.ToX, Its.ToZ};
			Rest(M, 9.8 * 1.3);
			M.Cells[WormPoints + 4][0] = float(T * .6);
			const double Rises = Leap(M, A, B, Its.High, std::fmod(T + Its.Lead, Its.Every), Its.Air, Its.Long);
			if (Rises > .01) Put(M.Heap(WormHeaps::Out), A, R * 3.3, R * .5 * Rises, R * 3.3);
			Crater(M, B, 4);
			M.Dust(0, A.X, A.Z, Rises);
			M.Dust(1, B.X, B.Z, M.Hit > 0 ? 1 - Between(M.Hit, .8, 3) : 0);
		}

		double Edge, CrowdX, CrowdZ, T = 0;
		std::vector<WormLeaps> Far;
		std::vector<Worm> Herd;
	};
}
