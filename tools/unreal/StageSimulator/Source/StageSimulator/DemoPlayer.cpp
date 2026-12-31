#include "DemoPlayer.h"

#include <algorithm>
#include <chrono>
#include <cstddef>
#include <cstring>
#include <memory>
#include <utility>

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
		const auto Sound = std::make_unique<SoundLot>();
		float Told = 0;
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Known = Demo.Names;
			Wrong = Demo.Problem;
		}
		double Seconds = 0, Wires = 0, Sign = 0, Real = 0; // they stand still during a rest
		int Drawn = -1;
		Choices With;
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
				std::lock_guard<std::mutex> Hold(Lock);
				if (Choice >= 0) continue; // somebody has begun just now
				Pressed.clear();
				Waiting.clear();
				continue;
			}
			const bool bHeld = Held;
			Notes Fresh;
			{
				std::lock_guard<std::mutex> Hold(Lock);
				if (Book.Number && Book.Chapters < 0)
				{
					Fresh.Number = Book.Number;
					Fresh.Dat.swap(Book.Dat);
					Fresh.Ext.swap(Book.Ext);
				}
			}
			if (Fresh.Number)
			{
				const int Chapters = Demo.Know(Fresh.Number, Fresh.Dat, Fresh.Ext);
				std::lock_guard<std::mutex> Hold(Lock);
				if (Book.Number == Fresh.Number) Book.Chapters = Chapters;
			}
			Choices Asked;
			DemoSpeeds How;
			{
				std::lock_guard<std::mutex> Hold(Lock);
				Asked = Chosen;
				How = Fast;
				Asked.Live = bPlayed;
				if (!Pressed.empty())
				{
					const Given& First = Pressed.front();
					Asked.Pressed = double(First.What);
					Asked.Value = First.Value;
					Asked.Ago = std::max(0., std::chrono::duration<double>(T - First.At).count());
					Pressed.pop_front();
				}
				else if (bPlayed && Playing.On > 0 && Playing.Dark > 0 && !bDark) // it was let go of just before a rest or during it. The stage must never stay dark
				{
					Asked.Pressed = double(Press::Blackout);
					Asked.Value = 0;
				}
				Sound->From = double(Source);
				Sound->Rate = WaitingRate;
				Sound->Count = bHeld ? 0 : double(Waiting.size());
				Sound->Ago = std::max(0., std::chrono::duration<double>(T - HeardAt).count());
				Sound->Link = bLink;
				Sound->Said = Said;
				Sound->SaidAgo = std::max(0., std::chrono::duration<double>(T - SaidAt).count());
				Sound->Song = Song;
				Sound->Second = Second + std::chrono::duration<double>(T - SecondAt).count();
				if (!bHeld) std::copy(Waiting.begin(), Waiting.end(), Sound->Samples);
				Waiting.clear();
			}
			if (!bHeld)
			{
				const double By = std::min(Passed, .25);
				Real += By;
				Seconds += By * How.All;
				Wires += How.All > 0 ? By * How.Wires : 0;
				Sign += How.All > 0 ? By * How.Sign : 0;
			}
			Asked.WireTime = Wires;
			Asked.SignTime = Sign;
			Asked.Clock = Real;
			if (bHeld && Wanted == Drawn && Asked == With) continue;
			Drawn = Wanted;
			With = Asked;
			const int Shows = Demo.Draw(Wanted, Seconds, With, Sound.get());
			std::lock_guard<std::mutex> Hold(Lock);
			Wrong = Demo.Problem;
			if (Shows < 0) break;
			Frame.assign(Demo.Frame.begin(), Demo.Frame.begin() + std::ptrdiff_t(Size));
			std::memcpy(&Video, Demo.Frame.data() + Size, sizeof(Tent));
			std::memcpy(&Playing, Demo.Frame.data() + Size + sizeof(Tent), sizeof(LiveNow));
			std::memcpy(&Hears, Demo.Frame.data() + Size + sizeof(Tent) + sizeof(LiveNow), sizeof(Heard));
			if (Hears.Told != Told)
			{
				Told = Hears.Told;
				if (Happened.size() > 50) Happened.erase(Happened.begin()); // nobody asks
				Happened.push_back({Hears.What, Hears.Sign, Hears.ByHand > 0});
			}
			News = true;
			Now = Shows;
		}
		Now = -1;
	}

	void DemoPlayer::Choose(const Choices& What, const DemoSpeeds& How)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		Chosen = What;
		Fast = How;
	}

	void DemoPlayer::PlayLive(bool bOn)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		bPlayed = bOn;
	}

	void DemoPlayer::Give(Press What, double Value)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		if (What == Press::Blackout) bDark = Value > 0;
		if (Choice < 0) return;
		Pressed.push_back({What, Value, std::chrono::steady_clock::now()});
	}

	void DemoPlayer::ListenTo(SoundFrom InFrom)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		Source = InFrom;
		Waiting.clear();
	}

	void DemoPlayer::Hear(const float* Samples, size_t Count, double Rate)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		if (Rate != WaitingRate) Waiting.clear();
		WaitingRate = Rate;
		HeardAt = std::chrono::steady_clock::now();
		Waiting.insert(Waiting.end(), Samples, Samples + Count);
		if (Waiting.size() > SoundLot::Most) Waiting.erase(Waiting.begin(), Waiting.end() - std::ptrdiff_t(SoundLot::Most)); // after a hiccup the oldest is lost
	}

	void DemoPlayer::UseLink(bool bOn)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		bLink = bOn;
		Said = {};
	}

	void DemoPlayer::TellLink(const LinkNow& Says)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		Said = Says;
		SaidAt = std::chrono::steady_clock::now();
	}

	void DemoPlayer::Know(int Number, std::string Dat, std::string Ext)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		Book = {Number, -1, std::move(Dat), std::move(Ext)};
	}

	int DemoPlayer::ChaptersOf(int Number)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return Book.Number == Number ? Book.Chapters : -1;
	}

	void DemoPlayer::TellSong(int Number, double InSecond, std::chrono::steady_clock::time_point When)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		Song = Number;
		Second = InSecond;
		SecondAt = When;
	}

	std::vector<DemoPlayer::Event> DemoPlayer::Events()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return std::exchange(Happened, {});
	}

	bool DemoPlayer::Newest(std::vector<uint8_t>& Out, Tent& OnTent, LiveNow& OfLive, Heard& OfSound)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		if (!News) return false;
		News = false;
		Out = Frame;
		OnTent = Video;
		OfLive = Playing;
		OfSound = Hears;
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
