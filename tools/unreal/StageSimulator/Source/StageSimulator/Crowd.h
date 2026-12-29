// The people around the stage: who they are, where they walk and how they dance, as in packages/renderer/src/crowd.ts of the page, number for number.
// Knows nothing about Unreal, so Tests/crowd.cpp can compare it with the page. Shaders/Crowd.ush bends a body by the table that comes out of here.
// Places are as on the page: metres, x to the audience's right, z towards the audience.
#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <initializer_list>
#include <utility>
#include <vector>

namespace Stage
{
/** So many can be there at once, and so many cells of four numbers describe one of them: 0 to 3 joints, 4 colour and pattern of their LEDs, 5 the second colour and its pace, 6 top, 7 trousers, 8 skin, 9 hair, 10 second cloth, 11 what they wear (a bit for each CrowdWear, only here and not on the page) and what is bare, 12 build, 13 place, turn and size. */
static constexpr int CrowdPeople = 110, CrowdDancers = 2, CrowdRows = CrowdPeople + CrowdDancers, CrowdCells = 14; // the dancers of a theme come after the people
static constexpr double CrowdBeats = 2.03, CrowdLongestStep = .1; // a second, and seconds: after a hitch nobody leaps

/** Things that somebody can wear, each a mesh of its own. */
enum class CrowdWear
{
	Brim, Beanie, Hair, Afro, Mohawk, Ears, Skirt, Coat, Scarf, Beard, Shades, Pack, Neck, Belt, Wrists, Ankles, Band, Hems, Halo, Specs, Staff, Spine, Tutu, Bun, Bikini // as a number of 32 bits in the table, those from here on fit only without the Brim
};

enum class CrowdKind { Floor, Far, Chat };

/** Where somebody can stand. Friends stand round the middle of their group. */
struct CrowdSpot
{
	double X, Z;
	CrowdKind Kind;
	double MiddleX = 0, MiddleZ = 0;
	int Who = -1;
};

using CrowdColour = std::array<double, 3>;

/** What a dancer of a theme looks like. */
struct CrowdStar
{
	CrowdColour Skin, Hair, Cloth, Glow;
};

/** What the page has worked out for this stage. */
struct CrowdPlan
{
	std::vector<uint8_t> Solid; // the walking map, see CrowdMap: 1 where nobody can walk
	std::vector<CrowdSpot> Spots;
	double FocusX = 0, FocusZ = 0; // what they look at
	int Most = 0;
	int64_t Seed = 1;
	std::vector<std::pair<double, double>> Busy; // hours, and how many of them are out then
	std::vector<CrowdColour> Skins, Hairs, Tops, Trousers, Coats, Leds;
	std::vector<CrowdStar> Stars; // one for each dancer
	uint32_t StarsWear = 0;       // a bit for each CrowdWear
	std::vector<int> Show;        // their dances, one after the other, by the numbers of CrowdMoves
};

// ---- Ways of moving ----
/** 0 lean to the side, 1 lean back, 2 jump, 3 twist, 4 to 6 left arm (ahead, out, elbow), 7 nod, 8 to 10 right arm, 11 head turned, 12 and 13 left hip and knee, 14 and 15 right hip and knee. */
using CrowdJoints = std::array<float, 16>;

/** T counts beats. K and Q are the person's own numbers from 0 to 1, E is how much energy they have. */
class CrowdMoves
{
public:
	static constexpr int Dances = 9, Chat = 9;

	static void Do(int Move, CrowdJoints& J, double T, double K, double Q, double E)
	{
		using std::abs, std::cos, std::sin;
		switch (Move)
		{
		case 0: // sway
		{
			const double S = sin(T * Pi * .5), C = cos(T * Pi * .5);
			Set(J, 0, .1 * S * E); Set(J, 3, .16 * C); Set(J, 1, -.04); Set(J, 7, -.06 + .05 * sin(T * Pi)); Set(J, 11, .3 * sin(T * .4 + K * 6));
			Arms(J, .25 + .2 * S, .18, .7 + .5 * Q, .25 - .2 * S, .18, .7 + .4 * K);
			Knees(J, .16 + .14 * S * E, .16 - .14 * S * E);
			break;
		}
		case 1: // hands in the air
		{
			const double B = abs(sin(T * Pi));
			Set(J, 2, .07 * B * E); Set(J, 1, .05); Set(J, 7, .22); Set(J, 0, .05 * sin(T * Pi * .5));
			Arms(J, 2.6 + .25 * sin(T * Pi * 2), .25 + .2 * Q, .3 + .3 * B, 2.7 + .25 * sin(T * Pi * 2 + .6), .2 + .25 * K, .25 + .3 * B);
			Knees(J, .3 * (1 - B), .3 * (1 - B));
			break;
		}
		case 2: // pump
		{
			const double B = .5 + .5 * sin(T * Pi * 2), S = sin(T * Pi);
			Set(J, 0, .06 * S); Set(J, 3, .22 * S * E); Set(J, 7, -.12 * B);
			Arms(J, .5, .12, 1.5, 2.2 + .55 * B * E, .12, .9 - .7 * B);
			if (Q > .5)
				for (size_t I = 4; I < 7; I++) std::swap(J[I], J[I + 4]);
			Knees(J, .2 + .2 * B, .2 + .1 * B, .05);
			break;
		}
		case 3: // shuffle
		{
			const double A = sin(T * Pi), L = Up(A), R = Up(-A);
			Set(J, 2, .025 * abs(cos(T * Pi))); Set(J, 1, -.12); Set(J, 3, .15 * A);
			Arms(J, .5 - .7 * A * E, .15, 1.5, .5 + .7 * A * E, .15, 1.5);
			Set(J, 12, .75 * L * E - .25 * R); Set(J, 13, 1.1 * L * E + .1); Set(J, 14, .75 * R * E - .25 * L); Set(J, 15, 1.1 * R * E + .1); Set(J, 7, .05);
			break;
		}
		case 4: // flow
		{
			const double U = T * .5 * Pi;
			Set(J, 0, .16 * sin(U * .5) * E); Set(J, 1, .08 * sin(U * .37 + 1)); Set(J, 3, .4 * sin(U * .5 + .7) * E); Set(J, 7, .18); Set(J, 11, .4 * sin(U * .5));
			Arms(J, 1.4 + .9 * sin(U * .5), .55 + .4 * sin(U * .5 + 1), .5 + .4 * sin(U + .5), 1.4 + .9 * sin(U * .5 + 2 + K), .55 + .4 * sin(U * .5 + 3), .5 + .4 * sin(U + 2));
			Knees(J, .2 + .18 * sin(U * .5), .2 - .18 * sin(U * .5));
			break;
		}
		case 5: // nod
		{
			const double B = .5 + .5 * cos(T * Pi * 2);
			const bool bDrink = .9 * K > .4;
			Set(J, 7, -.2 * B); Set(J, 1, -.03 * B); Set(J, 3, .1 * sin(T * .3 + K * 6));
			Arms(J, .12, .1, Q > .5 ? 1.9 : .3, bDrink ? .55 : .1, .08, bDrink ? 1.5 : .3);
			Knees(J, .1 * B, .04 + .1 * B);
			break;
		}
		case 6: // stomp
		{
			const double A = sin(T * Pi), L = Up(A), R = Up(-A);
			Set(J, 1, -.3 * E); Set(J, 7, -.15 - .15 * abs(cos(T * Pi))); Set(J, 0, .08 * A);
			Arms(J, .9 + .5 * R, .3, 1.3, .9 + .5 * L, .3, 1.3);
			Set(J, 12, .95 * L * E + .15); Set(J, 13, 1.2 * L * E + .25); Set(J, 14, .95 * R * E + .15); Set(J, 15, 1.2 * R * E + .25);
			break;
		}
		case 7: // wave
		{
			const double S = sin(T * Pi * .5);
			const bool bBoth = Q > .4;
			Set(J, 0, .13 * S * E); Set(J, 7, .15);
			Arms(J, 2.95, .1 + .3 * S, .15, bBoth ? 2.95 : .3, bBoth ? .1 - .3 * S : .15, bBoth ? .15 : 1);
			Knees(J, .1 + .1 * S, .1 - .1 * S);
			break;
		}
		case 8: // twist
		{
			const double S = sin(T * Pi), D = .45 + .25 * sin(T * Pi * .25 + K * 6);
			Set(J, 3, .5 * S * E); Set(J, 1, -.08); Set(J, 11, -.35 * S * E);
			Arms(J, .7 + .5 * S, .35, 1.3, .7 - .5 * S, .35, 1.3);
			Knees(J, D, D);
			break;
		}
		default: // talking with friends
		{
			const double S = sin(T * .9 + K * 9);
			Set(J, 0, .04 * sin(T * .35 + K * 7)); Set(J, 7, .06 * sin(T * 1.3 + Q * 5)); Set(J, 11, .35 * sin(T * .28 + Q * 9));
			Arms(J, .3 + .25 * Up(S), .12, 1.1 + .5 * Up(S), .12, .1, Q > .5 ? 1.5 : .25);
			Knees(J, .04, .14);
		}
		}
	}

	/** Phase: of the step. V: metres a second. */
	static void Walk(CrowdJoints& J, double Phase, double V, double K)
	{
		const double S = std::sin(Phase), A = std::min(.55, .36 * V);
		J.fill(0);
		Set(J, 1, -.05); Set(J, 3, .1 * S); Set(J, 7, .03); Set(J, 12, A * S); Set(J, 14, -A * S);
		Set(J, 13, .12 + .75 * A * 1.6 * Up(std::cos(Phase))); Set(J, 15, .12 + .75 * A * 1.6 * Up(-std::cos(Phase)));
		Arms(J, -A * .9 * S, .07, .3 + .3 * K, A * .9 * S, .07, .3 + .3 * (1 - K));
	}

	static constexpr double Pi = 3.141592653589793;
	static void Set(CrowdJoints& J, size_t I, double V) { J[I] = float(V); }

private:
	static double Up(double V) { return std::max(0., V); }
	static void Arms(CrowdJoints& J, double A, double B, double C, double D, double E, double F) { Set(J, 4, A); Set(J, 5, B); Set(J, 6, C); Set(J, 8, D); Set(J, 9, E); Set(J, 10, F); }
	static void Knees(CrowdJoints& J, double L, double R, double Spread = 0) { Set(J, 12, L * .5 + Spread); Set(J, 13, L); Set(J, 14, R * .5 - Spread); Set(J, 15, R); }
};

// ---- Where they can walk ----
struct CrowdPoint
{
	double X, Z;
};

class CrowdMap
{
public:
	static constexpr int Side = 420;        // cells from edge to edge
	static constexpr double Cell = .3, Half = Cell * Side / 2, MiddleZ = 6; // metres

	explicit CrowdMap(const std::vector<uint8_t>& InSolid) : Bare(InSolid), Wide(size_t(Side * Side)), Cost(size_t(Side * Side)), Came(size_t(Side * Side))
	{
		Bare.resize(size_t(Side * Side));
		Lay({});
	}

	/** Marks where nobody can walk: the stage, and what a theme has put there, each with x, z and how far it reaches. */
	void Lay(const std::vector<std::array<double, 3>>& Stands)
	{
		Solid = Bare;
		for (const auto& [X, Z, Far] : Stands)
			for (int J = int(std::floor((Z - Far - MiddleZ + Half) / Cell)); J <= int(std::floor((Z + Far - MiddleZ + Half) / Cell)); J++)
				for (int I = int(std::floor((X - Far + Half) / Cell)); I <= int(std::floor((X + Far + Half) / Cell)); I++)
					if (I >= 0 && J >= 0 && I < Side && J < Side && std::hypot((I + .5) * Cell - Half - X, (J + .5) * Cell - Half + MiddleZ - Z) <= Far) Solid[size_t(J * Side + I)] = 1;
		std::fill(Wide.begin(), Wide.end(), uint8_t(0));
		for (int K = 0; K < Side * Side; K++) // nobody plans a way that touches something
			for (int I = -1; I <= 1 && Solid[size_t(K)]; I++)
				for (int J = -1; J <= 1; J++)
					if (const int C = K + I + J * Side; C >= 0 && C < Side * Side) Wide[size_t(C)] = 1;
	}

	/** The number of a cell, or -1 outside. */
	static int At(double X, double Z)
	{
		const int I = int(std::floor((X + Half) / Cell)), J = int(std::floor((Z - MiddleZ + Half) / Cell));
		return I < 0 || J < 0 || I >= Side || J >= Side ? -1 : J * Side + I;
	}
	bool IsSolid(int C) const { return C >= 0 && Solid[size_t(C)]; }

	/** The shortest way round everything that is in the way, then straightened. */
	std::vector<CrowdPoint> Way(CrowdPoint From, CrowdPoint To)
	{
		const std::vector<CrowdPoint> Straight = {To};
		if (Sees(From, To)) return Straight;
		const int First = At(From.X, From.Z), Last = At(To.X, To.Z);
		if (First < 0 || Last < 0) return Straight;
		std::fill(Cost.begin(), Cost.end(), 1e9f);
		Cost[size_t(First)] = 0;
		Came[size_t(First)] = -1;
		Heap.assign(1, {0., First});
		const auto Left = [&](int C) { return 1.5 * std::hypot(double(C % Side - Last % Side), double(C / Side - Last / Side)); };
		bool bFound = false;
		for (int N = 0; !Heap.empty() && N < 60000; N++)
		{
			const auto [F, C] = Pop();
			if (C == Last)
			{
				bFound = true;
				break;
			}
			if (F > double(Cost[size_t(C)]) + Left(C) + .01) continue;
			for (const int D : {1, -1, Side, -Side, Side + 1, Side - 1, 1 - Side, -1 - Side})
			{
				const int Next = C + D;
				if (Next < 0 || Next >= Side * Side || std::abs(Next % Side - C % Side) > 1 || (Wide[size_t(Next)] && Next != Last && !Wide[size_t(C)])) continue;
				const double So = double(Cost[size_t(C)]) + (std::abs(D) == 1 || std::abs(D) == Side ? 1 : 1.414) * (Wide[size_t(Next)] ? 6 : 1);
				if (So >= double(Cost[size_t(Next)])) continue;
				Cost[size_t(Next)] = float(So);
				Came[size_t(Next)] = C;
				Push({So + Left(Next), Next});
			}
		}
		if (!bFound) return Straight;
		std::vector<CrowdPoint> All = Straight, Out;
		for (int C = Came[size_t(Last)]; C >= 0; C = Came[size_t(C)]) All.push_back({(C % Side + .5) * Cell - Half, (C / Side + .5) * Cell - Half + MiddleZ});
		std::reverse(All.begin(), All.end());
		CrowdPoint Here = From;
		for (size_t I = 0; I + 1 < All.size();)
		{
			size_t J = std::min(All.size() - 1, I + 60);
			while (J > I + 1 && !Sees(Here, All[J])) J--;
			Out.push_back(All[J]);
			Here = All[J];
			I = J;
		}
		return Out.empty() ? Straight : Out;
	}

private:
	using Entry = std::pair<double, int>;

	bool Sees(CrowdPoint A, CrowdPoint B) const
	{
		const int N = int(std::ceil(std::hypot(B.X - A.X, B.Z - A.Z) / .15));
		for (int I = 0; N > 0 && I <= N; I++)
			if (const int C = At(A.X + (B.X - A.X) * I / N, A.Z + (B.Z - A.Z) * I / N); C < 0 || Wide[size_t(C)]) return false;
		return true;
	}
	void Push(Entry E)
	{
		size_t I = Heap.size();
		Heap.push_back(E);
		while (I)
		{
			const size_t Above = (I - 1) / 2;
			if (Heap[Above].first <= E.first) break;
			Heap[I] = Heap[Above];
			I = Above;
		}
		Heap[I] = E;
	}
	Entry Pop()
	{
		const Entry Top = Heap.front(), E = Heap.back();
		Heap.pop_back();
		if (Heap.empty()) return Top;
		size_t I = 0;
		for (;;)
		{
			size_t C = 2 * I + 1;
			if (C >= Heap.size()) break;
			if (C + 1 < Heap.size() && Heap[C + 1].first < Heap[C].first) C++;
			if (Heap[C].first >= E.first) break;
			Heap[I] = Heap[C];
			I = C;
		}
		Heap[I] = E;
		return Top;
	}

	std::vector<uint8_t> Bare, Solid, Wide; // Bare: without what a theme puts there
	std::vector<float> Cost;
	std::vector<int> Came;
	std::vector<Entry> Heap;
};

// ---- The people ----
/** An island: its middle and its size in metres. */
struct CrowdBeach
{
	double X = 0, Z = 0, Radius = 0;
};

class Crowd
{
public:
	explicit Crowd(CrowdPlan InPlan) : Plan(std::move(InPlan)), Map(Plan.Solid), Seed(Plan.Seed), Folk(size_t(CrowdPeople)), Table(size_t(CrowdRows * CrowdCells * 4)) {}

	/** Dt: seconds, 0 while time stands still. Beat: how many beats they have danced. Amount: from 0 to 1. EyeX, EyeY and EyeZ: the camera, which they make way for. */
	void Update(double Dt, double Beat, double Hour, double Amount, double EyeX, double EyeY, double EyeZ)
	{
		const int Want = int(std::floor(Plan.Most * Amount * HowBusy(Hour) + .5));
		int Here = 0;
		for (const Person& P : Folk) Here += P.bOn && !P.bLeaves;
		if (!bBegan) Begin(Want);
		Wait -= Dt;
		if (Wait <= 0) ComeAndGo(Want - Here);
		Plans = 0;
		Out = 0;
		for (int I = 0; I < CrowdPeople; I++)
		{
			if (Folk[size_t(I)].bOn) Move(I, Dt, Beat, EyeX, EyeY, EyeZ);
			else std::fill_n(CellsOf(I) + 13 * 4, 4, 0.f);
		}
		for (size_t I = 0; I < Podiums.size(); I++) Perform(int(I), Beat);
	}

	/** Where the people come from and go to: the beach of an island, or nothing for the edge of the plain. Dancers: x, the height and z of their podiums. Nobody is left standing in the sea. */
	void SettleOn(const CrowdBeach* InBeach, const std::vector<std::array<double, 3>>& InPodiums, const std::vector<std::array<double, 3>>& Stands)
	{
		Map.Lay(Stands);
		Standing = Stands;
		bBeach = InBeach != nullptr;
		if (InBeach) Beach = *InBeach;
		Podiums = InPodiums;
		Podiums.resize(std::min({Podiums.size(), size_t(CrowdDancers), Plan.Show.empty() ? size_t(0) : Plan.Stars.size()}));
		bChanged = true;
		std::fill(Table.begin() + CrowdPeople * CrowdCells * 4, Table.end(), 0.f);
		for (size_t I = 0; I < Podiums.size(); I++)
		{
			const CrowdStar& Star = Plan.Stars[I];
			float* Cell = CellsOf(CrowdPeople + int(I));
			const auto Put = [Cell](int Which, const CrowdColour& C, double Last) { for (int N = 0; N < 4; N++) Cell[Which * 4 + N] = float(N < 3 ? C[size_t(N)] : Last); };
			Put(4, Star.Glow, 0);
			Put(5, Star.Glow, 1);
			for (const int Which : {6, 7, 8}) Put(Which, Star.Skin, 0);
			Put(9, Star.Hair, 0);
			Put(10, Star.Cloth, 0);
			Put(11, {double(Plan.StarsWear), 0, 1}, 1);
			Put(12, {.88, 1.02, .84}, .92);
		}
		for (Person& P : Folk)
		{
			if (!P.bOn) continue;
			const CrowdPoint Here = Ashore({P.X, P.Z});
			P.X = Here.X;
			P.Z = Here.Z;
			if (P.bLeaves)
			{
				const CrowdPoint To = Ashore({P.GoesX, P.GoesZ});
				P.GoesX = To.X;
				P.GoesZ = To.Z;
			}
			P.Path.clear();
		}
	}

	/** Four numbers a cell, then the next cell, then the next person. */
	const std::vector<float>& Cells() const { return Table; }
	/** How many are there, also those on their way in or out. */
	int Number() const { return Out; }
	/** Whether somebody has come or gone since the last call, so that it has to be asked again who wears what. */
	bool TakeChanged() { return std::exchange(bChanged, false); }
	bool IsOn(int I) const { return I < CrowdPeople ? Folk[size_t(I)].bOn : size_t(I - CrowdPeople) < Podiums.size(); }
	/** How many dance on a podium. */
	int Dancers() const { return int(Podiums.size()); }
	/** Where somebody is. */
	CrowdPoint Place(int I) const { return {Folk[size_t(I)].X, Folk[size_t(I)].Z}; }
	/** Where nobody can walk. */
	const CrowdMap& Ways() const { return Map; }
	/** How many are out at an hour, from 0 to 1. */
	double HowBusy(double Hour) const
	{
		size_t I = 1;
		while (I + 1 < Plan.Busy.size() && Hour > Plan.Busy[I].first) I++;
		const auto &A = Plan.Busy[I - 1], &B = Plan.Busy[I];
		return A.second + (B.second - A.second) * (Hour - A.first) / (B.first - A.first);
	}
	bool Wears(int I, int What) const { return (I < CrowdPeople ? Folk[size_t(I)].Wearing : Plan.StarsWear) >> What & 1; }

private:
	struct Person
	{
		// what they are like
		uint32_t Wearing = 0;
		double Size = 1, K = 0, Q = 0, Lag = 0, Half = 1, Energy = 1, Pace = 1;
		std::array<int, 3> Moves{};
		// what they do
		bool bOn = false, bLeaves = false, bStays = false; // bStays: is at the spot
		int Spot = -1;
		double X = 0, Z = 0, GoesX = 0, GoesZ = 0, VX = 0, VZ = 0, Yaw = 0, Walks = 0, Phase = 0, Grown = 0, Stay = 0, Next = 0, Mix = 1, Slow = 0;
		int Now = 0, Was = 0; // of Moves
		std::vector<CrowdPoint> Path; // empty: none yet
	};

	double Chance() { return double(Seed = Seed * 16807 % 2147483647) / 2147483647; }
	bool Happens(double Share) { return Chance() < Share; }
	size_t OneOf(size_t Many) { return size_t(std::floor(Chance() * double(Many))); }
	template <class T> const T& Pick(const std::vector<T>& From) { return From[OneOf(From.size())]; }
	float* CellsOf(int I) { return Table.data() + I * CrowdCells * 4; }

	/** Somebody new. Nobody gets the same mix twice. */
	void Dress(int I)
	{
		using W = CrowdWear;
		Person P;
		const auto Has = [&P](W What) { return bool(P.Wearing >> int(What) & 1); };
		const auto Wear = [&P](W What) { P.Wearing |= 1u << int(What); };
		const size_t Glow = OneOf(Plan.Leds.size());
		size_t Other = OneOf(Plan.Leds.size());
		if (Other == Glow) Other = (Glow + 4) % Plan.Leds.size();

		constexpr int None = -1;
		constexpr int Heads[] = {int(W::Hair), int(W::Hair), int(W::Bun), int(W::Afro), int(W::Beanie), int(W::Brim), int(W::Brim), int(W::Mohawk), None, int(W::Hair)};
		const int Head = Heads[OneOf(std::size(Heads))];
		if (Head != None) Wear(W(Head));
		if (Head == int(W::Brim) && Happens(.6)) Wear(W::Band);
		if ((Head == int(W::Hair) || Head == int(W::Bun)) && Happens(.3)) Wear(W::Ears);

		enum { Plain, Skirt, Tutu, Coat, Shorts };
		constexpr int Outfits[] = {Plain, Plain, Skirt, Tutu, Coat, Coat, Shorts, Shorts, Plain};
		const int Outfit = Outfits[OneOf(std::size(Outfits))];
		const bool bBareArms = Outfit != Coat && Happens(.55), bBareLegs = Outfit == Shorts || Outfit == Tutu || (Outfit == Skirt && Happens(.7));
		if (Outfit == Skirt) Wear(W::Skirt);
		if (Outfit == Tutu) Wear(W::Tutu);
		if (Outfit == Coat) Wear(W::Coat);
		if (Outfit == Coat && Happens(.65)) Wear(W::Hems);
		if (Happens(.18)) Wear(W::Scarf);
		if (Happens(.22) && Outfit != Tutu && Outfit != Skirt) Wear(W::Beard);
		if (Happens(.2)) Wear(Happens(.5) ? W::Specs : W::Shades);
		if (Outfit != Coat && Happens(.2)) Wear(W::Pack);

		int Lit = 0;
		const std::pair<W, double> Lamps[] = {{W::Neck, .34}, {W::Belt, .24}, {W::Wrists, .4}, {W::Ankles, .3}, {W::Halo, .1}, {W::Spine, Outfit == Coat ? 0 : .16}};
		for (const auto& [What, Share] : Lamps)
			if (Happens(Share) && Lit < 3)
			{
				Wear(What);
				Lit++;
			}
		if (!Lit && !Has(W::Band) && !Has(W::Ears) && !Has(W::Hems) && !Has(W::Mohawk) && !Has(W::Tutu) && !Has(W::Pack) && Happens(.85))
		{
			constexpr W Any[] = {W::Neck, W::Wrists, W::Ankles, W::Belt};
			Wear(Any[OneOf(std::size(Any))]);
		}
		if (Happens(.05)) Wear(W::Staff);

		const double Fat = Chance(), Shoulders = .88 + .26 * Chance(), Hips = .88 + .3 * Chance() + .14 * Fat, Belly = .92 + .5 * Fat * Chance(), Limbs = .86 + .3 * Chance(), Mode = Chance();
		const double Pattern = Mode < .4 ? 0 : Mode < .7 ? .25 + .3 * Chance() : .6 + .5 * Chance(), Shade = .7 + .5 * Chance();
		float* Cell = CellsOf(I);
		const auto Put = [Cell](int Which, const CrowdColour& C, double Times, double Last) { for (int N = 0; N < 4; N++) Cell[Which * 4 + N] = float(N < 3 ? C[size_t(N)] * Times : Last); };
		Put(4, Plan.Leds[Glow], 1, Pattern);
		constexpr double Turns[] = {1, 1, 2, 3};
		Put(5, Plan.Leds[Other], 1, Turns[OneOf(std::size(Turns))]);
		const CrowdColour& Top = Pick(Plan.Tops);
		Put(6, Top, Shade, 0);
		const CrowdColour& Trousers = Pick(Plan.Trousers);
		Put(7, Trousers, .7 + .5 * Chance(), 0);
		Put(8, Pick(Plan.Skins), 1, 0);
		Put(9, Pick(Plan.Hairs), 1, 0);
		Put(10, Pick(Plan.Coats), Shade, 0);
		Put(11, {double(P.Wearing), 0, bBareArms ? 1. : 0.}, 1, bBareLegs ? 1 : 0);
		Put(12, {Shoulders, Hips, Belly}, 1, Limbs);
		bChanged = true;

		P.Size = .89 + .2 * Chance();
		P.K = Chance();
		P.Q = Chance();
		P.Lag = (Chance() - .5) * .22;
		P.Half = Happens(.38) ? .5 : 1;
		P.Energy = .55 + .6 * Chance();
		P.Pace = 1.05 + .55 * Chance();
		for (int& Which : P.Moves) Which = int(OneOf(CrowdMoves::Dances));
		Folk[size_t(I)] = std::move(P);
	}

	/** On an island: not further out than its beach. */
	CrowdPoint Ashore(CrowdPoint P) const
	{
		if (!bBeach) return P;
		const double DX = P.X - Beach.X, DZ = P.Z - Beach.Z, Edge = std::min(1., (Beach.Radius * .9 - 1) / std::max(std::hypot(DX, DZ), 1e-6));
		double K = Edge;
		const auto InTheWay = [&](const std::array<double, 3>& It) { return std::hypot(Beach.X + DX * K - It[0], Beach.Z + DZ * K - It[1]) < It[2] + .3; };
		while (K > .1 && std::any_of(Standing.begin(), Standing.end(), InTheWay)) K -= Edge * .01; // whoever would stand in a hut stands in front of it
		return {Beach.X + DX * K, Beach.Z + DZ * K};
	}

	/** One of the dancers of a theme, on a podium. All do the same at the same time, every second one as in a mirror. */
	void Perform(int I, double Beat)
	{
		const std::array<double, 3>& At = Podiums[size_t(I)];
		const int Many = int(Plan.Show.size()), N = int(std::floor(Beat / 16));
		const double K = std::min(1., (Beat - N * 16) / 2), F = K * K * (3 - 2 * K);
		const auto Dance = [&](int Which) { return Plan.Show[size_t((Which % Many + Many) % Many)]; };
		CrowdJoints A{}, B{};
		CrowdMoves::Do(Dance(N), A, Beat, .3, .7, .9);
		CrowdMoves::Do(Dance(N - 1), B, Beat, .3, .7, .9);
		for (size_t J = 0; J < A.size(); J++) CrowdMoves::Set(A, J, double(B[J]) + (double(A[J]) - double(B[J])) * F);
		if (I % 2)
		{
			for (const auto& [Left, Right] : {std::pair<size_t, size_t>{4, 8}, {5, 9}, {6, 10}, {12, 14}, {13, 15}}) std::swap(A[Left], A[Right]);
			for (const size_t J : {0, 3, 11}) A[J] = -A[J];
		}
		const auto Leg = [](float Hip, float Knee) { return .42 * std::cos(double(Hip)) + .48 * std::cos(double(Hip) - double(Knee)); };
		float* Cell = CellsOf(CrowdPeople + I);
		std::copy(A.begin(), A.end(), Cell);
		Cell[2] = float(double(A[2]) + std::max(Leg(A[12], A[13]), Leg(A[14], A[15])) - .9 + At[1] - .015);
		Cell[13 * 4] = float(At[0]);
		Cell[13 * 4 + 1] = float(At[2]);
		Cell[13 * 4 + 2] = float((I % 2 ? -1 : 1) * .3 * std::sin(Beat * CrowdMoves::Pi / 16) + CrowdMoves::Pi);
		Cell[13 * 4 + 3] = 1;
	}

	/** A place at the edge of the plain, where they come from, or on the beach. */
	CrowdPoint Gate()
	{
		constexpr double Ways[] = {.15, .5, .9, 1.35, 1.8, 2.25, 2.65, 3.0, -2.2, -.9};
		const double A = Ways[OneOf(std::size(Ways))] + (Chance() - .5) * .25, D = 48 + 8 * Chance();
		return Ashore({std::cos(A) * D, CrowdMap::MiddleZ + std::sin(A) * D});
	}

	/** A free spot of these kinds, or -1. Near: the closest one to that spot. */
	int Choose(std::initializer_list<CrowdKind> Kinds, int Near = -1)
	{
		std::vector<int> Free;
		for (size_t I = 0; I < Plan.Spots.size(); I++)
			if (Plan.Spots[I].Who < 0 && std::find(Kinds.begin(), Kinds.end(), Plan.Spots[I].Kind) != Kinds.end()) Free.push_back(int(I));
		if (Free.empty()) return -1;
		if (Near < 0) return Pick(Free);
		const CrowdSpot To = Plan.Spots[size_t(Near)];
		const auto Far = [&](int I) { return std::hypot(Plan.Spots[size_t(I)].X - To.X, Plan.Spots[size_t(I)].Z - To.Z); };
		int Best = Free[0];
		for (const int I : Free)
			if (!(Far(Best) < Far(I))) Best = I;
		return Best;
	}

	void Settle(Person& P)
	{
		P.Stay = 70 + 190 * Chance();
		P.Next = 5 + 9 * Chance();
	}

	void Take(int I, int Spot)
	{
		Folk[size_t(I)].Spot = Spot;
		Plan.Spots[size_t(Spot)].Who = I;
	}

	/** Somebody new arrives. Friend: comes with them, if there is one. */
	bool Join(int I, int Friend = -1)
	{
		const int Near = Friend < 0 ? -1 : Folk[size_t(Friend)].Spot;
		int Spot;
		if (Near >= 0) Spot = Choose({Plan.Spots[size_t(Near)].Kind}, Near);
		else
		{
			const size_t Which = OneOf(6);
			Spot = Choose({Which < 4 ? CrowdKind::Floor : Which == 4 ? CrowdKind::Far : CrowdKind::Chat});
		}
		if (Spot < 0) Spot = Choose({CrowdKind::Floor, CrowdKind::Far, CrowdKind::Chat});
		if (Spot < 0) return false;
		Dress(I);
		Person& P = Folk[size_t(I)];
		P.bOn = true;
		P.Phase = Chance() * 6;
		Take(I, Spot);
		Settle(P);
		if (Friend >= 0)
		{
			const Person& With = Folk[size_t(Friend)];
			P.X = With.X + .7 - 1.4 * Chance();
			P.Z = With.Z + .7 - 1.4 * Chance();
		}
		else
		{
			const CrowdPoint From = Gate();
			P.X = From.X;
			P.Z = From.Z;
		}
		return true;
	}

	void Depart(Person& P)
	{
		P.bLeaves = true;
		if (P.Spot >= 0) Plan.Spots[size_t(P.Spot)].Who = -1;
		P.Spot = -1;
		const CrowdPoint To = Gate();
		P.GoesX = To.X;
		P.GoesZ = To.Z;
		P.Path.clear();
	}

	/** Towards the booth, or towards their friends. */
	double Facing(const Person& P) const
	{
		if (P.Spot >= 0)
			if (const CrowdSpot& S = Plan.Spots[size_t(P.Spot)]; S.Kind == CrowdKind::Chat) return std::atan2(P.X - S.MiddleX, P.Z - S.MiddleZ);
		return std::atan2((P.X - Plan.FocusX) * .55, P.Z - Plan.FocusZ) + (P.K - .5) * .7;
	}

	/** At the start they are simply there, and some are on their way. */
	void Begin(int Want)
	{
		for (int I = 0; I < std::min(Want, CrowdPeople); I++)
		{
			if (!Join(I)) continue;
			bBegan = true;
			Person& P = Folk[size_t(I)];
			P.X = Plan.Spots[size_t(P.Spot)].X;
			P.Z = Plan.Spots[size_t(P.Spot)].Z;
			P.Yaw = Facing(P);
			P.Grown = 1;
			P.Stay *= Chance();
			P.bStays = true;
		}
		for (int N = 0; N < Plan.Most * .1; N++)
		{
			const int I = AnyOf([](const Person& P) { return P.bOn; });
			if (I < 0) continue;
			Person& P = Folk[size_t(I)];
			Depart(P);
			if (Happens(.5))
			{
				P.bLeaves = false;
				if (const int Spot = Choose({CrowdKind::Floor, CrowdKind::Far, CrowdKind::Chat}); Spot >= 0) Take(I, Spot);
				else Depart(P);
			}
			const CrowdPoint To = Gate();
			const double F = .25 + .5 * Chance();
			P.X += (To.X - P.X) * F;
			P.Z += (To.Z - P.Z) * F;
			P.bStays = false;
		}
	}

	template <class F> int AnyOf(F Fits)
	{
		std::vector<int> All;
		for (int I = 0; I < CrowdPeople; I++)
			if (Fits(Folk[size_t(I)])) All.push_back(I);
		const size_t Which = OneOf(All.size());
		return All.empty() ? -1 : All[Which];
	}

	/** Gap: how many too few there are. */
	void ComeAndGo(int Gap)
	{
		if (Gap > 0)
		{
			const int Many = std::min(Gap, Happens(.45) ? 1 : Happens(.6) ? 2 : 3);
			int First = -1;
			for (int I = 0, N = 0; I < CrowdPeople && N < Many; I++)
			{
				if (Folk[size_t(I)].bOn) continue;
				if (Join(I, First))
				{
					bBegan = true;
					if (First < 0) First = I;
				}
				N++;
			}
		}
		else if (Gap < -2)
		{
			if (const int I = AnyOf([](const Person& P) { return P.bOn && !P.bLeaves && P.bStays; }); I >= 0) Depart(Folk[size_t(I)]);
		}
		Wait = std::max(.25, 5 - std::abs(Gap) * .16) * (.6 + .8 * Chance());
	}

	void Move(int I, double Dt, double Beat, double EyeX, double EyeY, double EyeZ)
	{
		Person& P = Folk[size_t(I)];
		Out++;
		P.Grown = std::min(1., P.Grown + Dt / 1.5);
		if (P.Spot < 0 && !P.bLeaves)
		{
			if (const int Spot = Choose({CrowdKind::Floor, CrowdKind::Far, CrowdKind::Chat}); Spot >= 0)
			{
				Take(I, Spot);
				P.bStays = false;
				P.Path.clear();
			}
			else Depart(P);
		}

		// Where to
		const double ToX = P.bLeaves ? P.GoesX : Plan.Spots[size_t(P.Spot)].X, ToZ = P.bLeaves ? P.GoesZ : Plan.Spots[size_t(P.Spot)].Z, Far = std::hypot(ToX - P.X, ToZ - P.Z);
		double VX = 0, VZ = 0, PushX = 0, PushZ = 0;
		if (P.bLeaves && Far < 1.5)
		{
			P.Grown -= Dt * 3;
			if (P.Grown <= 0)
			{
				P.bOn = false;
				bChanged = true;
			}
		}
		if (!P.bStays || P.bLeaves || Far > 1.6) // on the way
		{
			if (P.Path.empty() && Plans < 1)
			{
				Plans++;
				P.Path = Map.Way({P.X, P.Z}, {ToX, ToZ});
			}
			if (!P.Path.empty())
			{
				size_t Passed = 0;
				while (Passed + 1 < P.Path.size() && std::hypot(P.Path[Passed].X - P.X, P.Path[Passed].Z - P.Z) < .35) Passed++;
				P.Path.erase(P.Path.begin(), P.Path.begin() + ptrdiff_t(Passed));
				const CrowdPoint To = P.Path[0];
				double D = std::hypot(To.X - P.X, To.Z - P.Z);
				if (D == 0) D = 1;
				const double V = P.Pace * std::min(1., Far / .5 + .25);
				VX = (To.X - P.X) / D * V;
				VZ = (To.Z - P.Z) / D * V;
			}
			P.Slow = std::hypot(P.VX, P.VZ) < .25 ? P.Slow + Dt : 0;
			if (P.Slow > 2.5) // held up: near enough is good enough, otherwise look for another way
			{
				P.Path.clear();
				P.Slow = 0;
				if (!P.bLeaves && Far < 1.2)
				{
					Plan.Spots[size_t(P.Spot)].X = P.X;
					Plan.Spots[size_t(P.Spot)].Z = P.Z;
				}
			}
			if (!P.bLeaves && Far < .25)
			{
				P.bStays = true;
				P.Path.clear();
				Settle(P);
			}
			else if (P.bStays && !P.bLeaves) P.bStays = false;
		}
		else // dancing on the spot. Pushed aside, they drift back
		{
			VX = (ToX - P.X) * .8;
			VZ = (ToZ - P.Z) * .8;
			P.Stay -= Dt;
			if (P.Stay < 0)
			{
				if (Happens(.5)) Depart(P);
				else
				{
					if (const int Spot = Choose({CrowdKind::Floor, CrowdKind::Chat, CrowdKind::Far}); Spot >= 0)
					{
						Plan.Spots[size_t(P.Spot)].Who = -1;
						Take(I, Spot);
						P.bStays = false;
						P.Path.clear();
					}
					Settle(P);
				}
			}
		}

		// Round each other, round the camera and never through a wall
		const bool bMoving = !P.bStays || P.bLeaves;
		for (int N = 0; N < CrowdPeople; N++)
		{
			const Person& Q = Folk[size_t(N)];
			if (N == I || !Q.bOn) continue;
			const double DX = P.X - Q.X, DZ = P.Z - Q.Z;
			if (std::abs(DX) > .6 || std::abs(DZ) > .6) continue;
			const double D = std::hypot(DX, DZ) + 1e-3;
			if (D >= .55) continue;
			const double F = (.55 - D) * (bMoving && Q.bStays ? 3.2 : 1.6) / D;
			PushX += DX * F;
			PushZ += DZ * F;
			if (!bMoving) continue;
			PushX += -DZ * F * .6;
			PushZ += DX * F * .6;
		}
		if (const double DX = P.X - EyeX, DZ = P.Z - EyeZ, D = std::hypot(DX, DZ) + 1e-3; EyeY < 2.6 && D < 1.25)
		{
			const double F = (1.25 - D) * 5 / D, G = P.K < .5 ? .7 : -.7;
			PushX += (DX - DZ * G) * F;
			PushZ += (DZ + DX * G) * F;
		}
		P.VX += (VX + PushX - P.VX) * std::min(1., Dt * 6);
		P.VZ += (VZ + PushZ - P.VZ) * std::min(1., Dt * 6);
		const double Limit = std::min(1., 2.2 / (std::hypot(P.VX, P.VZ) + 1e-3));
		double X = P.X + P.VX * Limit * Dt, Z = P.Z + P.VZ * Limit * Dt;
		if (Map.IsSolid(CrowdMap::At(X, Z)) && !Map.IsSolid(CrowdMap::At(P.X, P.Z)))
		{
			if (!Map.IsSolid(CrowdMap::At(X, P.Z))) Z = P.Z;
			else if (!Map.IsSolid(CrowdMap::At(P.X, Z))) X = P.X;
			else
			{
				X = P.X;
				Z = P.Z;
			}
		}
		const double V = Dt > 0 ? std::hypot(X - P.X, Z - P.Z) / Dt : 0;
		P.X = X;
		P.Z = Z;
		P.Phase += V * Dt * 4.1 / P.Size;
		P.Walks += (std::min(1., std::max(0., (V - .12) / .4)) - P.Walks) * std::min(1., Dt * 5);
		const double Wish = P.Walks > .5 && bMoving ? std::atan2(-P.VX, -P.VZ) : Facing(P) + (P.bStays ? .35 * std::sin(Beat * .07 + P.K * 20) : 0), Round = std::atan2(std::sin(Wish - P.Yaw), std::cos(Wish - P.Yaw));
		P.Yaw += Round * std::min(1., Dt * 4);

		// Joints: the way they dance now, blended with the last one and with walking
		if (P.bStays)
		{
			P.Next -= Dt;
			if (P.Next < 0)
			{
				P.Was = P.Now;
				P.Now = (P.Now + 1 + int(std::floor(Chance() * 2))) % 3;
				P.Mix = 0;
				P.Next = 6 + 12 * Chance();
			}
		}
		P.Mix = std::min(1., P.Mix + Dt / 1.2);
		const double T = Beat * P.Half + P.Lag;
		CrowdJoints A{}, B{};
		const auto Blend = [&](double To) { for (size_t N = 0; N < A.size(); N++) CrowdMoves::Set(A, N, double(B[N]) + (double(A[N]) - double(B[N])) * To); };
		if (P.Spot >= 0 && Plan.Spots[size_t(P.Spot)].Kind == CrowdKind::Chat) CrowdMoves::Do(CrowdMoves::Chat, A, T, P.K, P.Q, P.Energy);
		else
		{
			CrowdMoves::Do(P.Moves[size_t(P.Now)], A, T, P.K, P.Q, P.Energy);
			if (P.Mix < 1)
			{
				CrowdMoves::Do(P.Moves[size_t(P.Was)], B, T, P.K, P.Q, P.Energy);
				Blend(P.Mix * P.Mix * (3 - 2 * P.Mix));
			}
		}
		if (P.Walks > .001)
		{
			CrowdMoves::Walk(B, P.Phase, V, P.K);
			Blend(1 - P.Walks);
		}
		if (Wears(I, int(CrowdWear::Staff)))
		{
			CrowdMoves::Set(A, 8, .5 + .2 * std::sin(T * CrowdMoves::Pi));
			CrowdMoves::Set(A, 9, .25);
			CrowdMoves::Set(A, 10, 1.0 - .2 * std::sin(T * CrowdMoves::Pi));
		}
		const auto Leg = [](float Hip, float Knee) { return .42 * std::cos(double(Hip)) + .48 * std::cos(double(Hip) - double(Knee)); };
		float* Cell = CellsOf(I);
		std::copy(A.begin(), A.end(), Cell);
		Cell[2] = float(std::max(Leg(A[12], A[13]), Leg(A[14], A[15])) - .9 + double(A[2]) * (1 - P.Walks)); // the lower foot stays on the ground
		const bool bInside = EyeY < 2.3 && std::hypot(P.X - EyeX, P.Z - EyeZ) <= .42; // the camera looks out of their head
		Cell[13 * 4] = float(P.X);
		Cell[13 * 4 + 1] = float(P.Z);
		Cell[13 * 4 + 2] = float(P.Yaw);
		Cell[13 * 4 + 3] = bInside ? 0 : float(P.Size * P.Grown * P.Grown * (3 - 2 * P.Grown));
	}

	CrowdPlan Plan;
	CrowdMap Map;
	int64_t Seed;
	std::vector<Person> Folk;
	std::vector<float> Table;
	CrowdBeach Beach;
	bool bBeach = false;
	std::vector<std::array<double, 3>> Standing; // what a theme puts down: x, z and how far it reaches
	std::vector<std::array<double, 3>> Podiums;
	double Wait = 0;
	int Plans = 0, Out = 0; // Plans: ways looked for in this frame
	bool bBegan = false, bChanged = true;
};
}
