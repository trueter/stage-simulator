// Which agent controls the app, and what it is doing. One at a time, so that nobody moves the camera while another one takes a picture.
// Knows nothing about Unreal, so Tests/turn.cpp can check it without. All times are seconds on any clock that only goes up.
#pragma once

#include <string>
#include <vector>

namespace Stage
{
	class ControlTurn
	{
	public:
		static constexpr double Patience = 120;  // after so much silence another agent may take over
		static constexpr double Holds = 30;      // and a button that it holds down comes up again after so much
		static constexpr double Forgotten = 600; // and after so much nobody has the turn any more

		// Each gives back nothing if it worked, otherwise what to tell the agent. Who: a key that every agent makes for itself.
		std::string Begin(const std::string& Who, const std::string& Name, const std::string& Wish, const std::vector<std::string>& Steps, double Now);
		/** May this agent change something? */
		std::string Ask(const std::string& Who, double Now);
		/** Goes on to a step, counted from 1. */
		std::string GoTo(const std::string& Who, int Step, double Now);
		std::string End(const std::string& Who);
		void Clear() { *this = ControlTurn(); }

		/** A command begins, in words such as "Taking a picture", and is done. Those of others do not count. */
		void Does(const std::string& Who, const std::string& What, double Now);
		void Did(const std::string& Who, double Now);

		bool IsTaken(double Now) const { return !Its.empty() && Now - Heard < Forgotten; }
		/** Such as "Plan mode agent: step 1 of 3". */
		std::string Head() const;
		/** The goal, if Aim says a step. */
		std::string Goal() const { return All.empty() ? std::string() : For; }
		/** The step in words, or the goal if there are no steps. */
		std::string Aim() const;
		std::string Doing(double Now) const;

		/** It has the turn, and is busy or was heard within so many seconds. An agent that has crashed says nothing, and does not end its turn. */
		bool IsHeard(const std::string& Who, double Now, double Within) const { return Is(Who) && IsTaken(Now) && (bBusy || Now - Heard < Within); }

		bool Is(const std::string& Who) const { return !Who.empty() && Who == Its; }

	private:
		std::string Its, Called, For, Last;
		std::vector<std::string> All;
		size_t At = 0;
		double Heard = 0;
		bool bBusy = false;
	};
}
