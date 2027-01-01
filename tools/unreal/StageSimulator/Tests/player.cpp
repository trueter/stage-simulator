// Tries the clocks of the DemoPlayer for looks.test.ts, with a script that only writes down what it is asked.
#include "../Source/StageSimulator/DemoPlayer.cpp"

#include <cstdio>

static std::mutex Pen;
static std::vector<std::pair<double, Stage::Choices>> Asked;

struct Stage::DemoScript::Engine
{
};

namespace Stage
{
	DemoScript::DemoScript(const std::string&, size_t InSize) : Names{"All"}, Frame(InSize + sizeof(Tent) + sizeof(LiveNow) + sizeof(Heard) + sizeof(Choices) + sizeof(SoundLot)) {}
	DemoScript::~DemoScript() = default;
	int DemoScript::Know(int, const std::string& Dat, const std::string& Ext) { return int(Dat.size() + Ext.size()); }
	int DemoScript::Draw(int, double Seconds, const Choices& With, const SoundLot*)
	{
		std::lock_guard<std::mutex> Hold(Pen);
		Asked.push_back({Seconds, With});
		static LiveNow Live; // as much of a live show as a blackout needs
		Live.On = With.Live > 0;
		if (With.Pressed == double(Press::Blackout)) Live.Dark = float(With.Value);
		std::memcpy(Frame.data() + Frame.size() - sizeof(SoundLot) - sizeof(Choices) - sizeof(Heard) - sizeof(LiveNow), &Live, sizeof(LiveNow));
		return 0;
	}
}

/** Lets it run, and prints how far each clock has gone meanwhile, how many frames there were, and how bright the last one was. */
static void Wait(int Milliseconds)
{
	std::this_thread::sleep_for(std::chrono::milliseconds(60)); // what was changed just now has arrived
	std::pair<double, Stage::Choices> From;
	{
		std::lock_guard<std::mutex> Hold(Pen);
		From = Asked.back();
		Asked.clear();
	}
	std::this_thread::sleep_for(std::chrono::milliseconds(Milliseconds));
	std::lock_guard<std::mutex> Hold(Pen);
	const size_t Frames = Asked.size();
	if (!Frames) Asked.push_back(From);
	const auto& [Seconds, With] = Asked.back();
	std::printf("%.6f %.6f %.6f %.6f %zu %g\n", Seconds - From.first, With.WireTime - From.second.WireTime, With.SignTime - From.second.SignTime, With.Clock - From.second.Clock, Frames, With.Level);
}

int main()
{
	Stage::DemoPlayer Player("", 8);
	Stage::Choices What;
	Player.Play(0);
	Wait(300);
	Player.Choose(What, {2, .5, 3});
	Wait(300);
	What.Level = .5;
	Player.Choose(What, {0, 1, 1});
	Wait(300);
	Player.Choose(What, {1, 1, 1});
	Player.Hold(true);
	Wait(300);
	What.Level = .25;
	Player.Choose(What, {1, 1, 1}); // while time stands still, a new choice shows at once
	Wait(100);
	Player.Hold(false);
	Player.Play(-1);
	Wait(100);

	// A blackout is over once it is let go of, also if the rest begins at that moment, or before it
	static Stage::LiveNow Live;
	const auto IsDark = [&Player]
	{
		std::this_thread::sleep_for(std::chrono::milliseconds(150));
		std::vector<uint8_t> Frame;
		Stage::Tent Video;
		Stage::Heard Heard;
		Player.Newest(Frame, Video, Live, Heard); // without a new frame, Live stays as it was
		return Live.Dark > 0;
	};
	// A busy computer may not get round to a frame in time, so this waits for the change, but not for ever
	const auto Becomes = [&IsDark](bool bDark)
	{
		for (int Tries = 0; Tries < 60; Tries++)
			if (IsDark() == bDark) return true;
		return false;
	};
	const auto Rest = [&Player](bool bLate)
	{
		if (!bLate) Player.Give(Stage::Press::Blackout, 0);
		Player.Play(-1);
		std::this_thread::sleep_for(std::chrono::milliseconds(100));
		if (bLate) Player.Give(Stage::Press::Blackout, 0);
		Player.Play(0);
	};
	Player.PlayLive(true);
	Player.Play(0);
	for (const bool bLate : {false, true})
	{
		Player.Give(Stage::Press::Blackout, 1);
		const bool bHeld = Becomes(true), bStill = IsDark();
		Rest(bLate);
		std::printf("%d %d %d\n", bHeld, bStill, !Becomes(false));
	}
}
