// When each spot of some words is written, as if a hand moved a pen along the strokes of their letters. The words are only known as a picture, so the strokes are found in there: every blot is thinned to a line one pixel wide, and the pen follows it, straight on where lines cross.
// It does not know in which order people learn to write a letter, only habits: from the top and the left, marks after their letter. Knows nothing about Unreal, so Tests/words.cpp can check it without.
#pragma once

#include "Lyrics.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <vector>

namespace Stage
{
	/** Where a letter stands, together with its marks. */
	struct LetterAt
	{
		size_t From = 0, To = 0; // bytes of the words, UTF-8
		float Left = 0, Right = 0, Top = 0, Bottom = 0; // pixels. All letters of a row have the same Top and Bottom
	};

	namespace Pen
	{
		struct Spot
		{
			int X = 0, Y = 0;
		};
		inline double Apart(Spot A, Spot B) { return std::hypot(double(A.X - B.X), double(A.Y - B.Y)); }

		/** A picture of yes and no, with an empty edge. */
		struct Sheet
		{
			int Wide = 0, High = 0;
			std::vector<uint8_t> On;
			Sheet(int InWide, int InHigh) : Wide(InWide), High(InHigh), On(size_t(InWide) * size_t(InHigh)) {}
			uint8_t& At(int X, int Y) { return On[size_t(Y) * size_t(Wide) + size_t(X)]; }
			uint8_t At(int X, int Y) const { return On[size_t(Y) * size_t(Wide) + size_t(X)]; }
			/** The eight round a spot, clockwise from the top. */
			std::array<uint8_t, 8> Round(int X, int Y) const { return {At(X, Y - 1), At(X + 1, Y - 1), At(X + 1, Y), At(X + 1, Y + 1), At(X, Y + 1), At(X - 1, Y + 1), At(X - 1, Y), At(X - 1, Y - 1)}; }
		};
		inline constexpr std::array<Spot, 8> Ways = {{{0, -1}, {1, -1}, {1, 0}, {1, 1}, {0, 1}, {-1, 1}, {-1, 0}, {-1, -1}}};

		/** How many lines leave a spot. */
		inline int Leaves(const std::array<uint8_t, 8>& Round)
		{
			int Out = 0;
			for (size_t I = 0; I < 8; I++) Out += !Round[I] && Round[(I + 1) % 8];
			return Out;
		}

		/** Takes the edge away until only a line is left. By Zhang and Suen, "A fast parallel algorithm for thinning digital patterns". */
		inline void Thin(Sheet& Its)
		{
			std::vector<Spot> Left, Gone;
			for (int Y = 1; Y < Its.High - 1; Y++) for (int X = 1; X < Its.Wide - 1; X++) if (Its.At(X, Y)) Left.push_back({X, Y});
			for (bool bMore = true; bMore;)
			{
				bMore = false;
				for (int Half = 0; Half < 2; Half++)
				{
					Gone.clear();
					for (const Spot S : Left)
					{
						const std::array<uint8_t, 8> R = Its.Round(S.X, S.Y);
						int Count = 0;
						for (const uint8_t V : R) Count += V;
						if (Count < 2 || Count > 6 || Leaves(R) != 1) continue;
						if (Half == 0 ? (R[0] && R[2] && R[4]) || (R[2] && R[4] && R[6]) : (R[0] && R[2] && R[6]) || (R[0] && R[4] && R[6])) continue;
						Gone.push_back(S);
					}
					for (const Spot S : Gone) Its.At(S.X, S.Y) = 0;
					bMore |= !Gone.empty();
					Left.erase(std::remove_if(Left.begin(), Left.end(), [&Its](Spot S) { return !Its.At(S.X, S.Y); }), Left.end());
				}
			}
		}

		/** A line between two places where lines meet or end. */
		struct Part
		{
			std::vector<Spot> Along;
			int From = -1, To = -1; // Nodes
			bool bDone = false;
		};

		/** How far the pen has gone when it comes to a spot. */
		struct Mark
		{
			Spot At;
			double Way = 0;
		};

		/** Follows the lines of one blot. Out: where the pen comes, in its order. Returns how far it goes. */
		inline double Follow(Sheet Its, std::vector<Mark>& Out)
		{
			double Area = 0, Long = 0;
			for (const uint8_t V : Its.On) Area += V;
			Thin(Its);
			std::vector<Spot> All;
			for (int Y = 1; Y < Its.High - 1; Y++) for (int X = 1; X < Its.Wide - 1; X++) if (Its.At(X, Y)) All.push_back({X, Y});
			Long = double(All.size());
			const double Broad = Area / std::max(1., Long); // about the width of the pen
			if (Long < std::max(3., Broad)) // a dot
			{
				for (const Spot S : All) Out.push_back({S, 0});
				return Broad;
			}

			// Nodes: ends, and places where three or more lines meet, which are often some spots beside each other
			std::vector<int> Node(Its.On.size(), -1);
			const auto Index = [&Its](Spot S) { return size_t(S.Y) * size_t(Its.Wide) + size_t(S.X); };
			std::vector<Spot> Nodes;
			std::vector<int> Same; // nodes that count as one
			const auto Root = [&Same](int N) { while (N >= 0 && Same[size_t(N)] != N) N = Same[size_t(N)]; return N; };
			for (const Spot S : All)
			{
				const int Lines = Leaves(Its.Round(S.X, S.Y));
				if (Lines == 2 || Lines == 0) continue;
				const int New = int(Nodes.size());
				Nodes.push_back(S);
				Same.push_back(New);
				Node[Index(S)] = New;
				for (const Spot W : Ways)
					if (const int Other = Node[Index({S.X + W.X, S.Y + W.Y})]; Other >= 0) Same[size_t(Root(Other))] = Root(New);
			}
			std::vector<uint8_t> Used(Its.On.size());
			std::vector<Part> Parts;
			const auto Walk = [&](Spot S, int From)
			{
				Part P;
				P.From = From;
				for (bool bOn = true; bOn;)
				{
					bOn = false;
					Used[Index(S)] = 1;
					P.Along.push_back(S);
					Spot Next;
					for (int Side = 0; Side < 2 && P.To < 0; Side++) // first straight up, down and to the sides, then across
						for (size_t W = size_t(Side); W < 8 && P.To < 0; W += 2)
						{
							const Spot N = {S.X + Ways[W].X, S.Y + Ways[W].Y};
							if (!Its.At(N.X, N.Y)) continue;
							if (const int Other = Node[Index(N)]; Other >= 0)
							{
								if (P.Along.size() > 2 || Root(Other) != Root(From)) P.To = Other;
							}
							else if (!Used[Index(N)] && !bOn)
							{
								bOn = true;
								Next = N;
							}
						}
					if (P.To >= 0) break;
					S = Next;
				}
				Parts.push_back(P);
			};
			for (size_t N = 0; N < Nodes.size(); N++)
				for (const Spot W : Ways)
				{
					const Spot S = {Nodes[N].X + W.X, Nodes[N].Y + W.Y};
					if (Its.At(S.X, S.Y) && Node[Index(S)] < 0 && !Used[Index(S)]) Walk(S, int(N));
				}
			for (const Spot S : All) // a ring, which has no nodes. It begins at its top
				if (Node[Index(S)] < 0 && !Used[Index(S)])
				{
					Nodes.push_back(S);
					Same.push_back(int(Nodes.size()) - 1);
					Walk(S, int(Nodes.size()) - 1);
					Parts.back().To = Parts.back().From;
				}
			const auto Meets = [&](int N) // how many parts come to a node
			{
				int Count = 0;
				for (const Part& P : Parts) Count += (Root(P.From) == Root(N)) + (P.To >= 0 && Root(P.To) == Root(N));
				return Count;
			};
			for (Part& P : Parts) // short ones: between two nodes they are one place, and with a loose end only a corner of a thick line
			{
				if (P.To >= 0 && Root(P.From) != Root(P.To) && double(P.Along.size()) < Broad * .8 && Meets(P.From) > 1 && Meets(P.To) > 1)
				{
					Same[size_t(Root(P.From))] = Root(P.To);
					P.bDone = true;
				}
				else if (Parts.size() > 1 && double(P.Along.size()) < Broad * .7 && (P.To < 0 || Meets(P.From) == 1 || Meets(P.To) == 1)) P.bDone = true;
			}

			const auto Begins = [](Spot S) { return double(S.Y) + .35 * double(S.X); }; // the least of it is where a pen begins
			const size_t Far = size_t(std::max(2., Broad)); // to see where a line goes
			const auto Straight = [&](const Part& P, bool bBack, double DX, double DY) // from -1, back, to 1, straight on
			{
				const std::vector<Spot>& A = P.Along;
				const size_t K = std::min(Far, A.size() - 1);
				const Spot S = bBack ? A.back() : A.front(), T = bBack ? A[A.size() - 1 - K] : A[K];
				const double X = T.X - S.X, Y = T.Y - S.Y, L = std::hypot(X, Y) * std::hypot(DX, DY);
				return L > 0 ? (X * DX + Y * DY) / L : 0.;
			};
			double Way = 0;
			Spot Last;
			bool bFirst = true;
			while (true)
			{
				int Best = -1;
				bool bBack = false;
				double Least = 1e9;
				for (size_t I = 0; I < Parts.size(); I++)
				{
					const Part& P = Parts[I];
					if (P.bDone) continue;
					for (int B = 0; B < 2; B++)
					{
						const int N = B ? P.To : P.From;
						const bool bLoose = N < 0 || Meets(N) == 1, bLoop = P.To >= 0 && Root(P.From) == Root(P.To);
						// a letter such as e or b in Thai begins with its loop, unless its loose end is further up
						const double Score = Begins(B ? P.Along.back() : P.Along.front()) + (bFirst && !bLoose && !bLoop ? 2 * Broad : 0);
						if (Score < Least)
						{
							Least = Score;
							Best = int(I);
							bBack = B == 1;
						}
					}
				}
				if (Best < 0) break;
				bool bNew = true;
				while (Best >= 0)
				{
					Part& P = Parts[size_t(Best)];
					P.bDone = true;
					std::vector<Spot> A = P.Along;
					if (bBack) std::reverse(A.begin(), A.end());
					if (!bFirst) Way += Apart(Last, A[0]) * (bNew ? .35 : 1); // a pen in the air is faster
					for (size_t I = 0; I < A.size(); I++)
					{
						if (I > 0) Way += Apart(A[I - 1], A[I]);
						Out.push_back({A[I], Way});
					}
					Last = A.back();
					bFirst = bNew = false;
					const Spot Before = A[A.size() - 1 - std::min(Far, A.size() - 1)];
					const int Here = Root(bBack ? P.From : P.To);
					Best = -1;
					double Most = -.75; // nobody goes back on the same line
					if (Here >= 0) for (size_t I = 0; I < Parts.size(); I++)
					{
						if (Parts[I].bDone) continue;
						for (int B = 0; B < 2; B++)
						{
							if (Root(B ? Parts[I].To : Parts[I].From) != Here) continue;
							const double T = Straight(Parts[I], B == 1, double(Last.X - Before.X), double(Last.Y - Before.Y));
							if (T <= Most) continue;
							Most = T;
							Best = int(I);
							bBack = B == 1;
						}
					}
				}
			}
			return Way + Broad / 2;
		}
	}

	/** When each spot of the ink is written, in seconds after the line has begun. -1 where there is none. On is not 0 where there is ink; Shrunk: how many pixels of the letters' places are one of it. */
	inline std::vector<float> WrittenAt(const Pen::Sheet& On, const std::vector<LetterAt>& Letters, const Line& Its, float Shrunk)
	{
		using namespace Pen;
		std::vector<float> Out(On.On.size(), -1.f);
		if (Letters.empty()) return Out;

		struct Blot
		{
			std::vector<Spot> Spots;
			size_t Letter = 0;
			double Middle = 0, Long = 0; // Middle: how far down. Long: the way of the pen
			std::vector<Mark> Marks;
		};
		std::vector<Blot> Blots;
		std::vector<uint8_t> Seen(On.On.size());
		const auto Index = [&On](Spot S) { return size_t(S.Y) * size_t(On.Wide) + size_t(S.X); };
		const auto Inside = [&On](Spot S) { return S.X >= 0 && S.Y >= 0 && S.X < On.Wide && S.Y < On.High; };
		/** Spots that hang together, among those that Belongs allows. */
		const auto Collect = [&](Spot First, auto&& Belongs)
		{
			std::vector<Spot> Spots = {First};
			Seen[Index(First)] = 1;
			for (size_t I = 0; I < Spots.size(); I++)
				for (const Spot W : Ways)
				{
					const Spot N = {Spots[I].X + W.X, Spots[I].Y + W.Y};
					if (!Inside(N) || Seen[Index(N)] || !Belongs(N)) continue;
					Seen[Index(N)] = 1;
					Spots.push_back(N);
				}
			return Spots;
		};
		const auto Add = [&](std::vector<Spot>&& Spots, size_t Letter)
		{
			int Left = On.Wide, Right = 0, Top = On.High, Bottom = 0;
			for (const Spot S : Spots)
			{
				Left = std::min(Left, S.X);
				Right = std::max(Right, S.X);
				Top = std::min(Top, S.Y);
				Bottom = std::max(Bottom, S.Y);
			}
			Sheet Own(Right - Left + 3, Bottom - Top + 3);
			for (const Spot S : Spots) Own.At(S.X - Left + 1, S.Y - Top + 1) = 1;
			Blot New;
			New.Letter = Letter;
			New.Middle = (Top + Bottom) / 2.;
			New.Long = Follow(Own, New.Marks);
			for (Mark& M : New.Marks) M.At = {M.At.X + Left - 1, M.At.Y + Top - 1};
			New.Spots = std::move(Spots);
			Blots.push_back(std::move(New));
		};
		std::vector<int> Whose(On.On.size(), -1);
		for (int Y = 0; Y < On.High; Y++) for (int X = 0; X < On.Wide; X++)
		{
			if (!On.At(X, Y) || Seen[Index({X, Y})]) continue;
			std::vector<Spot> Spots = Collect({X, Y}, [&On](Spot N) { return On.At(N.X, N.Y) != 0; });
			double Middle = 0;
			for (const Spot S : Spots) Middle += S.Y / double(Spots.size());
			const auto Off = [&](const LetterAt& L) { return std::fabs((L.Top + L.Bottom) / 2 / Shrunk - float(Middle)); };
			float Row = 1e9f;
			for (const LetterAt& L : Letters) Row = std::min(Row, Off(L));
			/** The letter in whose place a spot is. The places lean to the right, as the letters do. */
			const auto At = [&](Spot S)
			{
				size_t Best = 0;
				float Least = 1e9f;
				for (size_t I = 0; I < Letters.size(); I++)
				{
					const LetterAt& L = Letters[I];
					if (Off(L) > Row + 1 || Its.Words[L.From] == ' ') continue;
					const float Place = (float(S.X) + .5f) * Shrunk + ((float(S.Y) + .5f) * Shrunk - (L.Top * .4f + L.Bottom * .6f)) * .17f, Away = std::max(L.Left - Place, Place - L.Right);
					if (Away < Least) { Least = Away; Best = I; }
				}
				return Best;
			};
			std::vector<double> Share(Letters.size());
			for (const Spot S : Spots)
			{
				Whose[Index(S)] = int(At(S));
				Share[size_t(Whose[Index(S)])] += 1. / double(Spots.size());
			}
			const size_t Most = size_t(std::max_element(Share.begin(), Share.end()) - Share.begin());
			if (std::count_if(Share.begin(), Share.end(), [](double V) { return V > .15; }) < 2)
			{
				Add(std::move(Spots), Most);
				continue;
			}
			// Letters that touch are taken apart. What is only a corner stays with the letter that it hangs on
			for (const Spot S : Spots)
			{
				if (Share[size_t(Whose[Index(S)])] <= .15) Whose[Index(S)] = int(Most);
				Seen[Index(S)] = 0;
			}
			for (const Spot S : Spots)
				if (!Seen[Index(S)]) Add(Collect(S, [&](Spot N) { return On.At(N.X, N.Y) && Whose[Index(N)] == Whose[Index(S)]; }), size_t(Whose[Index(S)]));
		}
		std::vector<double> Largest(Letters.size());
		for (const Blot& B : Blots) Largest[B.Letter] = std::max(Largest[B.Letter], double(B.Spots.size()));
		std::stable_sort(Blots.begin(), Blots.end(), [&Largest](const Blot& A, const Blot& B)
		{
			if (A.Letter != B.Letter) return A.Letter < B.Letter;
			const bool bA = double(A.Spots.size()) >= Largest[A.Letter], bB = double(B.Spots.size()) >= Largest[B.Letter];
			return bA != bB ? bA : A.Middle > B.Middle; // the letter, then its marks from the lowest to the highest
		});

		for (size_t B = 0; B < Blots.size(); B++) for (const Spot S : Blots[B].Spots) Whose[Index(S)] = int(B); // from here on the blot, not the letter

		// The pen moves evenly through a word, or through whatever has a time of its own
		const auto Begins = [&](size_t L)
		{
			if (L == 0 || Its.Words[Letters[L - 1].From] == ' ') return true;
			return Its.bKnown && std::any_of(Its.Sung.begin(), Its.Sung.end(), [&](const Knot& K) { return K.Byte == Letters[L].From; });
		};
		for (size_t From = 0, To = 0; From < Letters.size(); From = To)
		{
			for (To = From + 1; To < Letters.size() && !Begins(To); To++) {}
			size_t End = Letters[To - 1].To;
			while (End > Letters[From].From && Its.Words[End - 1] == ' ') End--;
			double All = 0;
			Spot Last;
			bool bAny = false;
			const double Start = SungAt(Its, Letters[From].From, true), Takes = std::max(.05, SungAt(Its, End, false) - Start);
			for (int Pass = 0; Pass < 2; Pass++) // first how long the way is, then when the pen is where
			{
				double Way = 0;
				bAny = false;
				for (Blot& B : Blots)
				{
					if (B.Letter < From || B.Letter >= To || B.Marks.empty()) continue;
					if (bAny) Way += .35 * Apart(Last, B.Marks.front().At);
					bAny = true;
					if (Pass == 1)
					{
						std::vector<Spot> Next;
						for (const Mark& M : B.Marks)
						{
							Out[Index(M.At)] = float(Start + Takes * (Way + M.Way) / std::max(1., All));
							Next.push_back(M.At);
						}
						for (size_t I = 0; I < Next.size(); I++) // the line is as thick as the letter
							for (const Spot W : Ways)
							{
								const Spot N = {Next[I].X + W.X, Next[I].Y + W.Y};
								if (!Inside(N) || Whose[Index(N)] != Whose[Index(Next[I])] || Out[Index(N)] >= 0) continue;
								Out[Index(N)] = Out[Index(Next[I])];
								Next.push_back(N);
							}
					}
					Way += B.Long;
					Last = B.Marks.back().At;
				}
				All = Way;
			}
		}
		return Out;
	}
}
