#include "LightReceiver.h"

#include <algorithm>
#include <chrono>
#include <cstring>
#include <iterator>

namespace Stage
{
	static constexpr double Recent = 2;             // seconds after which a universe no longer counts as arriving
	static constexpr size_t GroupsPerSocket = 20;   // some systems allow no more multicast groups on one socket

	static double Clock()
	{
		return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count();
	}
	static int Two(const uint8_t* P) { return P[0] << 8 | P[1]; }
	static uint32_t Four(const uint8_t* P) { return uint32_t(P[0]) << 24 | uint32_t(P[1]) << 16 | uint32_t(P[2]) << 8 | P[3]; }

	bool ParseArtNet(const uint8_t* P, size_t Size, Packet& Out)
	{
		if (Size < 18 || std::memcmp(P, "Art-Net\0", 8) != 0 || (P[8] | P[9] << 8) != 0x5000) return false;
		Out = {Packet::Kind::ArtNet, (P[14] | P[15] << 8) & 0x7fff, P[12], P + 18, std::min<size_t>(Size - 18, Two(P + 16)), nullptr, true};
		return true;
	}

	bool ParseSacn(const uint8_t* P, size_t Size, Packet& Out)
	{
		if (Size < 126 || std::memcmp(P + 4, "ASC-E1.17", 9) != 0) return false;
		if (Four(P + 18) != 4 || Four(P + 40) != 2 || P[125] != 0) return false;
		if (P[112] & 0xc0) return false; // a preview, or the end of the stream
		const int Channels = Two(P + 123) - 1;
		if (Channels < 0) return false;
		Out = {Packet::Kind::Sacn, Two(P + 113), P[111], P + 126, std::min<size_t>(Size - 126, Channels), P + 44, std::memcmp(P + 44, "MAD", 3) == 0, P + 22};
		return true;
	}

	/** Who sends, in words for people. The name comes from the network, so whatever is no letter in it is left out. */
	static std::string Who(const Packet& P, const std::string& From, bool bHere)
	{
		std::string Name;
		for (int I = 0; P.Name && I < 64 && P.Name[I]; I++)
			if (P.Name[I] >= 32 && P.Name[I] < 127) Name += char(P.Name[I]);
		return std::string(P.Protocol == Packet::Kind::Sacn ? "sACN" : "Art-Net") + " from " + (Name.empty() ? "" : "\"" + Name + "\" on ") + (bHere ? "this computer" : "another computer, " + From);
	}

	Receiver::Receiver(std::vector<Run> InRuns, int InSize, Options InOptions)
		: Runs(std::move(InRuns)), Size(InSize), Settings(std::move(InOptions))
	{
		for (const Run& R : Runs) Groups.push_back(R.Universe);
		std::sort(Groups.begin(), Groups.end());
		Groups.erase(std::unique(Groups.begin(), Groups.end()), Groups.end());
		Second = Clock();
		Thread = std::thread([this] { Listen(); });
	}

	Receiver::~Receiver()
	{
		Stop = true;
		Thread.join();
	}

	bool Receiver::Bind(int Port, bool bSacn)
	{
		std::string Why;
		const Net::Socket S = Net::Open(Port, Why);
		if (S != Net::None)
		{
			Sockets.push_back({S, bSacn});
			return true;
		}
		std::lock_guard<std::mutex> Hold(Lock);
		Problem = Why;
		return false;
	}

	void Receiver::Open(const std::vector<std::string>& Addresses)
	{
		Close();
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Problem.clear();
		}
		Bind(Settings.ArtNetPort, false);

		std::vector<std::pair<int, std::string>> Joins; // universe and interface
		for (const std::string& Address : Addresses)
			for (int U : Groups) Joins.push_back({U, Address});
		// One socket even without a network, for data that is sent straight to this computer
		for (size_t I = 0; I == 0 || I < Joins.size(); I += GroupsPerSocket)
		{
			if (!Bind(Settings.SacnPort, true)) return;
			for (size_t K = I; K < std::min(I + GroupsPerSocket, Joins.size()); K++) Net::Join(Sockets.back().first, Joins[K].first, Joins[K].second);
		}
	}

	void Receiver::Close()
	{
		for (const auto& S : Sockets) Net::Close(S.first);
		Sockets.clear();
	}

	void Receiver::Store(const Packet& P, const std::string& From, bool bHere)
	{
		if (!std::binary_search(Groups.begin(), Groups.end(), P.Universe)) return;
		const double T = Clock();
		std::lock_guard<std::mutex> Hold(Lock);
		Universe& U = Universes[P.Universe];
		// The same packet can arrive on several sockets, and over Wi-Fi once more after newer ones. Shown again, old light flickers
		if (U.Protocol == P.Protocol && U.Sequence >= 0)
		{
			if (P.Protocol == Packet::Kind::Sacn ? std::memcmp(U.Sender, P.Sender, 16) == 0 && IsLate(P.Sequence, U.Sequence)
				: P.Sequence && U.Sequence == P.Sequence && T - U.At < .005) return;
		}
		std::memcpy(U.Data, P.Data, std::min<size_t>(512, P.Size));
		const bool bLit = std::any_of(std::begin(U.Data), std::end(U.Data), [](uint8_t V) { return V != 0; }), bBefore = Lit > 0;
		Lit += int(bLit) - int(U.bLit);
		U.bLit = bLit;
		if (Lit > 0) DarkSince = -1;
		else if (bBefore) DarkSince = T;
		bMadMapper = P.bMadMapper;
		Sender = Who(P, From, bHere);
		U.At = T;
		U.Sequence = P.Sequence;
		U.Protocol = P.Protocol;
		if (P.Sender) std::memcpy(U.Sender, P.Sender, 16);
		Count[P.Protocol == Packet::Kind::Sacn]++;
		Last = T;
		News = true;
	}

	void Receiver::Listen()
	{
		std::vector<std::string> Known;
		std::string From;
		int FromPort = 0;
		double Look = -1e9;
		std::vector<uint8_t> Buffer(65536);
		while (!Stop)
		{
			if (Clock() - Look > 5) // a cable or a Wi-Fi network can come and go
			{
				Look = Clock();
				const std::vector<std::string> Addresses = Settings.Interface.empty() ? Net::Addresses() : std::vector<std::string>{Settings.Interface};
				if (Addresses != Known || Sockets.size() < 2)
				{
					Open(Addresses);
					Known = Addresses;
				}
			}
			if (Sockets.empty())
			{
				std::this_thread::sleep_for(std::chrono::milliseconds(100));
				continue;
			}
			for (const size_t I : Net::Wait(Sockets, 100))
				for (int N; (N = Net::Receive(Sockets[I].first, Buffer, From, FromPort)) >= 0;)
				{
					Packet P;
					if (Sockets[I].second ? ParseSacn(Buffer.data(), size_t(N), P) : ParseArtNet(Buffer.data(), size_t(N), P)) Store(P, From, From.rfind("127.", 0) == 0 || std::find(Known.begin(), Known.end(), From) != Known.end());
				}
		}
		Close();
	}

	bool Receiver::Newest(std::vector<uint8_t>& Frame)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		if (!News) return false;
		News = false;
		Frame.assign(size_t(Size), 0);
		for (const Run& R : Runs)
		{
			const auto Found = Universes.find(R.Universe);
			if (Found != Universes.end()) std::memcpy(Frame.data() + R.Out, Found->second.Data + R.At, size_t(R.Size));
		}
		return true;
	}

	bool Receiver::Arrives(int Number)
	{
		const double T = Clock();
		std::lock_guard<std::mutex> Hold(Lock);
		const auto Found = Universes.find(Number);
		return Found != Universes.end() && T - Found->second.At < Recent;
	}

	Status Receiver::Now()
	{
		const double T = Clock();
		std::lock_guard<std::mutex> Hold(Lock);
		if (T - Second >= 1)
		{
			for (int I = 0; I < 2; I++)
			{
				Before[I] = int(Count[I] / (T - Second) + .5);
				Count[I] = 0;
			}
			Second = T;
		}
		Status Out;
		Out.ArtNet = Before[0];
		Out.Sacn = Before[1];
		Out.Used = int(Groups.size());
		for (const auto& U : Universes) Out.Arriving += T - U.second.At < Recent;
		Out.Quiet = Last < 0 ? -1 : T - Last;
		Out.Dark = DarkSince < 0 ? -1 : T - DarkSince;
		Out.bMadMapper = bMadMapper;
		Out.Sender = Sender;
		Out.Problem = Problem;
		return Out;
	}
}
