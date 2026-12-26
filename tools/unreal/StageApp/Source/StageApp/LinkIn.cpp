#include "LinkIn.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstring>
#include <utility>

namespace Stage
{
	static constexpr size_t LinkAnswers = 8, LinkSoon = 4, LinkMost = 64; // clock answers that are kept, how many are wanted quickly, and how many programs are followed at most
	static constexpr double LinkSecond = 1e6;

	/** Microseconds. */
	static double LinkClock() { return std::chrono::duration<double, std::micro>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

	static uint64_t LinkNumber(const uint8_t* P, size_t Bytes)
	{
		uint64_t Out = 0;
		for (size_t I = 0; I < Bytes; I++) Out = Out << 8 | P[I];
		return Out;
	}

	/** One of the named parts of a packet, or null if it is not there with this size. */
	static const uint8_t* LinkPart(const uint8_t* P, size_t Size, const char* Name, size_t Wanted)
	{
		for (size_t I = 0; I + 8 <= Size;)
		{
			const size_t Its = size_t(LinkNumber(P + I + 4, 4));
			if (Its > Size - I - 8) return nullptr;
			if (std::memcmp(P + I, Name, 4) == 0) return Its == Wanted ? P + I + 8 : nullptr;
			I += 8 + Its;
		}
		return nullptr;
	}

	LinkIn::LinkIn(Taker InTake) : LinkIn(std::move(InTake), Place()) {}

	LinkIn::LinkIn(Taker InTake, Place InWhere) : Take(std::move(InTake)), Where(std::move(InWhere))
	{
		Thread = std::thread([this] { Listen(); });
	}

	LinkIn::~LinkIn()
	{
		Stop = true;
		Thread.join();
	}

	std::string LinkIn::Problem()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return Wrong;
	}

	bool LinkIn::Open()
	{
		std::string Why;
		if (Ear == Net::None) Ear = Net::Open(Where.Port, Why, Where.Group.c_str());
		if (Ear != Net::None && Voice == Net::None) Voice = Net::Open(0, Why);
		std::lock_guard<std::mutex> Hold(Lock);
		Wrong = Why.empty() ? Why : "This computer does not let the app listen for Link. " + Why;
		return Why.empty();
	}

	void LinkIn::Close()
	{
		for (Net::Socket* S : {&Ear, &Voice})
		{
			if (*S != Net::None) Net::Close(*S);
			*S = Net::None;
		}
	}

	int LinkIn::Members(uint64_t InSession) const
	{
		return int(std::count_if(Programs.begin(), Programs.end(), [InSession](const auto& One) { return One.second.Session == InSession; }));
	}

	/** The session that most programs are in. With as many in another one, it stays. */
	void LinkIn::Choose()
	{
		uint64_t Best = Members(Session) ? Session : 0;
		for (const auto& [Id, One] : Programs)
			if (Members(One.Session) > (Best ? Members(Best) : 0)) Best = One.Session;
		if (Best == Session) return;
		Session = Best;
		Answers.clear();
		Asked.clear();
		AskedAt = -1e18;
	}

	/** What the session agrees on. While a change goes round, some programs still tell the old one: the newer one begins at a later beat. */
	const LinkIn::Timeline* LinkIn::Agreed() const
	{
		const Timeline* Best = nullptr;
		for (const auto& [Id, One] : Programs)
			if (One.Session == Session && (!Best || One.Line.Beat > Best->Beat)) Best = &One.Line;
		return Best;
	}

	void LinkIn::Heard(const uint8_t* P, size_t Size, const std::string& From)
	{
		if (Size < 20 || std::memcmp(P, "_asdp_v\1", 8) != 0) return;
		const uint64_t Id = LinkNumber(P + 12, 8);
		if (P[8] == 3) Programs.erase(Id); // it says goodbye
		else if (P[8] == 1 || P[8] == 2)
		{
			const uint8_t* const Its = LinkPart(P + 20, Size - 20, "sess", 8);
			const uint8_t* const Line = LinkPart(P + 20, Size - 20, "tmln", 24);
			const uint8_t* const Door = LinkPart(P + 20, Size - 20, "mep4", 6);
			if (!Its || !Line) return;
			const Timeline Its24 = {int64_t(LinkNumber(Line, 8)), int64_t(LinkNumber(Line + 8, 8)), int64_t(LinkNumber(Line + 16, 8))};
			if (Its24.Long < 60'000'000 / 999 || Its24.Long > 60'000'000 / 20) return; // 20 to 999 beats a minute, as Link has it
			if (Programs.size() >= LinkMost && !Programs.count(Id)) return;
			Program& One = Programs[Id];
			if (One.Session != LinkNumber(Its, 8)) One.Doors.clear();
			One.Session = LinkNumber(Its, 8);
			One.Line = Its24;
			One.Until = LinkClock() + P[9] * LinkSecond;
			if (Door) One.Doors[From] = int(LinkNumber(Door + 4, 2)); // only ever the computer that spoke, so nobody can make us send elsewhere
		}
		else return;
		Choose();
		Say(false);
	}

	void LinkIn::Ask()
	{
		std::vector<std::pair<std::string, int>> Doors;
		for (const auto& [Id, One] : Programs)
			if (One.Session == Session) Doors.insert(Doors.end(), One.Doors.begin(), One.Doors.end());
		if (Doors.empty()) return;
		const std::pair<std::string, int>& Door = Doors[Turn++ % Doors.size()];
		const int64_t Ours = int64_t(LinkClock());
		uint8_t Packet[25] = {'_', 'l', 'i', 'n', 'k', '_', 'v', 1, 1, '_', '_', 'h', 't', 0, 0, 0, 8};
		for (int I = 0; I < 8; I++) Packet[17 + I] = uint8_t(uint64_t(Ours) >> (56 - I * 8));
		Asked[Ours] = Door;
		if (Asked.size() > LinkAnswers) Asked.erase(Asked.begin());
		Net::Send(Voice, Packet, sizeof(Packet), Door.first, Door.second);
	}

	void LinkIn::Answered(const uint8_t* P, size_t Size, const std::string& From, int FromPort)
	{
		const double Back = LinkClock();
		if (Size < 9 || std::memcmp(P, "_link_v\1\2", 9) != 0) return;
		const uint8_t* const Its = LinkPart(P + 9, Size - 9, "sess", 8);
		const uint8_t* const Theirs = LinkPart(P + 9, Size - 9, "__gt", 8);
		const uint8_t* const Ours = LinkPart(P + 9, Size - 9, "__ht", 8);
		if (!Its || !Theirs || !Ours || LinkNumber(Its, 8) != Session) return;
		const int64_t Then = int64_t(LinkNumber(Ours, 8));
		const auto Found = Asked.find(Then);
		if (Found == Asked.end() || Found->second != std::make_pair(From, FromPort)) return;
		Asked.erase(Found);
		Answers.push_back({double(int64_t(LinkNumber(Theirs, 8))) - (double(Then) + Back) / 2, Back - double(Then)});
		if (Answers.size() > LinkAnswers) Answers.erase(Answers.begin());
		Say(false);
	}

	/** Tells what is new. bAlways: also if nothing is. */
	void LinkIn::Say(bool bAlways)
	{
		const Timeline* const Line = Agreed();
		const int Count = Line ? Members(Session) : 0;
		const Timeline Its = Line ? *Line : Timeline();
		const bool bBeat = Line && !Answers.empty();
		if (!bAlways && Told.Members == Count && Told.Session == Session && Told.Line == Its && Told.bBeat == bBeat) return;
		Told = {Count, Session, Its, bBeat};
		SaidAt = LinkClock();
		LinkNow Now;
		if (Line)
		{
			Now.Programs = Count;
			Now.Bpm = 60e6 / double(Its.Long);
		}
		if (bBeat)
		{
			const Answer& Best = *std::min_element(Answers.begin(), Answers.end(), [](const Answer& A, const Answer& B) { return A.Took < B.Took; });
			const double Beats = (double(Its.Beat) + (SaidAt + Best.Apart - double(Its.At)) * 1e6 / double(Its.Long)) / 1e6;
			Now.Beat = std::fmod(std::fmod(Beats, 4) + 4, 4);
		}
		Take(Now);
	}

	void LinkIn::Listen()
	{
		std::vector<std::string> Joined;
		std::vector<uint8_t> Buffer(2048);
		double Look = -1e18;
		while (!Stop)
		{
			if (LinkClock() - Look > 5 * LinkSecond) // a cable or a Wi-Fi network can come and go
			{
				Look = LinkClock();
				if (Open())
				{
					const std::vector<std::string> Addresses = Where.Interface.empty() ? Net::Addresses() : std::vector<std::string>{Where.Interface};
					for (const std::string& Address : Addresses)
						if (std::find(Joined.begin(), Joined.end(), Address) == Joined.end()) Net::JoinGroup(Ear, Where.Group.c_str(), Address);
					Joined = Addresses;
				}
			}
			if (Ear == Net::None || Voice == Net::None)
			{
				std::this_thread::sleep_for(std::chrono::milliseconds(100));
				continue;
			}
			for (const size_t I : Net::Wait({{Ear, false}, {Voice, false}}, 50))
			{
				std::string From;
				int FromPort = 0;
				for (int N; (N = Net::Receive(I ? Voice : Ear, Buffer, From, FromPort)) >= 0;)
				{
					if (I) Answered(Buffer.data(), size_t(N), From, FromPort);
					else Heard(Buffer.data(), size_t(N), From);
				}
			}
			const double T = LinkClock();
			for (auto One = Programs.begin(); One != Programs.end();) One = T > One->second.Until ? Programs.erase(One) : std::next(One);
			Choose();
			if (Session && T - AskedAt > (Answers.size() < LinkSoon ? .1 : 1) * LinkSecond)
			{
				AskedAt = T;
				Ask();
			}
			Say(T - SaidAt > LinkSecond);
		}
		Close();
	}
}
