#include "RestartAsk.h"

#include <algorithm>
#include <cmath>

namespace Stage
{
	std::string RestartAsk::Ask(const std::string& Who, const std::string& Name, const std::string& Why, double Now)
	{
		if (Who.empty() || Name.empty() || Why.empty()) return "Say who asks, and why the app has to restart";
		if (It != Step::Nobody && Who != Its) return Called + " asks for a restart already: " + For + ". One is enough for both, so wait for it";
		if (It == Step::Nobody)
		{
			if (Now < Until) return {}; // Now() says that it was put off
			It = Step::Waits;
			Its = Who;
		}
		Called = Name;
		For = Why;
		Heard = Now;
		return {};
	}

	void RestartAsk::Cancel(const std::string& Who)
	{
		if (!Who.empty() && Who == Its) It = Step::Nobody;
	}

	void RestartAsk::Tick(double Now, const std::string& Busy, double Quiet)
	{
		if (It == Step::Nobody) return;
		if (Now - Heard > Gone) // also after a yes: nobody would start the app again
		{
			It = Step::Nobody;
			return;
		}
		if (It == Step::Agreed) return;
		Held = Busy;
		if (!bByItself || !Busy.empty() || Quiet < Untouched) It = Step::Waits;
		else if (It == Step::Waits)
		{
			It = Step::Counts;
			CountFrom = Now;
		}
		else if (Now - CountFrom >= Countdown) It = Step::Agreed;
	}

	void RestartAsk::Go()
	{
		if (IsShown()) It = Step::Agreed;
	}

	void RestartAsk::PutOff(double Now)
	{
		if (!IsShown()) return;
		It = Step::Nobody;
		Until = Now + Later;
	}

	RestartAsk::Step RestartAsk::Now(double At) const { return It == Step::Nobody && At < Until ? Step::PutOff : It; }

	std::string RestartAsk::Next(double At) const
	{
		switch (Now(At))
		{
		case Step::Nobody: return "Nobody asks for a restart";
		case Step::PutOff: return "The person chose Later. Ask again in " + std::to_string(int(std::ceil((Until - At) / 60))) + " min at the earliest";
		case Step::Agreed: return "The app restarts now";
		case Step::Counts: return "Restarts in " + std::to_string(std::max(1, int(std::ceil(CountFrom + Countdown - At)))) + " s, because nobody has touched the app for a while";
		case Step::Waits: break;
		}
		if (!bByItself) return "Waits for your answer";
		return Held.empty() ? "Otherwise it restarts when nobody has touched the app for " + std::to_string(int(Untouched / 60)) + " minutes" : Held;
	}
}
