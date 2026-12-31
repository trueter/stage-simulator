// Checks whose turn it is to control the app without Unreal, for tools/mcp/mcp.test.ts. Says which line is wrong.
#include "../Source/StageSimulator/ControlTurn.h"
#include <cstdio>

static int Wrong = 0;
static void Is(bool bRight, int Line)
{
	if (bRight) return;
	std::printf("line %d is wrong\n", Line);
	Wrong++;
}
#define IS(What) Is((What), __LINE__)

int main()
{
	Stage::ControlTurn T;
	IS(!T.IsTaken(0));
	IS(!T.Ask("a", 0).empty()); // nobody without begin_work
	IS(!T.Begin("a", "", "goal", {}, 0).empty() && !T.Begin("", "A", "goal", {}, 0).empty());

	IS(T.Begin("a", "Plan mode agent", "Try the cards", {"Open M2", "Type a size", "Close it"}, 10).empty());
	IS(T.Head() == "Plan mode agent: step 1 of 3" && T.Goal() == "Try the cards" && T.Aim() == "Open M2" && T.Doing(10) == "Waiting for the agent");
	IS(T.Ask("a", 11).empty() && T.Is("a") && !T.Is("b") && !T.Is(""));
	IS(T.Ask("b", 11).find("Plan mode agent") != std::string::npos && !T.Begin("b", "B", "goal", {}, 11).empty());
	IS(T.GoTo("a", 3, 12).empty() && T.Aim() == "Close it" && T.Head() == "Plan mode agent: step 3 of 3");
	IS(!T.GoTo("a", 0, 12).empty() && !T.GoTo("a", 4, 12).empty() && !T.GoTo("b", 1, 12).empty() && T.Aim() == "Close it");

	T.Does("b", "Looking", 13); // others can look without showing up
	IS(T.Doing(13) == "Waiting for the agent");
	T.Does("a", "Taking a picture", 13);
	IS(T.Doing(30) == "Taking a picture");
	T.Did("b", 30);
	IS(T.Doing(30) == "Taking a picture");
	T.Did("a", 31);
	IS(T.Doing(32) == "Taking a picture" && T.Doing(35) == "Waiting for the agent" && T.Doing(31 + 125) == "Nothing heard for 2 min");

	IS(!T.Begin("b", "B", "goal", {}, 31 + 119).empty());
	IS(T.Ask("a", 31 + 300).empty()); // silent for long, but nobody else came
	IS(T.Begin("b", "B", "Its goal", {}, 331 + 121).empty());
	IS(T.Head() == "B" && T.Goal().empty() && T.Aim() == "Its goal" && !T.Ask("a", 453).empty() && !T.End("a").empty());
	T.Does("b", "Taking a picture", 460);
	IS(!T.Begin("a", "A", "goal", {}, 460 + 130).empty()); // busy is not silent
	T.Did("b", 600);
	IS(T.IsTaken(600 + 599) && !T.IsTaken(600 + 601) && !T.Ask("b", 1201).empty());

	IS(T.Begin("c", "C", "goal", {}, 1210).empty() && T.IsHeard("c", 1210 + 29, 30) && !T.IsHeard("c", 1210 + 31, 30) && !T.IsHeard("a", 1211, 30)); // a held button
	T.Does("c", "Taking a picture", 1250);
	IS(T.IsHeard("c", 1250 + 40, 30));
	T.Did("c", 1291);
	IS(T.IsHeard("c", 1292, 30) && T.End("c").empty() && !T.IsHeard("c", 1292, 30));

	IS(T.Begin("a", "A", "goal", {}, 1300).empty() && T.Begin("a", "A", "next goal", {}, 1301).empty() && T.Aim() == "next goal");
	IS(T.End("a").empty() && !T.IsTaken(1301) && T.Begin("b", "B", "goal", {}, 1301).empty());
	return Wrong ? 1 : 0;
}
