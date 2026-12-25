#include "LightReceiver.h"

#include <algorithm>
#include <cerrno>
#include <chrono>
#include <cstring>

#include <arpa/inet.h>
#include <fcntl.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>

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
		Out = {Packet::Kind::ArtNet, (P[14] | P[15] << 8) & 0x7fff, P[12], P + 18, std::min<size_t>(Size - 18, Two(P + 16))};
		return true;
	}

	bool ParseSacn(const uint8_t* P, size_t Size, Packet& Out)
	{
		if (Size < 126 || std::memcmp(P + 4, "ASC-E1.17", 9) != 0) return false;
		if (Four(P + 18) != 4 || Four(P + 40) != 2 || P[125] != 0) return false;
		if (P[112] & 0xc0) return false; // a preview, or the end of the stream
		const int Channels = Two(P + 123) - 1;
		if (Channels < 0) return false;
		Out = {Packet::Kind::Sacn, Two(P + 113), P[111], P + 126, std::min<size_t>(Size - 126, Channels)};
		return true;
	}

	static std::vector<std::string> InterfaceAddresses()
	{
		std::vector<std::string> Out;
		ifaddrs* All = nullptr;
		if (getifaddrs(&All) != 0) return Out;
		for (const ifaddrs* I = All; I; I = I->ifa_next)
		{
			if (!I->ifa_addr || I->ifa_addr->sa_family != AF_INET || !(I->ifa_flags & IFF_UP)) continue;
			char Text[INET_ADDRSTRLEN];
			if (inet_ntop(AF_INET, &reinterpret_cast<const sockaddr_in*>(I->ifa_addr)->sin_addr, Text, sizeof(Text))) Out.push_back(Text);
		}
		freeifaddrs(All);
		std::sort(Out.begin(), Out.end());
		Out.erase(std::unique(Out.begin(), Out.end()), Out.end());
		return Out;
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

	int Receiver::Bind(int Port)
	{
		const int S = socket(AF_INET, SOCK_DGRAM, 0);
		if (S < 0) return -1;
		// Other programs on this Mac may listen to the same light data
		const int Yes = 1, Room = 1 << 20;
		setsockopt(S, SOL_SOCKET, SO_REUSEADDR, &Yes, sizeof(Yes));
		setsockopt(S, SOL_SOCKET, SO_REUSEPORT, &Yes, sizeof(Yes));
		setsockopt(S, SOL_SOCKET, SO_RCVBUF, &Room, sizeof(Room));
		fcntl(S, F_SETFL, O_NONBLOCK);
		sockaddr_in To = {};
		To.sin_family = AF_INET;
		To.sin_port = htons(uint16_t(Port));
		To.sin_addr.s_addr = htonl(INADDR_ANY);
		if (bind(S, reinterpret_cast<sockaddr*>(&To), sizeof(To)) == 0) return S;
		const std::string Why = "Port " + std::to_string(Port) + ": " + std::strerror(errno);
		close(S);
		std::lock_guard<std::mutex> Hold(Lock);
		Problem = Why;
		return -1;
	}

	void Receiver::Open(const std::vector<std::string>& Addresses)
	{
		Close();
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Problem.clear();
		}
		const int Art = Bind(Settings.ArtNetPort);
		if (Art >= 0) Sockets.push_back({Art, false});

		std::vector<ip_mreq> Joins;
		for (const std::string& Address : Addresses)
			for (int U : Groups)
			{
				ip_mreq M = {};
				M.imr_multiaddr.s_addr = htonl(0xefff0000u | uint32_t(U)); // 239.255.<high>.<low>
				inet_pton(AF_INET, Address.c_str(), &M.imr_interface);
				Joins.push_back(M);
			}
		// One socket even without a network, for data that is sent straight to this Mac
		for (size_t I = 0; I == 0 || I < Joins.size(); I += GroupsPerSocket)
		{
			const int S = Bind(Settings.SacnPort);
			if (S < 0) return;
			Sockets.push_back({S, true});
			for (size_t K = I; K < std::min(I + GroupsPerSocket, Joins.size()); K++)
				setsockopt(S, IPPROTO_IP, IP_ADD_MEMBERSHIP, &Joins[K], sizeof(ip_mreq)); // an interface that cannot do multicast is no problem
		}
	}

	void Receiver::Close()
	{
		for (const auto& S : Sockets) close(S.first);
		Sockets.clear();
	}

	void Receiver::Store(const Packet& P)
	{
		if (!std::binary_search(Groups.begin(), Groups.end(), P.Universe)) return;
		const double T = Clock();
		std::lock_guard<std::mutex> Hold(Lock);
		Universe& U = Universes[P.Universe];
		// The same packet can arrive on several sockets
		if ((P.Sequence || P.Protocol == Packet::Kind::Sacn) && U.Sequence == P.Sequence && U.Protocol == P.Protocol && T - U.At < .005) return;
		std::memcpy(U.Data, P.Data, std::min<size_t>(512, P.Size));
		U.At = T;
		U.Sequence = P.Sequence;
		U.Protocol = P.Protocol;
		Count[P.Protocol == Packet::Kind::Sacn]++;
		Last = T;
		News = true;
	}

	void Receiver::Listen()
	{
		std::vector<std::string> Known;
		double Look = -1e9;
		std::vector<uint8_t> Buffer(65536);
		while (!Stop)
		{
			if (Clock() - Look > 5) // a cable or a Wi-Fi network can come and go
			{
				Look = Clock();
				const std::vector<std::string> Addresses = Settings.Interface.empty() ? InterfaceAddresses() : std::vector<std::string>{Settings.Interface};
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
			std::vector<pollfd> Wait;
			for (const auto& S : Sockets) Wait.push_back({S.first, POLLIN, 0});
			if (poll(Wait.data(), nfds_t(Wait.size()), 100) <= 0) continue;
			for (size_t I = 0; I < Wait.size(); I++)
			{
				if (!Wait[I].revents) continue;
				for (ssize_t N; (N = recv(Wait[I].fd, Buffer.data(), Buffer.size(), 0)) >= 0;)
				{
					Packet P;
					if (Sockets[I].second ? ParseSacn(Buffer.data(), size_t(N), P) : ParseArtNet(Buffer.data(), size_t(N), P)) Store(P);
				}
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
		Out.Problem = Problem;
		return Out;
	}
}
