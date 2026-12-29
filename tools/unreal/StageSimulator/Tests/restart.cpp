// Checks when the app restarts for an agent, without Unreal, for tools/mcp/restart.test.ts. Says which line is wrong.
#include "../Source/StageSimulator/RestartAsk.h"
#include <cstdio>

static int Wrong = 0;
static void Is(bool bRight, int Line)
{
	if (bRight) return;
	std::printf("line %d is wrong\n", Line);
	Wrong++;
}
#define IS(What) Is((What), __LINE__)

using Stage::RestartAsk;
using Step = RestartAsk::Step;

/** Somebody asks every second from one time to another, as tools/mcp/restart.ts does. */
static void Run(RestartAsk& R, double From, double To, double Touched, const char* Busy = "")
{
	for (double T = From; T <= To; T++)
	{
		R.Ask("a", "Builder", "A new build", T);
		R.Tick(T, Busy, T - Touched);
	}
}

int main()
{
	{
		RestartAsk R;
		R.Tick(0, "", 1e9);
		IS(R.Now(0) == Step::Nobody && !R.IsShown());
		IS(!R.Ask("", "A", "why", 0).empty() && !R.Ask("a", "", "why", 0).empty() && !R.Ask("a", "A", "", 0).empty() && !R.IsShown());
		Run(R, 0, 299, 0); // the last touch was at 0
		IS(R.Now(299) == Step::Waits && R.Head() == "Builder wants to restart the app" && R.Reason() == "A new build");
		IS(R.Ask("b", "B", "another", 299).find("Builder") != std::string::npos);
		Run(R, 300, 359, 0);
		IS(R.Now(359) == Step::Counts && R.Next(359).find("in 1 s") != std::string::npos && R.Next(300).find("in 60 s") != std::string::npos);
		Run(R, 360, 360, 0);
		IS(R.Now(360) == Step::Agreed && !R.IsShown());
		R.Tick(370, "", 0);
		IS(R.Now(370) == Step::Agreed); // it is decided
		R.Tick(376, "", 0);
		IS(R.Now(376) == Step::Nobody); // but nobody is there to start it again
	}
	{
		RestartAsk R; // a hand on the app, or a show, ends the countdown, and it begins again at 60
		Run(R, 1000, 1050, 0);
		IS(R.Now(1050) == Step::Counts);
		Run(R, 1051, 1051, 1051);
		IS(R.Now(1051) == Step::Waits);
		Run(R, 1351, 1351, 1051);
		IS(R.Now(1351) == Step::Counts && R.Next(1351).find("in 60 s") != std::string::npos);
		Run(R, 1352, 9000, 0, "Light data arrives");
		IS(R.Now(9000) == Step::Waits && R.Next(9000) == "Light data arrives");
		R.Go(); // a person may even then
		IS(R.Now(9000) == Step::Agreed);
	}
	{
		RestartAsk R;
		Run(R, 0, 5, 0);
		R.PutOff(5);
		IS(R.Now(6) == Step::PutOff && !R.IsShown() && R.Next(6).find("15 min") != std::string::npos);
		IS(R.Ask("a", "Builder", "A new build", 6).empty() && R.Ask("b", "B", "why", 7).empty() && !R.IsShown());
		R.Go();
		IS(R.Now(7) == Step::PutOff);
		IS(R.Ask("b", "B", "why", 906).empty() && R.IsShown());
		R.Cancel("a");
		IS(R.IsShown());
		R.Cancel("b");
		IS(R.Now(907) == Step::Nobody);
		IS(R.Ask("a", "A", "why", 910).empty() && R.IsShown());
		R.Tick(930, "", 1e9); // whoever asked has gone
		IS(R.Now(930) == Step::Nobody);
	}
	return Wrong ? 1 : 0;
}
