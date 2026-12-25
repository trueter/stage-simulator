// What people with recorded moves do: who walks, stands, talks or dances which move, and where in it they are. Crowd.h says where everybody is and what they are up to.
// Knows nothing about Unreal, so Tests/acting.cpp can try it.
#pragma once

#include "Crowd.h"

#include <algorithm>
#include <cmath>
#include <utility>
#include <vector>

namespace Stage
{
enum class ActKind { Stand, Talk, Dance, Walk };

/** One recorded move, which begins again when it ends. */
struct ActMove
{
	ActKind Kind;
	double Seconds;
	double Beats = 0; // how many beats of the music it takes. 0: it has no beat, and goes on at its own speed
	double Speed = 1; // metres a second, for walking
};

/** Where somebody is in which move. */
struct Act
{
	int Move = -1;     // -1: none yet
	double At = 0;     // seconds
	double Blend = 0;  // seconds to come over from the last move, when it is new
	bool bNew = false; // this frame
};

class Acting
{
public:
	explicit Acting(std::vector<ActMove> InMoves) : Moves(std::move(InMoves)), Folk(size_t(CrowdPeople))
	{
		for (size_t I = 0; I < Moves.size(); I++)
			if (Moves[I].Seconds > 0) Known[size_t(Moves[I].Kind)].push_back(int(I));
	}

	/** Without walking and something to do on the spot nobody can be shown. */
	bool IsThere() const { return !Of(ActKind::Walk).empty() && !(Of(ActKind::Dance).empty() && Of(ActKind::Stand).empty()); }

	/** Dt: seconds, 0 while time stands still. Beat: how many the music has played. */
	const Act& Update(int I, const CrowdPose& Now, double Dt, double Beat)
	{
		One& P = Folk[size_t(I)];
		if (P.Guest != Now.Guest) // somebody new has this place
		{
			P = One();
			P.Guest = Now.Guest;
		}
		P.bWalks = Now.Walks > (P.bWalks ? .3 : .55); // two limits, so that nobody who is pushed a little starts to walk and stops again
		P.Busy = std::max(0., P.Busy - Dt);
		const int Next = P.Busy > 0 ? P.Does.Move : P.bWalks ? Pick(ActKind::Walk, Now.K) : OnTheSpot(Now);
		P.Does.bNew = Next != P.Does.Move;
		if (P.Does.bNew)
		{
			P.Does.Blend = P.Does.Move < 0 ? 0 : P.bWalks || Moves[size_t(P.Does.Move)].Kind == ActKind::Walk ? .35 : .7;
			P.Busy = std::max(.35, P.Does.Blend);
			P.Does.Move = Next;
			P.Does.At = Now.Q * Moves[size_t(Next)].Seconds; // not all of them at the same point
		}
		const ActMove& M = Moves[size_t(Next)];
		if (M.Kind == ActKind::Walk) P.Does.At += Dt * std::clamp(Now.Speed / (M.Speed * std::max(.5, Now.Size)), .5, 1.8); // so that no foot slides
		else if (M.Beats > 0) P.Does.At = ((Beat - Now.Lag) * Now.Half + std::floor(Now.Q * M.Beats)) * M.Seconds / M.Beats; // whole beats apart, so that all of them are in time
		else P.Does.At += Dt;
		P.Does.At = std::fmod(P.Does.At, M.Seconds);
		if (P.Does.At < 0) P.Does.At += M.Seconds;
		return P.Does;
	}

private:
	struct One
	{
		int Guest = 0;
		Act Does;
		bool bWalks = false;
		double Busy = 0; // seconds until they have come over to this move. Another one would make them jump
	};

	const std::vector<int>& Of(ActKind Kind) const { return Known[size_t(Kind)]; }
	/** Share: from 0 to 1. The same share always gives the same move. */
	int Pick(ActKind Kind, double Share) const
	{
		const std::vector<int>& All = Of(Kind);
		return All[std::min(All.size() - 1, size_t(Share * double(All.size())))];
	}
	int OnTheSpot(const CrowdPose& Now) const
	{
		const double Share = Part(Now.K * 7 + Now.Move * .381966); // another one whenever Crowd.h changes the move
		if (Now.Kind == CrowdKind::Chat && !Of(ActKind::Talk).empty()) return Pick(ActKind::Talk, Share);
		const bool bRests = Now.Kind == CrowdKind::Chat || (Now.Kind == CrowdKind::Far && Part(Share * 13) < .5); // further back, half of them only listen
		if (Of(ActKind::Dance).empty() || (bRests && !Of(ActKind::Stand).empty())) return Pick(ActKind::Stand, Share);
		return Pick(ActKind::Dance, Share);
	}
	static double Part(double V) { return V - std::floor(V); }

	std::vector<ActMove> Moves;
	std::vector<int> Known[4]; // of every kind, the numbers of its moves
	std::vector<One> Folk;
};
}
