#include "ControlTurn.h"

namespace Stage
{
	static const char* const Nobody = "Say who you are and what you are about to do first: begin_work";

	std::string ControlTurn::Begin(const std::string& Who, const std::string& Name, const std::string& Wish, const std::vector<std::string>& Steps, double Now)
	{
		if (Who.empty() || Name.empty() || Wish.empty()) return "A name and a goal are missing";
		if (Who != Its && IsTaken(Now) && (bBusy || Now - Heard < Patience)) return Head() + ", " + Aim() + ". Only one agent controls the app at a time. Wait until it is done, or ask the person. get_status works meanwhile";
		Clear();
		Its = Who;
		Called = Name;
		For = Wish;
		All = Steps;
		Heard = Now;
		return {};
	}

	std::string ControlTurn::Ask(const std::string& Who, double Now)
	{
		if (!Who.empty() && Who == Its && IsTaken(Now))
		{
			Heard = Now;
			return {};
		}
		if (!IsTaken(Now)) return Nobody;
		return Head() + ", " + Aim() + ". It controls the app now. Wait until it is done, then call begin_work";
	}

	std::string ControlTurn::GoTo(const std::string& Who, int Step, double Now)
	{
		const std::string No = Ask(Who, Now);
		if (!No.empty()) return No;
		if (Step < 1 || size_t(Step) > All.size()) return "There are " + std::to_string(All.size()) + " steps";
		At = size_t(Step) - 1;
		return {};
	}

	std::string ControlTurn::End(const std::string& Who)
	{
		if (Who.empty() || Who != Its) return "You do not control the app";
		Clear();
		return {};
	}

	void ControlTurn::Does(const std::string& Who, const std::string& What, double Now)
	{
		if (Who.empty() || Who != Its) return;
		Last = What;
		Heard = Now;
		bBusy = true;
	}

	void ControlTurn::Did(const std::string& Who, double Now)
	{
		if (Who.empty() || Who != Its) return;
		Heard = Now;
		bBusy = false;
	}

	std::string ControlTurn::Head() const
	{
		return All.empty() ? Called : Called + ": step " + std::to_string(At + 1) + " of " + std::to_string(All.size());
	}

	std::string ControlTurn::Aim() const { return All.empty() ? For : All[At]; }

	std::string ControlTurn::Doing(double Now) const
	{
		const double Quiet = Now - Heard;
		if (bBusy || (Quiet < 3 && !Last.empty())) return Last; // long enough to read it
		if (Quiet < 60) return "Waiting for the agent";
		return "Nothing heard for " + std::to_string(int(Quiet / 60)) + " min";
	}
}
