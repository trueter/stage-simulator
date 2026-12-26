// Tries how the DemoPlayer hands on what somebody presses who plays live, for live.test.ts, with a script that only writes down what it is asked.
#include "../Source/StageApp/DemoPlayer.cpp"

#include "plain-output.h"
#include <cstdio>

static std::mutex Pen;
static std::vector<Stage::Choices> Asked;

struct Stage::DemoScript::Engine
{
};

namespace Stage
{
	DemoScript::DemoScript(const std::string&, size_t InSize) : Names{"All"}, Frame(InSize + sizeof(Tent) + sizeof(LiveNow) + sizeof(Choices)) {}
	DemoScript::~DemoScript() = default;
	int DemoScript::Draw(int, double, const Choices& With)
	{
		std::lock_guard<std::mutex> Hold(Pen);
		Asked.push_back(With);
		return 0;
	}
}

static void Rest(int Milliseconds) { std::this_thread::sleep_for(std::chrono::milliseconds(Milliseconds)); }
static void Say(const Stage::Choices& With) { std::printf("%g %g %g %g\n", With.Live, With.Pressed, With.Value, With.Ago); }

int main()
{
	using Stage::Press;
	Stage::DemoPlayer Player("", 8);
	Player.Play(0);
	Rest(100);
	Player.PlayLive(true);
	Player.Give(Press::Level, 2);
	for (int I = 0; I < 3; I++) Player.Give(Press::Tap, 1);
	Player.Give(Press::Bpm, 126.5);
	Player.Give(Press::Drop, 1);
	Rest(300);
	{
		std::lock_guard<std::mutex> Hold(Pen);
		for (const Stage::Choices& One : Asked)
			if (One.Pressed > 0) Say(One);
	}
	Player.PlayLive(false);
	Player.Play(-1);
	Rest(60);
	Player.Give(Press::Drop, 1);
	Rest(100);
	{
		std::lock_guard<std::mutex> Hold(Pen);
		Asked.clear();
	}
	Player.Play(0);
	Rest(100);
	std::lock_guard<std::mutex> Hold(Pen);
	Stage::Choices Sum;
	for (const Stage::Choices& One : Asked) Sum.Pressed += One.Pressed;
	Say(Sum);
}
