// The animals that are about between the people, such as cats that fly with a rainbow behind them. The page moves them in the same way, in animal-moves.ts, and a test compares the two. animal-shapes.ts draws them.
// Knows nothing about Unreal, so Tests/animals.cpp can let them run. Shaders/Animals.ush bends a shape by the table that comes out of here.
// Places are as on the page: metres, x to the audience's right, y up, z towards the audience. An animal looks towards -z until it turns.
#pragma once

#include "Crowd.h"

namespace Stage
{
/** So many can be there at once, and so many cells of four numbers describe one of them: 0 to 3 the joints from Pitch to FootUp of the last foot, 4 the light of their LEDs, 5 ears and tail, 6 top, 7 bottom, 8 fur, 9 detail, 10 extra, 13 place, turn and size, and in 11, 12, 14 and 15 the way that the rainbow takes, eight places from the animal backwards, whose heights are in 16 and 17. The last number of 6 says how the rainbow hops, that of 7 how many metres above the ground the animal is, and that of 8 is 1 if its feet go where its body goes, as in the air. 4, 7 and 13 are as for the people, whose shadow under the feet they share. */
static constexpr int AnimalsMost = 16, AnimalCells = 18, AnimalTrail = 8;

enum class AnimalStep { Trot, Hop, Fly };
enum class AnimalDance { Knead, Beckon, Circle, Leap, Sit, Twist, Float, Swing };

/** Angles in radians, lengths in metres for an animal of size 1. The feet are front left, front right, back left and back right, and stay where they are told to, whatever the body does. Only those of an animal that flies go along with it. */
struct AnimalPose
{
	enum { Pitch, Roll, Lift, Squash, Nod, Turn, Tilt, EarsBack, FootZ, FootUp, EarLeft = 16, EarRight, TailUp, TailSwing, Spin, Joints };
	std::array<double, Joints> V{};

	double& operator[](int I) { return V[size_t(I)]; }
	double operator[](int I) const { return V[size_t(I)]; }
	void Foot(int I, double Z, double Up)
	{
		V[size_t(FootZ + I * 2)] = Z;
		V[size_t(FootUp + I * 2)] = Up;
	}
	/** To: 0 stays as it is, 1 is the other one. */
	void Blend(const AnimalPose& Other, double To)
	{
		for (size_t I = 0; I < V.size(); I++) V[I] += (Other.V[I] - V[I]) * To;
	}
};

struct AnimalKind
{
	AnimalStep Step = AnimalStep::Trot;
	std::vector<AnimalDance> Dances;
	double Size = 1, Slowest = 1, Fastest = 2; // metres a second
	std::vector<std::array<CrowdColour, 6>> Coats; // top, bottom, fur, detail, extra, and the light of their LEDs. Every animal has one of them
};

class AnimalMoves
{
public:
	static constexpr double Pi = 3.141592653589793;

	/** T counts beats. K is the animal's own number from 0 to 1. */
	static AnimalPose Dance(AnimalDance What, double T, double K)
	{
		using P = AnimalPose;
		const double S = std::sin(T * Pi), Slow = std::sin(T * Pi * .5), Bob = std::cos(T * Pi * 2), Hop = std::abs(S);
		AnimalPose J;
		J[P::TailSwing] = .7 * Slow;
		switch (What)
		{
		case AnimalDance::Beckon: // sits, and one paw waves
		{
			const int Paw = K < .5 ? 0 : 1;
			J[P::Pitch] = .72; J[P::Lift] = -.11; J[P::Nod] = -.6 + .07 * Bob; J[P::Tilt] = .17 * Slow; J[P::TailUp] = -.9;
			J.Foot(Paw, -.12, .43 + .08 * std::sin(T * Pi * 2)); J.Foot(1 - Paw, .05, 0); J.Foot(2, -.07, 0); J.Foot(3, -.07, 0);
			break;
		}
		case AnimalDance::Leap: // up with all four feet, on every beat
		{
			const double Up = .19 * Hop, Low = .05 * (1 - Hop) * (1 - Hop);
			J[P::Lift] = Up - Low; J[P::Squash] = -3 * Low; J[P::Pitch] = .28 * std::sin(T * Pi * 2); J[P::Nod] = -.12 * std::sin(T * Pi * 2); J[P::Turn] = .3 * Slow; J[P::EarsBack] = .5 * Hop; J[P::TailUp] = .3 - .5 * Hop;
			for (int I = 0; I < 4; I++) J.Foot(I, (I < 2 ? -.07 : .08) * Hop, Up);
			J[P::EarLeft] = J[P::EarRight] = .45 * (1 - Hop);
			break;
		}
		case AnimalDance::Sit: // sits up, boxes with its paws, and the ears flip in turns
		{
			J[P::Pitch] = .78; J[P::Lift] = -.075; J[P::Roll] = .07 * S; J[P::Nod] = -.62 + .08 * Bob; J[P::Tilt] = .1 * Slow; J[P::Turn] = .25 * Slow;
			J.Foot(0, .01, .2 + .07 * S); J.Foot(1, .01, .2 - .07 * S); J.Foot(2, -.05, 0); J.Foot(3, -.05, 0);
			J[P::EarLeft] = Flips(S); J[P::EarRight] = Flips(-S);
			break;
		}
		case AnimalDance::Twist: // jumps with a twist, as happy rabbits do
		{
			const double Up = .27 * Hop;
			J[P::Lift] = Up - .04 * (1 - Hop); J[P::Roll] = .32 * S; J[P::Spin] = .75 * S; J[P::Turn] = -.4 * S; J[P::Pitch] = .3 * std::sin(T * Pi * 2); J[P::EarsBack] = .3 + .4 * Hop;
			for (int I = 0; I < 4; I++) J.Foot(I, (I < 2 ? -.04 : .1) * Hop, Up);
			J[P::EarLeft] = .3 + .5 * Up1(S); J[P::EarRight] = .3 + .5 * Up1(-S);
			break;
		}
		case AnimalDance::Float: // treads the air, up on every beat, and its head comes after
		{
			J[P::Lift] = .045 * Bob; J[P::Pitch] = .05 * std::sin(T * Pi * 2); J[P::Roll] = .1 * Slow; J[P::Nod] = -.1 * std::cos(T * Pi * 2 - .9); J[P::Tilt] = .12 * S; J[P::EarsBack] = .1; J[P::TailUp] = -.2 + .1 * Bob;
			for (int I = 0; I < 4; I++) Tread(J, I, T);
			break;
		}
		case AnimalDance::Swing: // rocks like a boat
		{
			J[P::Lift] = .1 * std::abs(Slow) - .05; J[P::Pitch] = .34 * std::sin(T * Pi * .5 + .8); J[P::Roll] = .16 * S; J[P::Nod] = -.6 * J[P::Pitch]; J[P::Turn] = .2 * S; J[P::EarsBack] = .15; J[P::TailUp] = -.2 - J[P::Pitch];
			for (int I = 0; I < 4; I++) Tread(J, I, T * .5);
			break;
		}
		default: // kneads the ground with its front paws
			J[P::Lift] = -.015 + .015 * Bob; J[P::Roll] = .07 * S; J[P::Nod] = .1 * Bob; J[P::Tilt] = .17 * S; J[P::Turn] = .3 * std::sin(T * .5 + K * 6); J[P::TailUp] = .15;
			J.Foot(0, -.05 * Up1(S), .11 * Up1(S)); J.Foot(1, -.05 * Up1(-S), .11 * Up1(-S));
			J[P::EarLeft] = .3 * Up1(S); J[P::EarRight] = .3 * Up1(-S);
		}
		return J;
	}

	/** Metres from one step with a foot to the next one with the same. V: metres a second. */
	static double Stride(AnimalStep Step, double V) { return Step == AnimalStep::Trot ? .32 + .16 * V : .5 + .22 * V; } // in the air it only says how fast the feet go

	/** Phase: of the step, 1 for each. Long: the stride, for an animal of size 1. A foot on the ground goes back as fast as the animal goes ahead, so it does not slide. */
	static AnimalPose Walk(AnimalStep Step, double Phase, double Long)
	{
		using P = AnimalPose;
		const bool bTrots = Step == AnimalStep::Trot;
		const double Down = bTrots ? .5 : .35; // so much of a step a foot is on the ground
		constexpr double Trots[] = {0, .5, .5, 0}, Hops[] = {.2, .24, 0, .02};
		AnimalPose J;
		if (Step == AnimalStep::Fly)
		{
			const double Goes = std::sin(Phase * Pi * 2);
			for (int I = 0; I < 4; I++) Tread(J, I, Phase);
			J[P::Lift] = .018 * Goes; J[P::Pitch] = .03 * std::cos(Phase * Pi * 2); J[P::Nod] = -.05 * Goes; J[P::EarsBack] = .45; J[P::TailUp] = -.45; J[P::TailSwing] = .25 * std::sin(Phase * Pi);
			return J;
		}
		for (int I = 0; I < 4; I++)
		{
			const double At = Part(Phase + (bTrots ? Trots[I] : Hops[I]));
			if (At < Down) J.Foot(I, (At / Down - .5) * Down * Long, 0);
			else
			{
				const double K = (At - Down) / (1 - Down);
				J.Foot(I, (.5 - K * K * (3 - 2 * K)) * Down * Long, (bTrots ? .08 : .15) * std::sin(K * Pi));
			}
		}
		const double Round = Phase * Pi * 2;
		if (bTrots)
		{
			J[P::Lift] = .014 * std::sin(Round * 2); J[P::Roll] = .05 * std::sin(Round); J[P::Pitch] = .03 * std::cos(Round * 2); J[P::Nod] = .06 * std::sin(Round * 2); J[P::EarsBack] = .3; J[P::TailUp] = -.35; J[P::TailSwing] = .35 * std::sin(Round);
			return J;
		}
		// Pushed off by the back feet at .35, it flies until the front feet land at .8
		const double At = Part(Phase - .35), Fly = std::min(1., At / .45), Land = std::max(0., (At - .45) / .55), Rises = std::sin(Fly * Pi);
		J[P::Lift] = .15 * Rises - .03 * std::sin(Land * Pi); J[P::Pitch] = .32 * std::cos(Fly * Pi) + .64 * Land * Land * (3 - 2 * Land); J[P::Nod] = -.7 * J[P::Pitch]; J[P::EarsBack] = .85 - .35 * Rises; J[P::EarLeft] = J[P::EarRight] = .25 * Rises;
		return J;
	}

private:
	/** The short legs of one that flies: front and back against each other, and left a little after right. Phase: 1 for each time. */
	static void Tread(AnimalPose& J, int I, double Phase)
	{
		const double Way = (Phase + (I < 2 ? 0 : .5) + (I % 2 ? 0 : .12)) * Pi * 2;
		J.Foot(I, (I < 2 ? -.045 : .045) + .075 * std::sin(Way), .055 + .03 * std::cos(Way));
	}
	static double Part(double V) { return V - std::floor(V); }
	static double Up1(double V) { return std::max(0., V); }
	/** An ear stands up for one beat and hangs down for the next. */
	static double Flips(double S) { return 2.1 * (1 - std::min(1., std::max(0., .5 + 1.4 * S))); }
};

class Animals
{
public:
	/** Covered: one for every cell of the walking map, and not 0 where something hangs or stands above the heads of the people, such as the tent. */
	/** InKinds: one theme after the other, InEach for every theme, and the step of the first, the second and so on is the same in all of them. */
	Animals(std::vector<AnimalKind> InKinds, int InEach, std::vector<CrowdSpot> InSpots, double InFocusX, double InFocusZ, const CrowdMap& InMap, const std::vector<uint8_t>& Covered)
		: Kinds(std::move(InKinds)), Each(InEach), Spots(std::move(InSpots)), FocusX(InFocusX), FocusZ(InFocusZ), Map(InMap), Above(size_t(CrowdMap::Side * CrowdMap::Side), 1e3f), Herd(size_t(AnimalsMost)), Table(size_t(AnimalsMost * AnimalCells * 4))
	{
		// How far it is from each cell to the next one that is covered, in cells: once from the top left, once back
		constexpr int Side = CrowdMap::Side;
		for (size_t C = 0; C < std::min(Covered.size(), Above.size()); C++)
			if (Covered[C]) Above[C] = 0;
		const auto Nearer = [this](int I, int J, int DI, int DJ, float Far)
		{
			if (I + DI < 0 || I + DI >= Side || J + DJ < 0 || J + DJ >= Side) return;
			float& Here = Above[size_t(J * Side + I)];
			Here = std::min(Here, Above[size_t((J + DJ) * Side + I + DI)] + Far);
		};
		for (const int Way : {-1, 1})
			for (int N = 0; N < Side * Side; N++)
			{
				const int C = Way < 0 ? N : Side * Side - 1 - N, I = C % Side, J = C / Side;
				Nearer(I, J, Way, 0, 1);
				Nearer(I, J, 0, Way, 1);
				Nearer(I, J, Way, Way, 1.414f);
				Nearer(I, J, -Way, Way, 1.414f);
			}
	}

	/** Dt: seconds, 0 while time stands still. Beat: how many beats they have danced. Share: how many of them are out, from 0 to 1. People: where they are, whom they run round. EyeX, EyeY and EyeZ: the camera, which they make way for. */
	void Update(double Dt, double Beat, double Share, const std::vector<CrowdPoint>& People, double EyeX, double EyeY, double EyeZ)
	{
		const int Want = Kinds.empty() ? 0 : int(std::floor(AnimalsMost * std::min(1., std::max(0., Share)) + .5));
		Time += Dt;
		Wait -= Dt;
		bPlanned = false;
		for (int I = 0; I < AnimalsMost; I++)
		{
			Animal& A = Herd[size_t(I)];
			if (I < Want && !A.bOn && (!bBegan || Wait <= 0)) Come(I, People);
			if (A.bOn && !A.bLeaves && I >= Want) Leave(A);
			if (A.bOn) Move(I, Dt, Beat, People, EyeX, EyeY, EyeZ);
			else std::fill_n(CellsOf(I) + 13 * 4, 4, 0.f);
		}
		bBegan = bBegan || Want > 0;
	}

	/** Four numbers a cell, then the next cell, then the next animal. */
	const std::vector<float>& Cells() const { return Table; }
	/** Another theme: each of them turns into its counterpart where it is, and goes on with what it does. */
	void Wear(int Theme)
	{
		if (Theme == Worn || Theme < 0 || (Theme + 1) * Each > int(Kinds.size())) return;
		const int Before = std::exchange(Worn, Theme);
		for (int I = 0; I < AnimalsMost; I++)
		{
			if (!IsOn(I)) continue;
			Herd[size_t(I)].Size *= KindOf(I).Size / Kinds[size_t(I % Each + Before * Each)].Size;
			Dress(I);
		}
		bChanged = true;
	}
	/** What a theme has put in their way, as for the people. */
	void Lay(const std::vector<std::array<double, 3>>& Stands) { Map.Lay(Stands); }
	/** An island, or nothing for the plain. Nobody is left in the sea, or flies above it. */
	void Settle(const CrowdBeach* InBeach)
	{
		if (InBeach ? bBeach && Beach.X == InBeach->X && Beach.Z == InBeach->Z && Beach.Radius == InBeach->Radius : !bBeach) return;
		bBeach = InBeach != nullptr;
		if (InBeach) Beach = *InBeach;
		for (Animal& A : Herd)
		{
			if (!A.bOn) continue;
			const CrowdPoint Here = Ashore({A.X, A.Z}), To = Ashore({A.GoesX, A.GoesZ});
			if (Here.X != A.X || Here.Z != A.Z)
			{
				A.X = Here.X;
				A.Z = Here.Z;
				A.Ways.clear();
			}
			if (To.X != A.GoesX || To.Z != A.GoesZ)
			{
				A.GoesX = To.X;
				A.GoesZ = To.Z;
				A.Round = 0;
			}
			if (!A.bStays) A.Path.clear();
		}
	}
	/** The first of the kinds that are about in this theme. */
	int First() const { return Worn * Each; }

	/** Whether one has come or gone since the last call, or all look different. */
	bool TakeChanged() { return std::exchange(bChanged, false); }
	bool IsOn(int I) const { return Herd[size_t(I)].bOn; }
	/** Which kind an animal is. */
	int Kind(int I) const { return I % Each + Worn * Each; }
	CrowdPoint Place(int I) const { return {Herd[size_t(I)].X, Herd[size_t(I)].Z}; }
	/** Metres above the ground. */
	double High(int I) const { return Herd[size_t(I)].Y; }

private:
	struct Past
	{
		double Time, X, Y, Z;
	};
	struct Animal
	{
		bool bOn = false, bLeaves = false, bStays = false; // bStays: is where it wanted to go
		double X = 0, Z = 0, GoesX = 0, GoesZ = 0, VX = 0, VZ = 0, Speed = 0, Yaw = 0, Walks = 0, Phase = 0, Grown = 0, Stay = 0, Next = 0, Mix = 1, Slow = 0;
		double Size = 1, K = 0, Pace = 1, Lag = 0, Room = 0; // Room: metres to the nearest person when it came here
		double Y = 0, GoesY = 0, VY = 0, Bank = 0, Long = Streams; // how high it flies, how far it leans into a turn, and how long its rainbow can be where it stays
		double MiddleX = 0, MiddleZ = 0, Round = 0, Angle = 0; // the circle that it runs in, 0 metres wide if it doesn't
		AnimalDance Now = AnimalDance::Knead, Was = AnimalDance::Knead;
		std::vector<CrowdPoint> Path; // empty: none yet
		std::vector<Past> Ways; // where its back has just been
	};

	static constexpr double Remembers = .9, Behind = .4, Streams = 1.5; // seconds of its way that the rainbow is long, metres that are added to it, and how many there are when the animal stays where it is and nothing is behind it
	static constexpr double Under = 1, Over = 1.95, Rises = .4; // metres: so high it may fly below the tent and other things, at that height nobody is in its way, and so much higher it may be with every metre from the tent

	double Chance() { return double(Seed = Seed * 16807 % 2147483647) / 2147483647; }
	float* CellsOf(int I) { return Table.data() + I * AnimalCells * 4; }
	const AnimalKind& KindOf(int I) const { return Kinds[size_t(Kind(I))]; }
	bool Flies(int I) const { return KindOf(I).Step == AnimalStep::Fly; }
	/** How high it may fly there. Things that hang begin above 1.95 m, see covered() in animal-shapes.ts, and a cat is not .9 m tall. */
	double Ceiling(double X, double Z) const
	{
		const int C = CrowdMap::At(X, Z);
		return C < 0 ? 4 : Under + Rises * std::max(0., double(Above[size_t(C)]) * CrowdMap::Cell - .9);
	}
	/** Low between the people, or over their heads. Below the tent it can only be low. */
	double Height() { return Chance() < .45 ? .4 + .55 * Chance() : 2.1 + 1.1 * Chance(); }
	/** On an island: not further out than its beach. As for the people. */
	CrowdPoint Ashore(CrowdPoint P) const
	{
		if (!bBeach) return P;
		const double DX = P.X - Beach.X, DZ = P.Z - Beach.Z, K = (Beach.Radius * .9 - 1) / std::max(std::hypot(DX, DZ), 1e-6);
		if (K >= 1) return P;
		return {Beach.X + DX * K, Beach.Z + DZ * K};
	}

	bool IsFree(double X, double Z) const
	{
		if (bBeach && std::hypot(X - Beach.X, Z - Beach.Z) > Beach.Radius * .9 - 1) return false;
		for (const double DX : {-.3, 0., .3})
			for (const double DZ : {-.3, 0., .3})
				if (const int C = CrowdMap::At(X + DX, Z + DZ); C < 0 || Map.IsSolid(C)) return false;
		return true;
	}

	/** Somewhere among the people, or on the open plain around them, with as much room as can be found. */
	void Choose(Animal& A, const std::vector<CrowdPoint>& People)
	{
		const bool bOpen = Chance() < .45;
		double Best = -1;
		for (int Try = 0; Try < 14; Try++)
		{
			const CrowdSpot& S = Spots[size_t(Chance() * double(Spots.size() - 1))];
			const double Way = Chance() * 2 * AnimalMoves::Pi, Far = bOpen ? 2 + 5 * Chance() : .7 * Chance(), X = S.X + std::sin(Way) * Far, Z = S.Z + std::cos(Way) * Far;
			if (!IsFree(X, Z)) continue;
			double Room = 3;
			for (const CrowdPoint& P : People) Room = std::min(Room, std::hypot(P.X - X, P.Z - Z));
			for (const Animal& Other : Herd)
				if (&Other != &A && Other.bOn) Room = std::min(Room, std::hypot(Other.GoesX - X, Other.GoesZ - Z) - .4);
			if (Room <= Best) continue;
			Best = A.Room = Room;
			A.GoesX = X;
			A.GoesZ = Z;
			if (!bOpen && Room > .8) break;
		}
		A.bStays = false;
		A.Path.clear();
		A.Round = 0;
	}

	void Elsewhere(Animal& A, int I, const std::vector<CrowdPoint>& People)
	{
		Choose(A, People);
		if (Flies(I)) A.GoesY = Height();
	}

	CrowdPoint Gate()
	{
		const double Way = .15 + 2.8 * Chance(), Far = 46 + 8 * Chance();
		return Ashore({std::cos(Way) * Far, CrowdMap::MiddleZ + std::sin(Way) * Far});
	}

	/** Its colours. */
	void Dress(int I)
	{
		const AnimalKind& Its = KindOf(I);
		const std::array<CrowdColour, 6>& Coat = Its.Coats[size_t(I / Each) % Its.Coats.size()];
		constexpr int Cells[] = {6, 7, 8, 9, 10, 4};
		for (size_t C = 0; C < Coat.size(); C++)
			for (size_t N = 0; N < 3; N++) CellsOf(I)[size_t(Cells[C]) * 4 + N] = float(Coat[C][N]);
	}

	void Come(int I, const std::vector<CrowdPoint>& People)
	{
		const AnimalKind& Its = KindOf(I);
		Animal A;
		A.bOn = true;
		A.K = Chance();
		A.Size = Its.Size * (.9 + .2 * Chance());
		A.Pace = Its.Slowest + (Its.Fastest - Its.Slowest) * Chance();
		A.Lag = (Chance() - .5) * .16;
		A.Phase = Chance();
		A.GoesX = A.GoesZ = 1e6; // not in the way of itself
		Herd[size_t(I)] = A;
		Animal& Here = Herd[size_t(I)];
		Choose(Here, People);
		if (Flies(I)) Here.GoesY = Height();
		if (Here.GoesX > 1e5)
		{
			Here.GoesX = Spots[0].X;
			Here.GoesZ = Spots[0].Z;
		}
		if (bBegan)
		{
			const CrowdPoint From = Gate();
			Here.X = From.X;
			Here.Z = From.Z;
			Here.Yaw = std::atan2(Here.X - Here.GoesX, Here.Z - Here.GoesZ);
			Here.Y = Here.GoesY;
		}
		else // at the start they are simply there
		{
			Here.X = Here.GoesX;
			Here.Z = Here.GoesZ;
			Here.Yaw = Facing(Here);
			Here.Grown = 1;
			Here.Y = std::min(Here.GoesY, Ceiling(Here.X, Here.Z));
			Arrive(Here, I);
			Here.Stay *= Chance();
		}
		Dress(I);
		Wait = .4 + 1.6 * Chance();
		bChanged = true;
	}

	void Leave(Animal& A)
	{
		const CrowdPoint To = Gate();
		A.bLeaves = true;
		A.bStays = false;
		A.GoesX = To.X;
		A.GoesZ = To.Z;
		A.Path.clear();
		A.Round = 0;
	}

	void Arrive(Animal& A, int I)
	{
		A.bStays = true;
		A.Path.clear();
		A.Stay = 7 + 14 * Chance();
		if (Flies(I)) A.Stay *= .55; // it is there to fly
		Perform(A, I);
		A.Was = A.Now;
	}

	/** Goes on with another dance. */
	void Perform(Animal& A, int I)
	{
		const std::vector<AnimalDance>& All = KindOf(I).Dances;
		A.Was = A.Now;
		for (int Try = 0; Try < 4 && (A.Now == A.Was || !Try); Try++) A.Now = All[size_t(Chance() * double(All.size() - 1) + .5)];
		A.Mix = 0;
		A.Next = 4 + 6 * Chance();
		A.Round = 0;
		if (A.Now != AnimalDance::Circle) return;
		// It runs round a place beside it, if there is room
		const double Wide = std::min(Flies(I) ? 1.3 : .8, (A.Room - .35) / 2), Side = A.K < .5 ? 1 : -1;
		A.MiddleX = A.X + std::cos(A.Yaw) * Wide * Side;
		A.MiddleZ = A.Z - std::sin(A.Yaw) * Wide * Side;
		bool bFree = Wide > .4;
		for (int N = 0; N < 8; N++) bFree = bFree && IsFree(A.MiddleX + std::sin(N * .7854) * Wide, A.MiddleZ + std::cos(N * .7854) * Wide);
		if (!bFree) A.Now = All[0];
		else
		{
			A.Round = Wide * Side;
			A.Angle = std::atan2(A.X - A.MiddleX, A.Z - A.MiddleZ);
		}
	}

	/** Half towards the booth, so that the audience sees it from the side. */
	double Facing(const Animal& A) const { return std::atan2((A.X - FocusX) * .55, A.Z - FocusZ) + (A.K < .5 ? -1 : 1) * (.5 + .9 * std::abs(A.K - .5) * 2); }

	void Move(int I, double Dt, double Beat, const std::vector<CrowdPoint>& People, double EyeX, double EyeY, double EyeZ)
	{
		Animal& A = Herd[size_t(I)];
		const AnimalKind& Its = KindOf(I);
		A.Grown = std::min(1., A.Grown + Dt);
		double VX = 0, VZ = 0, PushX = 0, PushZ = 0;
		const double Far = std::hypot(A.GoesX - A.X, A.GoesZ - A.Z);
		if (A.bLeaves && Far < 1.5)
		{
			A.Grown -= Dt * 3;
			if (A.Grown <= 0)
			{
				A.bOn = false;
				bChanged = true;
			}
		}
		if (!A.bStays) // on the way
		{
			if (A.Path.empty() && !bPlanned)
			{
				bPlanned = true;
				A.Path = Map.Way({A.X, A.Z}, {A.GoesX, A.GoesZ});
			}
			if (!A.Path.empty())
			{
				size_t Passed = 0;
				while (Passed + 1 < A.Path.size() && std::hypot(A.Path[Passed].X - A.X, A.Path[Passed].Z - A.Z) < .4) Passed++;
				A.Path.erase(A.Path.begin(), A.Path.begin() + ptrdiff_t(Passed));
				const double D = std::hypot(A.Path[0].X - A.X, A.Path[0].Z - A.Z) + 1e-3, V = A.Pace * std::min(1., Far / .7 + .2);
				VX = (A.Path[0].X - A.X) / D * V;
				VZ = (A.Path[0].Z - A.Z) / D * V;
			}
			A.Slow = std::hypot(A.VX, A.VZ) < .3 ? A.Slow + Dt : 0;
			if (!A.bLeaves && (Far < .3 || (A.Slow > 1.5 && Far < 1.2))) Arrive(A, I); // near enough is good enough
			else if (A.Slow > 1.5) // held up: somewhere else, or another way
			{
				A.Slow = 0;
				if (A.bLeaves) A.Path.clear();
				else Elsewhere(A, I, People);
			}
		}
		else
		{
			double ToX = A.GoesX, ToZ = A.GoesZ, Pull = .8;
			if (A.Round != 0)
			{
				const double V = std::min(1.5, A.Pace);
				A.Angle += V / A.Round * Dt;
				ToX = A.MiddleX + std::sin(A.Angle) * std::abs(A.Round);
				ToZ = A.MiddleZ + std::cos(A.Angle) * std::abs(A.Round);
				VX = std::cos(A.Angle) * V * (A.Round > 0 ? 1 : -1);
				VZ = -std::sin(A.Angle) * V * (A.Round > 0 ? 1 : -1);
				Pull = 2;
			}
			VX += (ToX - A.X) * Pull;
			VZ += (ToZ - A.Z) * Pull;
			A.Stay -= Dt;
			if (A.Stay < 0) Elsewhere(A, I, People);
		}

		// Round the people, each other and the camera, and never through a wall
		const auto Avoid = [&](double X, double Z, double Near, double Strong)
		{
			const double DX = A.X - X, DZ = A.Z - Z;
			if (std::abs(DX) >= Near || std::abs(DZ) >= Near) return;
			const double D = std::hypot(DX, DZ) + 1e-3;
			if (D >= Near) return;
			const double F = (Near - D) * Strong / D, Aside = A.bStays ? 0 : (-DZ * VX + DX * VZ > 0 ? .8 : -.8); // on the way it goes past on the side where it already is
			PushX += (DX - DZ * Aside) * F;
			PushZ += (DZ + DX * Aside) * F;
		};
		if (A.Y < Over)
			for (const CrowdPoint& P : People) Avoid(P.X, P.Z, .62, A.bStays ? 2.5 : 6);
		for (const Animal& Other : Herd)
			if (&Other != &A && Other.bOn && std::abs(Other.Y - A.Y) < .9) Avoid(Other.X, Other.Z, .8, 3);
		if (EyeY < A.Y + 1.8 && EyeY > A.Y - 1) Avoid(EyeX, EyeZ, 1.1, 5);
		A.VX += (VX + PushX - A.VX) * std::min(1., Dt * 7);
		A.VZ += (VZ + PushZ - A.VZ) * std::min(1., Dt * 7);
		const double Limit = std::min(1., 3 / (std::hypot(A.VX, A.VZ) + 1e-3));
		double X = A.X + A.VX * Limit * Dt, Z = A.Z + A.VZ * Limit * Dt;
		if (Map.IsSolid(CrowdMap::At(X, Z)) && !Map.IsSolid(CrowdMap::At(A.X, A.Z)))
		{
			if (!Map.IsSolid(CrowdMap::At(X, A.Z))) Z = A.Z;
			else if (!Map.IsSolid(CrowdMap::At(A.X, Z))) X = A.X;
			else
			{
				X = A.X;
				Z = A.Z;
			}
		}
		if (Dt > 0)
		{
			const double V = std::hypot(X - A.X, Z - A.Z) / Dt;
			A.Speed += (V - A.Speed) * std::min(1., Dt * 10);
			A.Walks += (std::min(1., std::max(0., (V - .15) / .35)) - A.Walks) * std::min(1., Dt * 8);
			A.Phase += V * Dt / AnimalMoves::Stride(Its.Step, A.Speed);
		}
		A.X = X;
		A.Z = Z;
		if (Flies(I)) // up and down, a little like on waves. It looks ahead, to be low enough when it comes to the tent
		{
			const double Wave = .09 * std::sin(Time * 1.3 + A.K * 40), To = std::min(A.GoesY, std::min(Ceiling(X, Z), Ceiling(X + A.VX * .5, Z + A.VZ * .5))) + Wave;
			A.VY += (std::min(1.2, std::max(-1.2, (To - A.Y) * 2)) - A.VY) * std::min(1., Dt * 5);
			A.Y += A.VY * Dt;
		}
		const double Wish = A.Walks > .5 ? std::atan2(-A.VX, -A.VZ) : Facing(A), Off = std::atan2(std::sin(Wish - A.Yaw), std::cos(Wish - A.Yaw));
		A.Yaw += Off * std::min(1., Dt * (A.Walks > .5 ? 8 : 3));
		A.Bank += (std::min(1., std::max(-1., Off * 1.6)) * A.Walks - A.Bank) * std::min(1., Dt * 5);

		// The dance, blended with the last one and with running
		if (A.bStays && (A.Next -= Dt) < 0) Perform(A, I);
		A.Mix = std::min(1., A.Mix + Dt / .5);
		const double T = Beat + A.Lag;
		AnimalPose J = AnimalMoves::Dance(A.Now, T, A.K);
		if (A.Mix < 1) J.Blend(AnimalMoves::Dance(A.Was, T, A.K), 1 - A.Mix * A.Mix * (3 - 2 * A.Mix));
		if (A.Walks > .001) J.Blend(AnimalMoves::Walk(Its.Step, A.Phase, AnimalMoves::Stride(Its.Step, A.Speed) / A.Size), A.Walks);

		if (Flies(I)) // its nose goes where it flies, and it leans into a turn
		{
			J[AnimalPose::Pitch] += .8 * std::atan2(A.VY, std::max(A.Speed, 1.));
			J[AnimalPose::Roll] += A.Bank;
		}

		const double Turned = A.Yaw + J[AnimalPose::Spin], Size = A.Size * A.Grown * A.Grown * (3 - 2 * A.Grown), BackX = std::sin(Turned), BackZ = std::cos(Turned);
		float* Cell = CellsOf(I);
		for (int N = 0; N < 16; N++) Cell[N] = float(J[N]);
		for (int N = 0; N < 4; N++) Cell[5 * 4 + N] = float(J[AnimalPose::EarLeft + N]);
		Cell[6 * 4 + 3] = float(std::sin(T * AnimalMoves::Pi));
		Cell[7 * 4 + 3] = float(A.Y);
		Cell[8 * 4 + 3] = Flies(I) ? 1 : 0;
		Cell[13 * 4] = float(A.X);
		Cell[13 * 4 + 1] = float(A.Z);
		Cell[13 * 4 + 2] = float(Turned);
		Cell[13 * 4 + 3] = float(Size);

		// The way of the rainbow. It streams out behind an animal that stays in one place, as far as nobody is there
		if (Flies(I))
		{
			double Free = Streams;
			if (A.Y < Over)
			{
				for (const CrowdPoint& P : People)
				{
					const double DX = P.X - A.X, DZ = P.Z - A.Z, Along = DX * BackX + DZ * BackZ;
					if (Along > .2 && std::abs(DX * BackZ - DZ * BackX) < .35) Free = std::min(Free, Along - .4);
				}
				for (double D = .4; D < Free + .2; D += .2)
					if (Map.IsSolid(CrowdMap::At(A.X + BackX * D, A.Z + BackZ * D))) Free = D - .3;
			}
			A.Long += (std::max(.5, Free) - A.Long) * std::min(1., Dt * 3);
		}
		const double Trails = (Flies(I) ? A.Long + (Behind - A.Long) * A.Walks : Behind) * Size;
		std::vector<Past>& Ways = A.Ways;
		if (Dt > 0 || Ways.empty()) Ways.push_back({Time, A.X + BackX * .17 * Size, A.Y + J[AnimalPose::Lift] * .5 * Size, A.Z + BackZ * .17 * Size});
		size_t Old = 0;
		while (Old + 1 < Ways.size() && Ways[Old + 1].Time < Time - Remembers) Old++;
		Ways.erase(Ways.begin(), Ways.begin() + ptrdiff_t(Old));
		size_t At = Ways.size() - 1;
		for (int N = 0; N < AnimalTrail; N++)
		{
			const double Share = double(N) / (AnimalTrail - 1), When = Time - Share * Remembers;
			while (At > 0 && Ways[At].Time > When) At--;
			const Past &One = Ways[At], &Two = Ways[std::min(At + 1, Ways.size() - 1)];
			const double Between = Two.Time > One.Time ? std::min(1., std::max(0., (When - One.Time) / (Two.Time - One.Time))) : 0;
			constexpr int Cells[] = {11, 12, 14, 15};
			float* To = Cell + Cells[N / 2] * 4 + N % 2 * 2;
			To[0] = float(One.X + (Two.X - One.X) * Between + BackX * Share * Trails);
			To[1] = float(One.Z + (Two.Z - One.Z) * Between + BackZ * Share * Trails);
			Cell[16 * 4 + N] = float(One.Y + (Two.Y - One.Y) * Between);
		}
	}

	std::vector<AnimalKind> Kinds;
	const int Each;
	int Worn = 0; // the theme
	CrowdBeach Beach; // the island
	bool bBeach = false;
	std::vector<CrowdSpot> Spots;
	double FocusX, FocusZ;
	CrowdMap Map;
	std::vector<float> Above; // for each cell of the map, how many cells it is to the next one that is covered
	std::vector<Animal> Herd;
	std::vector<float> Table;
	int64_t Seed = 20262027;
	double Time = 0, Wait = 0;
	bool bBegan = false, bChanged = true, bPlanned = false; // bPlanned: one has looked for its way in this frame
};
}
