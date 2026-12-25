// The animals that run about between the people, such as cats with a rainbow behind them. Only the app has them, not the page. animals.ts draws them.
// Knows nothing about Unreal, so Tests/animals.cpp can let them run. Shaders/Animals.ush bends a shape by the table that comes out of here.
// Places are as on the page: metres, x to the audience's right, y up, z towards the audience. An animal looks towards -z until it turns.
#pragma once

#include "Crowd.h"

namespace Stage
{
/** So many can be there at once, and so many cells of four numbers describe one of them: 0 to 3 the joints from Pitch to FootUp of the last foot, 4 the light of their LEDs, 5 ears and tail, 6 top, 7 bottom, 8 fur, 9 detail, 10 extra, 13 place, turn and size, and in 11, 12, 14 and 15 the way that the rainbow takes, eight places on the ground from the animal backwards. The last number of 6 says how the rainbow hops. 4 and 13 are as for the people, whose shadow under the feet they share. */
static constexpr int AnimalsMost = 16, AnimalCells = 16, AnimalTrail = 8;

enum class AnimalStep { Trot, Hop };
enum class AnimalDance { Knead, Beckon, Circle, Leap, Sit, Twist };

/** Angles in radians, lengths in metres for an animal of size 1. The feet are front left, front right, back left and back right, and stay where they are told to, whatever the body does. */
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
		default: // kneads the ground with its front paws
			J[P::Lift] = -.015 + .015 * Bob; J[P::Roll] = .07 * S; J[P::Nod] = .1 * Bob; J[P::Tilt] = .17 * S; J[P::Turn] = .3 * std::sin(T * .5 + K * 6); J[P::TailUp] = .15;
			J.Foot(0, -.05 * Up1(S), .11 * Up1(S)); J.Foot(1, -.05 * Up1(-S), .11 * Up1(-S));
			J[P::EarLeft] = .3 * Up1(S); J[P::EarRight] = .3 * Up1(-S);
		}
		return J;
	}

	/** Metres from one step with a foot to the next one with the same. V: metres a second. */
	static double Stride(AnimalStep Step, double V) { return Step == AnimalStep::Trot ? .32 + .16 * V : .5 + .22 * V; }

	/** Phase: of the step, 1 for each. Long: the stride, for an animal of size 1. A foot on the ground goes back as fast as the animal goes ahead, so it does not slide. */
	static AnimalPose Walk(AnimalStep Step, double Phase, double Long)
	{
		using P = AnimalPose;
		const bool bTrots = Step == AnimalStep::Trot;
		const double Down = bTrots ? .5 : .35; // so much of a step a foot is on the ground
		constexpr double Trots[] = {0, .5, .5, 0}, Hops[] = {.2, .24, 0, .02};
		AnimalPose J;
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
	static double Part(double V) { return V - std::floor(V); }
	static double Up1(double V) { return std::max(0., V); }
	/** An ear stands up for one beat and hangs down for the next. */
	static double Flips(double S) { return 2.1 * (1 - std::min(1., std::max(0., .5 + 1.4 * S))); }
};

class Animals
{
public:
	Animals(std::vector<AnimalKind> InKinds, std::vector<CrowdSpot> InSpots, double InFocusX, double InFocusZ, const CrowdMap& InMap)
		: Kinds(std::move(InKinds)), Spots(std::move(InSpots)), FocusX(InFocusX), FocusZ(InFocusZ), Map(InMap), Herd(size_t(AnimalsMost)), Table(size_t(AnimalsMost * AnimalCells * 4)) {}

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
	/** Whether one has come or gone since the last call. */
	bool TakeChanged() { return std::exchange(bChanged, false); }
	bool IsOn(int I) const { return Herd[size_t(I)].bOn; }
	/** Which kind an animal is. */
	int Kind(int I) const { return I % int(Kinds.size()); }
	CrowdPoint Place(int I) const { return {Herd[size_t(I)].X, Herd[size_t(I)].Z}; }

private:
	struct Past
	{
		double Time, X, Z;
	};
	struct Animal
	{
		bool bOn = false, bLeaves = false, bStays = false; // bStays: is where it wanted to go
		double X = 0, Z = 0, GoesX = 0, GoesZ = 0, VX = 0, VZ = 0, Speed = 0, Yaw = 0, Walks = 0, Phase = 0, Grown = 0, Stay = 0, Next = 0, Mix = 1, Slow = 0;
		double Size = 1, K = 0, Pace = 1, Lag = 0, Room = 0; // Room: metres to the nearest person when it came here
		double MiddleX = 0, MiddleZ = 0, Round = 0, Angle = 0; // the circle that it runs in, 0 metres wide if it doesn't
		AnimalDance Now = AnimalDance::Knead, Was = AnimalDance::Knead;
		std::vector<CrowdPoint> Path; // empty: none yet
		std::vector<Past> Ways; // where its back has just been
	};

	static constexpr double Remembers = .9, Behind = .4; // seconds of its way that the rainbow is long, and metres when it stands still

	double Chance() { return double(Seed = Seed * 16807 % 2147483647) / 2147483647; }
	float* CellsOf(int I) { return Table.data() + I * AnimalCells * 4; }
	const AnimalKind& KindOf(int I) const { return Kinds[size_t(Kind(I))]; }
	bool IsFree(double X, double Z) const
	{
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

	CrowdPoint Gate()
	{
		const double Way = .15 + 2.8 * Chance(), Far = 46 + 8 * Chance();
		return {std::cos(Way) * Far, CrowdMap::MiddleZ + std::sin(Way) * Far};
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
		}
		else // at the start they are simply there
		{
			Here.X = Here.GoesX;
			Here.Z = Here.GoesZ;
			Here.Yaw = Facing(Here);
			Here.Grown = 1;
			Arrive(Here, I);
			Here.Stay *= Chance();
		}
		const std::array<CrowdColour, 6>& Coat = Its.Coats[size_t(I) / Kinds.size() % Its.Coats.size()];
		constexpr int Cells[] = {6, 7, 8, 9, 10, 4};
		for (size_t C = 0; C < Coat.size(); C++)
			for (size_t N = 0; N < 4; N++) CellsOf(I)[size_t(Cells[C]) * 4 + N] = N < 3 ? float(Coat[C][N]) : 0;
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
		const double Wide = std::min(.8, (A.Room - .35) / 2), Side = A.K < .5 ? 1 : -1;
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
				else Choose(A, People);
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
			if (A.Stay < 0) Choose(A, People);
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
		for (const CrowdPoint& P : People) Avoid(P.X, P.Z, .62, A.bStays ? 2.5 : 6);
		for (const Animal& Other : Herd)
			if (&Other != &A && Other.bOn) Avoid(Other.X, Other.Z, .8, 3);
		if (EyeY < 1.8) Avoid(EyeX, EyeZ, 1.1, 5);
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
		const double Wish = A.Walks > .5 ? std::atan2(-A.VX, -A.VZ) : Facing(A), Off = std::atan2(std::sin(Wish - A.Yaw), std::cos(Wish - A.Yaw));
		A.Yaw += Off * std::min(1., Dt * (A.Walks > .5 ? 8 : 3));

		// The dance, blended with the last one and with running
		if (A.bStays && (A.Next -= Dt) < 0) Perform(A, I);
		A.Mix = std::min(1., A.Mix + Dt / .5);
		const double T = Beat + A.Lag;
		AnimalPose J = AnimalMoves::Dance(A.Now, T, A.K);
		if (A.Mix < 1) J.Blend(AnimalMoves::Dance(A.Was, T, A.K), 1 - A.Mix * A.Mix * (3 - 2 * A.Mix));
		if (A.Walks > .001) J.Blend(AnimalMoves::Walk(Its.Step, A.Phase, AnimalMoves::Stride(Its.Step, A.Speed) / A.Size), A.Walks);

		const double Turned = A.Yaw + J[AnimalPose::Spin], Size = A.Size * A.Grown * A.Grown * (3 - 2 * A.Grown), BackX = std::sin(Turned), BackZ = std::cos(Turned);
		float* Cell = CellsOf(I);
		for (int N = 0; N < 16; N++) Cell[N] = float(J[N]);
		for (int N = 0; N < 4; N++) Cell[5 * 4 + N] = float(J[AnimalPose::EarLeft + N]);
		Cell[6 * 4 + 3] = float(std::sin(T * AnimalMoves::Pi));
		Cell[13 * 4] = float(A.X);
		Cell[13 * 4 + 1] = float(A.Z);
		Cell[13 * 4 + 2] = float(Turned);
		Cell[13 * 4 + 3] = float(Size);

		// The way of the rainbow
		std::vector<Past>& Ways = A.Ways;
		if (Dt > 0 || Ways.empty()) Ways.push_back({Time, A.X + BackX * .17 * Size, A.Z + BackZ * .17 * Size});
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
			To[0] = float(One.X + (Two.X - One.X) * Between + BackX * Share * Behind * Size);
			To[1] = float(One.Z + (Two.Z - One.Z) * Between + BackZ * Share * Behind * Size);
		}
	}

	std::vector<AnimalKind> Kinds;
	std::vector<CrowdSpot> Spots;
	double FocusX, FocusZ;
	CrowdMap Map;
	std::vector<Animal> Herd;
	std::vector<float> Table;
	int64_t Seed = 20262027;
	double Time = 0, Wait = 0;
	bool bBegan = false, bChanged = true, bPlanned = false; // bPlanned: one has looked for its way in this frame
};
}
