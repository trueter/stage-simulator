#include "DemoPlayer.h"

#include <algorithm>
#include <chrono>
#include <cstddef>
#include <cstring>

namespace Stage
{
	DemoPlayer::DemoPlayer(std::string InScript, size_t InSize)
	{
		Thread = std::thread([this, Script = std::move(InScript), InSize] { Run(Script, InSize); });
	}

	DemoPlayer::~DemoPlayer()
	{
		Stop = true;
		Thread.join();
	}

	void DemoPlayer::Run(const std::string& Script, size_t Size)
	{
		using Clock = std::chrono::steady_clock;
		static constexpr std::chrono::milliseconds Step(25);
		DemoScript Demo(Script, Size);
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Known = Demo.Names;
			Wrong = Demo.Problem;
		}
		double Seconds = 0; // stands still during a rest
		int Drawn = -1;
		Clock::time_point Next = Clock::now(), Last = Next;
		while (!Stop && Demo.Problem.empty())
		{
			std::this_thread::sleep_until(Next);
			const Clock::time_point T = Clock::now();
			const double Passed = std::chrono::duration<double>(T - Last).count();
			Last = T;
			Next = std::max(Next + Step, T); // after a hiccup it goes on from here, and does not catch up
			const int Wanted = Choice;
			if (Wanted < 0)
			{
				Now = Drawn = -1;
				continue;
			}
			const bool bHeld = Held;
			if (bHeld && Wanted == Drawn) continue;
			if (!bHeld) Seconds += std::min(Passed, .25);
			Drawn = Wanted;
			const int Shows = Demo.Draw(Wanted, Seconds);
			std::lock_guard<std::mutex> Hold(Lock);
			Wrong = Demo.Problem;
			if (Shows < 0) break;
			Frame.assign(Demo.Frame.begin(), Demo.Frame.begin() + std::ptrdiff_t(Size));
			std::memcpy(&Video, Demo.Frame.data() + Size, sizeof(Tent));
			News = true;
			Now = Shows;
		}
		Now = -1;
	}

	bool DemoPlayer::Newest(std::vector<uint8_t>& Out, Tent& OnTent)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		if (!News) return false;
		News = false;
		Out = Frame;
		OnTent = Video;
		return true;
	}

	std::vector<std::string> DemoPlayer::Names()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return Known;
	}

	std::string DemoPlayer::Problem()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return Wrong;
	}
}
