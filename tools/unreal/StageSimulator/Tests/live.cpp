// Tries how the DemoPlayer hands on what somebody presses who plays live, for live.test.ts, with a script that only writes down what it is asked.
#include "../Source/StageSimulator/DemoPlayer.cpp"

#include "plain-output.h"
#include <algorithm>
#include <array>
#include <cstdio>

static std::mutex Pen;
static std::vector<Stage::Choices> Asked;
static std::vector<std::array<double, 5>> Lots;

struct Stage::DemoScript::Engine
{
};

namespace Stage
{
	DemoScript::DemoScript(const std::string&, size_t InSize) : Names{"All"}, Frame(InSize + sizeof(Tent) + sizeof(LiveNow) + sizeof(Heard) + sizeof(Choices) + sizeof(SoundLot)) {}
	DemoScript::~DemoScript() = default;
	int DemoScript::Know(int, const std::string& Dat, const std::string& Ext) { return int(Dat.size() + Ext.size()); }
	int DemoScript::Draw(int, double, const Choices& With, const SoundLot* Sound)
	{
		std::lock_guard<std::mutex> Hold(Pen);
		Asked.push_back(With);
		if (Sound->Count > 0) Lots.push_back({Sound->From, Sound->Rate, Sound->Count, Sound->Ago, Sound->Samples[0]});
		return 0;
	}
}

static void Rest(int Milliseconds) { std::this_thread::sleep_for(std::chrono::milliseconds(Milliseconds)); }
/** Waits until Done says so, because a busy computer for tests stands still now and then. After ten seconds it goes on, and the test sees what is missing. */
template <typename T>
static void WaitUntil(const T& Done)
{
	for (int I = 0; I < 2000; I++)
	{
		{
			std::lock_guard<std::mutex> Hold(Pen);
			if (Done()) return;
		}
		Rest(5);
	}
}
static void Say(const Stage::Choices& With) { std::printf("%g %g %g %g\n", With.Live, With.Pressed, With.Value, With.Ago); }

static void Presses()
{
	using Stage::Press;
	Stage::DemoPlayer Player("", 8);
	Player.Play(0);
	WaitUntil([] { return !Asked.empty(); });
	Player.PlayLive(true);
	Player.Give(Press::Level, 2);
	for (int I = 0; I < 3; I++) Player.Give(Press::Tap, 1);
	Player.Give(Press::Bpm, 126.5);
	Player.Give(Press::Drop, 1);
	WaitUntil([] { return std::count_if(Asked.begin(), Asked.end(), [](const Stage::Choices& One) { return One.Pressed > 0; }) >= 6; });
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
	WaitUntil([] { return Asked.size() > 3; });
	std::lock_guard<std::mutex> Hold(Pen);
	Stage::Choices Sum;
	for (const Stage::Choices& One : Asked) Sum.Pressed += One.Pressed;
	Say(Sum);
}

/** Sound: every sample arrives once and in order, and only the newest are kept after a hiccup. */
static void Sounds()
{
	Stage::DemoPlayer Player("", 8);
	Player.Play(0);
	WaitUntil([] { return !Asked.empty(); });
	Player.ListenTo(Stage::SoundFrom::Microphone);
	float Next = 0;
	const auto Give = [&Player, &Next](size_t Count)
	{
		std::vector<float> Lot(Count);
		for (float& V : Lot) V = Next++;
		Player.Hear(Lot.data(), Lot.size(), 44100);
	};
	const auto Arrived = []
	{
		double Sum = 0;
		for (const auto& Lot : Lots) Sum += Lot[2];
		return Sum;
	};
	for (int I = 0; I < 20; I++)
	{
		Give(441);
		Rest(10);
		WaitUntil([&] { return Next - Arrived() < 4000; }); // or the oldest would be lost, as it should
	}
	WaitUntil([&] { return Arrived() >= Next; });
	const double Before = Next;
	Give(20000);
	WaitUntil([&] { return Arrived() > Before; });
	std::lock_guard<std::mutex> Hold(Pen);
	for (const auto& [From, Rate, Count, Ago, First] : Lots) std::printf("%g %g %g %g %g\n", From, Rate, Count, Ago, First);
}

int main(int, char** Words)
{
	const std::string What = Words[2];
	if (What == "sizes") std::printf("%zu %zu %zu %zu %zu\n", sizeof(Stage::Tent), sizeof(Stage::LiveNow), sizeof(Stage::Heard), sizeof(Stage::Choices), sizeof(Stage::SoundLot));
	else if (What == "sound") Sounds();
	else Presses();
}
