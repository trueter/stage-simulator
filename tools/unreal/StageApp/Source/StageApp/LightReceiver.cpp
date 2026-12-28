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
		Out = {Packet::Kind::Sacn, Two(P + 113), P[111], P + 126, std::min<size_t>(Size - 126, Channels), P + 44, std::memcmp(P + 44, "MAD", 3) == 0, P + 22, P[108]};
		return true;
	}

	/** The universes of this stage, in order. */
	static std::vector<int> GroupsOf(const std::vector<Run>& Runs)
	{
		std::vector<int> Out;
		for (const Run& R : Runs) Out.push_back(R.Universe);
		std::sort(Out.begin(), Out.end());
		Out.erase(std::unique(Out.begin(), Out.end()), Out.end());
		return Out;
	}

	Receiver::Receiver(std::vector<Run> InRuns, int InSize, Options InOptions)
		: Runs(std::move(InRuns)), Size(InSize), Settings(std::move(InOptions)), Groups(GroupsOf(Runs)), Came(Groups)
	{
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

	void Receiver::Store(const Packet& P, const std::string& From, int Port, bool bHere, int Socket)
	{
		std::lock_guard<std::mutex> Hold(Lock); // before the clock, here and below: or a packet can be newer than now, and its sender counts as gone
		const double T = Clock();
		// The same packet can arrive on several sockets, and over Wi-Fi once more after newer ones. Shown again, old light flickers
		if (!Came.Take(P, From, Port, bHere, Socket, T) || !Came.IsOurs(P.Universe)) return;
		const uint8_t* Data = Came.Find(P.Universe)->Data;
		const bool bLit = std::any_of(Data, Data + 512, [](uint8_t V) { return V != 0; }), bBefore = Lit > 0;
		bool& bWas = LitNow[P.Universe];
		Lit += int(bLit) - int(bWas);
		bWas = bLit;
		if (Lit > 0) DarkSince = -1;
		else if (bBefore) DarkSince = T;
		bMadMapper = P.bMadMapper;
		Sender = Came.LastSender();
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
					if (Sockets[I].second ? ParseSacn(Buffer.data(), size_t(N), P) : ParseArtNet(Buffer.data(), size_t(N), P)) Store(P, From, FromPort, From.rfind("127.", 0) == 0 || std::find(Known.begin(), Known.end(), From) != Known.end(), int(I));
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
			const OneUniverse* Found = Came.Find(R.Universe);
			if (Found) std::memcpy(Frame.data() + R.Out, Found->Data + R.At, size_t(R.Size));
		}
		return true;
	}

	bool Receiver::Arrives(int Number)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		const double T = Clock();
		const OneUniverse* Found = Came.Find(Number);
		return Found && T - Found->At < Recent;
	}

	std::vector<UniverseNow> Receiver::Look()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		const double T = Clock();
		return Came.Look(T);
	}

	bool Receiver::Record(double Seconds, std::vector<int> WithData)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		const double T = Clock();
		if (Came.RecordsFor(T) > 0) return false;
		Came.Record(T, Seconds, std::move(WithData));
		return true;
	}

	double Receiver::RecordsFor()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		const double T = Clock();
		return Came.RecordsFor(T);
	}

	std::vector<Noted> Receiver::Recorded()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return Came.Recorded();
	}

	Status Receiver::Now()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		const double T = Clock();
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
		for (const int Number : Groups)
		{
			const OneUniverse* Found = Came.Find(Number);
			Out.Arriving += Found && T - Found->At < Recent;
		}
		Out.Quiet = Last < 0 ? -1 : T - Last;
		Out.Dark = DarkSince < 0 ? -1 : T - DarkSince;
		Out.bMadMapper = bMadMapper;
		Out.Sender = Sender;
		Out.Problem = Problem;
		return Out;
	}
}
