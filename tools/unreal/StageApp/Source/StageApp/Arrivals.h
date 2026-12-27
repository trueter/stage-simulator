// What becomes of every packet of light data on its way here: who sends which universe, how often, and what is missing, comes twice or comes too late.
// Does the same as packages/core/src/arrivals.ts, and Tests/arrivals.cpp compares the two. Knows nothing about Unreal and nothing about the clock: whoever calls it says what time it is.
#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <map>
#include <string>
#include <vector>

#include "Fixtures.h"

namespace Stage
{
	struct Packet
	{
		enum class Kind { ArtNet, Sacn } Protocol;
		int Universe;
		int Sequence;
		const uint8_t* Data;
		size_t Size;
		const uint8_t* Name; // what the sender calls itself, up to 64 letters, or null for Art-Net, which does not say
		bool bMadMapper; // it may come from MadMapper. sACN names its sender, Art-Net does not, so there it always may
		const uint8_t* Sender = nullptr; // 16 bytes that name the program that sent it. Art-Net has no such name
		int Priority = -1; // of sACN, 100 if nobody chose one. Art-Net has none
	};

	/** Is an sACN packet a copy, or older than the newest one of the same sender? The sACN standard says to leave out those up to 19 steps behind. A sender that starts again is further off. */
	inline bool IsLate(int Sequence, int Newest) { return ((Newest - Sequence) & 255) < 20; }

	/** What became of a packet. Twice: a copy of one that was here. Late: it was missing, and came after newer ones. */
	enum class Fate { New, Twice, Late };

	/** One program that sends a universe, with what it did in the last ten seconds. */
	struct SenderNow
	{
		Packet::Kind Protocol = Packet::Kind::ArtNet;
		std::string Name, From; // From: an IP address
		int Port = 0;
		bool bHere = false;     // on this computer
		int Priority = -1;
		double Quiet = 0;       // seconds since its last packet
		double Rate = -1;       // packets a second, copies not counted, or -1 in the first two seconds
		int Packets = 0, Missing = 0, Twice = 0, Late = 0;
		double Behind = 0;      // how many seconds the latest copy came after its original, or a late packet after a newer one
		int Steps = 0;          // and how many packets it was behind the newest
		double Gap = 0;         // the longest time without a new packet, in seconds

		/** For people: sACN from "a desk" on this computer */
		std::string Who() const { return std::string(Protocol == Packet::Kind::Sacn ? "sACN" : "Art-Net") + " from " + (Name.empty() ? "" : "\"" + Name + "\" on ") + (bHere ? "this computer" : "another computer, " + From); }
		/** Among: the others that send the same. If two of them would be called the same, the port tells them apart. */
		std::string Who(const std::vector<SenderNow>& Among) const
		{
			const auto Same = std::count_if(Among.begin(), Among.end(), [this](const SenderNow& S) { return S.Who() == Who(); });
			return Who() + (Same > 1 ? ", port " + std::to_string(Port) : "");
		}
	};

	struct UniverseNow
	{
		int Number = 0;
		int Size = 0;                   // channels in the last packet
		double Quiet = 0;               // seconds since the last new packet
		std::vector<SenderNow> Senders; // those of the last ten seconds, the oldest first
		std::vector<uint8_t> Data;      // 512 channels
		std::vector<float> Still;       // seconds since each of them changed, or -1 if it never did

		bool Arrives() const { return Quiet < 2; }
		std::vector<const SenderNow*> Sending() const
		{
			std::vector<const SenderNow*> Out;
			for (const SenderNow& S : Senders)
				if (S.Quiet < 2) Out.push_back(&S);
			return Out;
		}
	};

	/** A packet as a recording has it. */
	struct Noted
	{
		double At;        // seconds since the recording began
		int Universe, Sequence, Size;
		Fate Became;
		bool bShown;      // its light was taken
		double Behind;    // seconds, see SenderNow
		int Lost;         // how many packets before it had not come by then
		std::string Who;
		std::vector<uint8_t> Data; // only of universes that somebody asked for by number
	};

	constexpr int CountedSeconds = 10;

	/** What happened in one second. */
	struct Second
	{
		int64_t Number = -1;
		int Packets = 0, Missing = 0, Twice = 0, Late = 0, Steps = 0;
		double Behind = 0, Gap = 0;
	};

	/** One program, as Arrivals remembers it. */
	struct OneSender
	{
		SenderNow Its;           // only who it is
		std::string Id;
		double Began = 0, At = -1e9;
		int Newest = -1, Known = 0; // Known: how many steps back it is known what came
		int Trust = 0;           // whether an Art-Net sender counts on by one in every universe. Some count all their packets together
		int Lately[4] = {-1, -1, -1, -1}; // the numbers of its last packets, copies too, the newest first
		uint32_t Came = 0;       // bit N: the packet N steps before the newest was here
		double When[256];        // by its sequence number
		int Socket[256] = {};
		Second Seconds[CountedSeconds] = {};
		OneSender() { std::fill(std::begin(When), std::end(When), -1e9); }

		Second& Of(double T)
		{
			const int64_t Number = int64_t(std::floor(T));
			Second& Out = Seconds[Number % CountedSeconds];
			if (Out.Number != Number) Out = {Number};
			return Out;
		}
		SenderNow Now(double T) const
		{
			SenderNow Out = Its;
			Out.Quiet = T - At;
			const int64_t Number = int64_t(std::floor(T)), Whole = std::min<int64_t>(3, Number - int64_t(std::floor(Began)) - 1);
			int Few = 0;
			for (const Second& S : Seconds)
			{
				if (S.Number <= Number - CountedSeconds) continue;
				Out.Packets += S.Packets;
				Out.Missing += S.Missing;
				Out.Twice += S.Twice;
				Out.Late += S.Late;
				Out.Behind = std::max(Out.Behind, S.Behind);
				Out.Steps = std::max(Out.Steps, S.Steps);
				Out.Gap = std::max(Out.Gap, S.Gap);
				if (S.Number < Number && S.Number >= Number - Whole) Few += S.Packets;
			}
			Out.Missing = std::max(0, Out.Missing); // one that was missing in a second that is no longer counted can still come
			Out.Gap = std::max(Out.Gap, Out.Quiet);
			if (Whole > 0) Out.Rate = double(Few) / double(Whole);
			return Out;
		}
	};

	struct OneUniverse
	{
		uint8_t Data[512] = {};
		double Changed[512];
		double At = -1e9;
		int Size = 0;
		std::vector<OneSender> Senders;
		OneUniverse() { std::fill(std::begin(Changed), std::end(Changed), -1.); }
	};

	class Arrivals
	{
	public:
		static constexpr size_t Others = 200; // universes that are not of this stage, at most. Whoever sends more fills no memory
		static constexpr size_t SendersEach = 8, MostNoted = 200000;

		/** The universes of the stage, in order. */
		explicit Arrivals(std::vector<int> InOurs) : Ours(std::move(InOurs)) {}

		bool IsOurs(int Number) const { return std::binary_search(Ours.begin(), Ours.end(), Number); }
		const OneUniverse* Find(int Number) const
		{
			const auto Found = All.find(Number);
			return Found == All.end() ? nullptr : &Found->second;
		}

		/** Counts a packet, and takes its light unless it is old. Returns whether it did.
		    Socket: which one it came through. If the system hands one packet to several sockets, it did not arrive twice. */
		bool Take(const Packet& P, const std::string& From, int Port, bool bHere, int Socket, double T)
		{
			auto Found = All.find(P.Universe);
			if (Found == All.end())
			{
				if (!IsOurs(P.Universe) && Strangers >= Others) return false;
				Strangers += !IsOurs(P.Universe);
				Found = All.try_emplace(P.Universe).first;
			}
			OneUniverse& U = Found->second;
			OneSender& S = SenderOf(U, P, From, Port, T);
			S.Its.bHere = bHere;
			S.Its.Priority = P.Priority;
			double Behind = 0;
			int Lost = 0;
			bool bShow = true, bCounts = true;
			const Fate Became = Judge(S, P, Socket, T, Behind, Lost, bShow, bCounts);
			if (bShow)
			{
				Keep(U, P, T);
				Last = S.Its.Who();
			}
			if (bCounts) Note(P, S, Became, bShow, Behind, Lost, T);
			return bShow;
		}

		/** Who sent the light that was taken last. */
		const std::string& LastSender() const { return Last; }

		/** Everything that has arrived, in order. */
		std::vector<UniverseNow> Look(double T) const
		{
			std::vector<UniverseNow> Out;
			for (const auto& [Number, U] : All)
			{
				UniverseNow& N = Out.emplace_back();
				N.Number = Number;
				N.Size = U.Size;
				N.Quiet = T - U.At;
				N.Data.assign(std::begin(U.Data), std::end(U.Data));
				for (const double C : U.Changed) N.Still.push_back(C < 0 ? -1.f : float(T - C));
				for (const OneSender& S : U.Senders)
					if (T - S.At < CountedSeconds) N.Senders.push_back(S.Now(T));
			}
			return Out;
		}

		/** Writes down every packet from now on, and the light of these universes. */
		void Record(double T, double Seconds, std::vector<int> WithData)
		{
			Tape.clear();
			TapeFrom = T;
			TapeTo = T + Seconds;
			Wanted = std::move(WithData);
		}
		/** Seconds until the recording ends, or 0. */
		double RecordsFor(double T) const { return std::max(0., TapeTo - T); }
		/** Gives the recording away. */
		std::vector<Noted> Recorded() { return std::move(Tape); }

	private:
		static OneSender& SenderOf(OneUniverse& U, const Packet& P, const std::string& From, int Port, double T)
		{
			// Two programs on one computer can both send Art-Net. Only the port tells them apart
			const std::string Id = P.Sender ? std::string(reinterpret_cast<const char*>(P.Sender), 16) : From + ":" + std::to_string(Port);
			for (OneSender& S : U.Senders)
				if (S.Its.Protocol == P.Protocol && S.Id == Id)
				{
					S.Its.From = From;
					S.Its.Port = Port;
					return S;
				}
			if (U.Senders.size() >= SendersEach) U.Senders.erase(std::min_element(U.Senders.begin(), U.Senders.end(), [](const OneSender& A, const OneSender& B) { return A.At < B.At; }));
			OneSender& S = U.Senders.emplace_back();
			S.Its.Protocol = P.Protocol;
			S.Its.From = From;
			S.Its.Port = Port;
			for (int I = 0; P.Name && I < 64 && P.Name[I]; I++) // it comes from the network, so whatever is no letter in it is left out
				if (P.Name[I] >= 32 && P.Name[I] < 127) S.Its.Name += char(P.Name[I]);
			S.Id = Id;
			S.Began = T;
			return S;
		}

		static Fate Judge(OneSender& S, const Packet& P, int Socket, double T, double& Behind, int& Lost, bool& bShow, bool& bCounts)
		{
			const bool bSacn = P.Protocol == Packet::Kind::Sacn;
			Second& Here = S.Of(T);
			const auto Fresh = [&]
			{
				if (S.At > -1e8) Here.Gap = std::max(Here.Gap, T - S.At);
				S.At = T;
				Here.Packets++;
				return Fate::New;
			};
			if (!bSacn && P.Sequence == 0) return Fresh(); // an Art-Net sender that does not count
			const int Round = bSacn ? 256 : 255; // Art-Net counts from 1 to 255
			const auto Back = [&](int By) { return (P.Sequence - By - 1 + 2 * Round) % Round + 1; }; // only for Art-Net
			const auto IsRecent = [&](int Number) { return T - S.When[Number] < 1; };
			const auto Remember = [&]
			{
				S.When[P.Sequence] = T;
				S.Socket[P.Sequence] = Socket;
			};
			if (!bSacn)
			{
				const int Before = S.Trust;
				if (T - S.When[P.Sequence] >= .005) // or it came through another socket
				{
					const int By = S.Lately[0] < 0 ? Round / 2 : (P.Sequence - S.Lately[0] + Round) % Round;
					const bool bFollows = std::min(By, Round - By) < 20 && std::find(std::begin(S.Lately), std::end(S.Lately), Back(1)) != std::end(S.Lately); // copies may stand between a packet and the one before it
					S.Trust = std::clamp(S.Trust + (bFollows ? 1 : -1), 0, 20);
					std::copy_backward(S.Lately, S.Lately + 3, S.Lately + 4);
					S.Lately[0] = P.Sequence;
				}
				else if (Before < 5)
				{
					bShow = bCounts = false;
					return Fate::Twice;
				}
				if (S.Trust < 5) // its numbers say nothing yet, or never
				{
					S.Newest = -1;
					Remember();
					return Fresh();
				}
				if (Before < 5) // from now on they do. What came in the last second says where it is
				{
					int Ahead = 19;
					while (Ahead > 0 && !IsRecent(Back(-Ahead))) Ahead--;
					S.Newest = Back(-Ahead);
					S.Known = 1;
					S.Came = 0;
					for (int I = 0; I < 20; I++)
						if (IsRecent(Back(I - Ahead))) S.Came |= 1u << I;
				}
			}
			const int Steps = S.Newest < 0 ? Round : ((S.Newest - P.Sequence) % Round + Round) % Round;
			const bool bCame = Steps < 20 && (S.Came >> Steps & 1);
			if (Steps >= 20)
			{
				const int On = S.Newest < 0 ? 0 : Round - Steps;
				if (On > 0 && On <= Round / 2) // further off, it has started again. If it lands closer by chance, some count as missing once
				{
					Lost = On - 1;
					Here.Missing += Lost;
					S.Came = On < 32 ? S.Came << On | 1 : 1;
					S.Known = std::min(32, S.Known + On);
				}
				else S.Came = S.Known = 1;
				S.Newest = P.Sequence;
				Remember();
				return Fresh();
			}
			if (bCame)
			{
				Behind = T - S.When[P.Sequence];
				bShow = !bSacn && Behind >= .005;
				bCounts = S.Socket[P.Sequence] == Socket;
				if (!bCounts) return Fate::Twice;
				Here.Twice++;
			}
			else
			{
				for (int Newer = Steps - 1; Newer >= 0; Newer--) // since when it was too late
					if (S.Came >> Newer & 1)
					{
						Behind = T - S.When[bSacn ? (S.Newest - Newer) & 255 : (S.Newest - Newer - 1 + Round) % Round + 1];
						break;
					}
				S.Came |= 1u << Steps;
				Remember();
				bShow = !bSacn;
				Here.Late++;
				if (Steps < S.Known) Here.Missing--;
			}
			Here.Behind = std::max(Here.Behind, Behind);
			Here.Steps = std::max(Here.Steps, Steps);
			return bCame ? Fate::Twice : Fate::Late;
		}

		static void Keep(OneUniverse& U, const Packet& P, double T)
		{
			const size_t Size = std::min<size_t>(512, P.Size);
			for (size_t I = 0; I < Size; I++)
			{
				if (U.Data[I] == P.Data[I]) continue;
				U.Data[I] = P.Data[I];
				U.Changed[I] = T;
			}
			U.Size = int(Size);
			U.At = T;
		}

		void Note(const Packet& P, const OneSender& S, Fate Became, bool bShow, double Behind, int Lost, double T)
		{
			if (T >= TapeTo || T < TapeFrom || Tape.size() >= MostNoted) return;
			Noted& N = Tape.emplace_back(Noted{T - TapeFrom, P.Universe, P.Sequence, int(std::min<size_t>(512, P.Size)), Became, bShow, Behind, Lost, S.Its.Who() + ", port " + std::to_string(S.Its.Port), {}});
			if (std::find(Wanted.begin(), Wanted.end(), P.Universe) != Wanted.end()) N.Data.assign(P.Data, P.Data + N.Size);
		}

		std::vector<int> Ours, Wanted;
		std::map<int, OneUniverse> All;
		size_t Strangers = 0;
		std::string Last;
		std::vector<Noted> Tape;
		double TapeFrom = 0, TapeTo = -1;
	};

	/** A recording as a table for other programs, with commas. The light is in hex, two letters for each channel. */
	inline std::string RecordingText(const std::vector<Noted>& Tape)
	{
		static const char* const Fates[] = {"new", "twice", "late"};
		static const char* const Digits = "0123456789abcdef";
		std::string Out = "ms,universe,sequence,became,shown,ms behind,lost before,channels,sender,light\n";
		for (const Noted& N : Tape)
		{
			char Start[160];
			std::snprintf(Start, sizeof(Start), "%.1f,%d,%d,%s,%d,%.1f,%d,%d,\"", N.At * 1000, N.Universe, N.Sequence, Fates[int(N.Became)], int(N.bShown), N.Behind * 1000, N.Lost, N.Size);
			Out += Start;
			for (const char C : N.Who) Out += C == '"' ? std::string("\"\"") : std::string(1, C);
			Out += "\",";
			for (const uint8_t V : N.Data)
			{
				Out += Digits[V >> 4];
				Out += Digits[V & 15];
			}
			Out += "\n";
		}
		return Out;
	}

	/** Something about the light data that somebody should look at. */
	struct Warning
	{
		std::string About; // senders, no data, no light, short, missing, twice, late
		std::string Says;  // for people
		std::vector<int> Universes;
	};

	/** "1", "1 and 2", "1 to 5, 7 and 9" */
	inline std::string RangeText(const std::vector<int>& Numbers)
	{
		std::vector<std::string> Parts;
		for (size_t I = 0; I < Numbers.size();)
		{
			size_t To = I;
			while (To + 1 < Numbers.size() && Numbers[To + 1] == Numbers[To] + 1) To++;
			if (To - I < 2) To = I; // two in a row are said one by one
			Parts.push_back(std::to_string(Numbers[I]) + (To > I ? " to " + std::to_string(Numbers[To]) : ""));
			I = To + 1;
		}
		std::string Out;
		for (size_t I = 0; I < Parts.size(); I++) Out += (I == 0 ? "" : I + 1 == Parts.size() ? " and " : ", ") + Parts[I];
		return Out;
	}

	/** What is wrong with the light data, or may be, the worst first. Nothing if none arrives at all. */
	inline std::vector<Warning> WarningsOf(const std::vector<UniverseNow>& Universes, const std::vector<Fixture>& Lights)
	{
		std::vector<Warning> Out;
		if (std::none_of(Universes.begin(), Universes.end(), [](const UniverseNow& U) { return U.Arrives(); })) return Out;
		const auto Said = [](const std::vector<int>& Which) { return (Which.size() == 1 ? "Universe " : "Universes ") + RangeText(Which); };
		std::map<int, const UniverseNow*> Here;
		for (const UniverseNow& U : Universes)
			if (U.Arrives()) Here[U.Number] = &U;

		// Several programs send the same universe. Those with the same programs are said together
		std::vector<std::pair<std::string, std::vector<int>>> Shared;
		for (const auto& [Number, U] : Here)
		{
			const std::vector<const SenderNow*> Sending = U->Sending();
			if (Sending.size() < 2) continue;
			std::string Who;
			bool bRanks = true, bSame = true;
			for (size_t I = 0; I < Sending.size(); I++)
			{
				Who += (I == 0 ? "" : I + 1 == Sending.size() ? " and " : ", ") + Sending[I]->Who(U->Senders);
				if (Sending[I]->Priority < 0) bRanks = false;
				else Who += " with priority " + std::to_string(Sending[I]->Priority);
				bSame = bSame && Sending[I]->Priority == Sending[0]->Priority;
			}
			Who += ". This app shows whatever came last, so the light can jump between them" + std::string(bRanks && !bSame ? ". Most controllers take only the one with the highest priority" : "") + ".";
			const auto Found = std::find_if(Shared.begin(), Shared.end(), [&](const auto& One) { return One.first == Who; });
			if (Found == Shared.end()) Shared.push_back({Who, {Number}});
			else Found->second.push_back(Number);
		}
		for (const auto& [Who, Which] : Shared) Out.push_back({"senders", Said(Which) + (Which.size() == 1 ? " comes" : " come") + " from more than one program: " + Who, Which});

		// Which channels have a light
		std::map<int, std::vector<bool>> Taken;
		std::vector<int> Gone, Short;
		std::vector<std::string> Dark;
		for (const Fixture& F : Lights)
		{
			bool bGets = true;
			for (const ChannelsOf& A : F.At)
			{
				std::vector<bool>& Channels = Taken.try_emplace(A.Universe, 512, false).first->second;
				for (int C = A.From; C <= A.To && C <= 512; C++) Channels[size_t(C - 1)] = true;
				const auto Found = Here.find(A.Universe);
				if (Found == Here.end())
				{
					bGets = false;
					Gone.push_back(A.Universe);
				}
				else if (Found->second->Size < A.To) Short.push_back(A.Universe);
			}
			if (!bGets) Dark.push_back(F.Name);
		}
		for (std::vector<int>* Each : {&Gone, &Short})
		{
			std::sort(Each->begin(), Each->end());
			Each->erase(std::unique(Each->begin(), Each->end()), Each->end());
		}
		if (!Gone.empty())
		{
			std::string Names;
			for (size_t I = 0; I < Dark.size() && I < 3; I++) Names += (I ? ", " : "") + Dark[I];
			Out.push_back({"no data", Said(Gone) + (Gone.size() == 1 ? " does" : " do") + " not arrive, so " + std::to_string(Dark.size()) + (Dark.size() == 1 ? " light gets" : " lights get") + " no data or only a part of it: " + Names + (Dark.size() > 3 ? " and others." : "."), Gone});
		}
		if (!Short.empty()) Out.push_back({"short", Said(Short) + (Short.size() == 1 ? " arrives" : " arrive") + " with fewer channels than the lights there need.", Short});

		// Light where no light is
		std::vector<int> Lost;
		int Channels = 0, First = 0;
		for (const auto& [Number, U] : Here)
		{
			const auto Found = Taken.find(Number);
			int Lit = 0;
			for (int C = 0; C < 512; C++)
			{
				if (!U->Data[size_t(C)] || (Found != Taken.end() && Found->second[size_t(C)])) continue;
				if (Lost.empty() && !Lit) First = C + 1;
				Lit++;
			}
			if (Lit) Lost.push_back(Number);
			Channels += Lit;
		}
		if (!Lost.empty()) Out.push_back({"no light", std::to_string(Channels) + (Channels == 1 ? " channel is" : " channels are") + " above zero where no light has its address, in " + (Lost.size() == 1 ? "universe " : "universes ") + RangeText(Lost) + ". The first is " + std::to_string(Lost[0]) + "." + std::to_string(First) + ".", Lost});

		// The way here
		std::vector<int> Losing, Doubled, Belated;
		int Missing = 0, All = 0, Steps = 0;
		double Copied = 0, Behind = 0;
		bool bShown = false, bCopies = false;
		for (const auto& [Number, U] : Here)
		{
			int Lose = 0, Got = 0, Twice = 0, Late = 0;
			for (const SenderNow& S : U->Senders)
			{
				Lose += S.Missing;
				Got += S.Packets;
				Twice += S.Twice;
				Late += S.Late;
				if (S.Twice)
				{
					Copied = std::max(Copied, S.Behind);
					bCopies = bCopies || (S.Protocol == Packet::Kind::ArtNet && S.Steps > 0);
				}
				if (S.Late)
				{
					Behind = std::max(Behind, S.Behind);
					Steps = std::max(Steps, S.Steps);
					bShown = bShown || S.Protocol == Packet::Kind::ArtNet;
				}
			}
			Missing += Lose;
			All += Lose + Got;
			if (Lose * 100 > Lose + Got) Losing.push_back(Number);
			if (Twice > 2) Doubled.push_back(Number);
			if (Late > 2) Belated.push_back(Number);
		}
		const auto Percent = [](int Part, int Of) { return Part * 100 < Of ? std::string("Less than 1 %") : std::to_string(int(std::floor(Part * 100. / Of + .5))) + " %"; };
		const auto Millis = [](double Seconds) { return std::to_string(int(std::floor(Seconds * 1000 + .5))) + " ms"; };
		if (!Losing.empty()) Out.push_back({"missing", Percent(Missing, All) + " of all packets got lost on the way in the last 10 seconds, most of them in " + (Losing.size() == 1 ? "universe " : "universes ") + RangeText(Losing) + ".", Losing});
		if (!Belated.empty()) Out.push_back({"late", Said(Belated) + (Belated.size() == 1 ? " has" : " have") + " packets that came after newer ones, up to " + Millis(Behind) + " and " + std::to_string(Steps) + (Steps == 1 ? " step" : " steps") + " late. " + (bShown ? "Art-Net is shown as it comes, so the light jumps back." : "The app leaves them out, a controller may not."), Belated});
		if (!Doubled.empty()) Out.push_back({"twice", Said(Doubled) + (Doubled.size() == 1 ? " arrives" : " arrive") + " twice, the copies up to " + Millis(Copied) + " after the first. " + (bCopies ? "Art-Net is shown as it comes, so the light can jump back." : "The app leaves the copies out, a controller may not and would flicker."), Doubled});
		return Out;
	}

	/** Who sends, how much and how often, in one line. Used: how many universes the stage has. */
	inline std::string ArrivingText(const std::vector<UniverseNow>& Universes, int Used)
	{
		std::vector<std::string> Who;
		int Here = 0, Low = 1 << 30, High = -1;
		for (const UniverseNow& U : Universes)
		{
			if (!U.Arrives()) continue;
			Here++;
			for (const SenderNow* S : U.Sending())
			{
				if (std::find(Who.begin(), Who.end(), S->Who()) == Who.end()) Who.push_back(S->Who());
				if (S->Rate < 0) continue;
				Low = std::min(Low, int(std::floor(S->Rate + .5)));
				High = std::max(High, int(std::floor(S->Rate + .5)));
			}
		}
		if (!Here) return Universes.empty() ? "No light data has arrived yet." : "No light data arrives any more.";
		std::string Out;
		for (size_t I = 0; I < Who.size(); I++) Out += (I == 0 ? "" : I + 1 == Who.size() ? " and " : ", ") + Who[I];
		Out += ": " + std::to_string(Here) + (Here == 1 ? " universe" : " universes") + " (the stage has " + std::to_string(Used) + ")";
		if (High >= 0) Out += ", " + (Low == High ? "" : std::to_string(Low) + " to ") + std::to_string(High) + " packets a second each";
		return Out + ".";
	}

	/** The number of the light that has a channel, or -1. */
	inline int LightAt(const std::vector<Fixture>& Lights, int Universe, int Channel)
	{
		for (size_t I = 0; I < Lights.size(); I++)
			for (const ChannelsOf& A : Lights[I].At)
				if (A.Universe == Universe && Channel >= A.From && Channel <= A.To) return int(I);
		return -1;
	}

	/** What a channel is at and what it does: "12.169 is at 255: red of pixel 1, Star 3". */
	inline std::string ChannelSays(const std::vector<Fixture>& Lights, int Universe, int Channel, int Value)
	{
		static const char* const Colours[] = {"red", "green", "blue"};
		const std::string Start = std::to_string(Universe) + "." + std::to_string(Channel) + " is at " + std::to_string(Value) + ": ";
		const int Number = LightAt(Lights, Universe, Channel);
		if (Number < 0) return Start + "no light has this address";
		const Fixture& F = Lights[size_t(Number)];
		if (F.Uses.empty() && !F.bLaser && F.Pixels > 0) // a strip
		{
			int Before = 0;
			for (const ChannelsOf& A : F.At)
			{
				if (A.Universe == Universe && Channel >= A.From && Channel <= A.To)
				{
					Before += Channel - A.From;
					break;
				}
				Before += A.To - A.From + 1;
			}
			return Start + Colours[Before % 3] + " of pixel " + std::to_string(Before / 3 + 1) + ", " + F.Name;
		}
		const std::string Uses = ", " + F.Uses, Wanted = ", " + std::to_string(Channel) + " "; // such as "10 red, 11 green"
		const size_t At = Uses.find(Wanted);
		if (At == std::string::npos) return Start + "not decided, " + F.Name;
		const size_t From = At + Wanted.size(), To = Uses.find(", " + std::to_string(Channel + 1) + " ", From);
		return Start + Uses.substr(From, To == std::string::npos ? To : To - From) + ", " + F.Name;
	}
}
