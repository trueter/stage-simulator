#include "LightSockets.h"

#include <algorithm>

#ifdef _WIN32

// Unreal has its own names for some of what Windows defines, and brings two headers that keep them apart
#if __has_include("Windows/AllowWindowsPlatformTypes.h")
#include "Windows/AllowWindowsPlatformTypes.h"
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
#include <iphlpapi.h>
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

#else

#include <arpa/inet.h>
#include <cerrno>
#include <cstring>
#include <fcntl.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>

#endif

namespace Stage::Net
{
#ifdef _WIN32
	using Native = SOCKET;
	using Waiting = WSAPOLLFD;

	/** Windows wants to be asked before a program uses the network. It counts, so Unreal may do the same. */
	static void Begin()
	{
		static const int Begun = [] { WSADATA About; return WSAStartup(MAKEWORD(2, 2), &About); }();
		(void)Begun;
	}

	static std::string Why()
	{
		// Not in Windows' own words: they come in the language and the letters of this computer
		const int Code = WSAGetLastError();
		return (Code == WSAEADDRINUSE || Code == WSAEACCES ? "another program keeps it for itself, Windows error " : "Windows error ") + std::to_string(Code);
	}

	static void NeverWait(Native S)
	{
		unsigned long Yes = 1;
		ioctlsocket(S, FIONBIO, &Yes);
	}

	static bool OnlyLater() { return WSAGetLastError() == WSAEWOULDBLOCK; }
	using Length = int;
	using Amount = int;
	static constexpr int Quietly = 0;

	static int Poll(std::vector<Waiting>& All, int Milliseconds) { return WSAPoll(All.data(), static_cast<unsigned long>(All.size()), Milliseconds); }
	void Close(Socket S) { closesocket(Native(S)); }

	static std::vector<std::string> Found()
	{
		std::vector<std::string> Out;
		const unsigned long Skip = GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER | GAA_FLAG_SKIP_FRIENDLY_NAME;
		unsigned long Size = 16384;
		std::vector<uint64_t> Room; // of 8 bytes each, because the list holds pointers
		unsigned long Result = ERROR_BUFFER_OVERFLOW;
		for (int Tries = 0; Tries < 4 && Result == ERROR_BUFFER_OVERFLOW; Tries++) // the list can grow between two calls
		{
			Room.assign(Size / 8 + 1, 0);
			Result = GetAdaptersAddresses(AF_INET, Skip, nullptr, reinterpret_cast<IP_ADAPTER_ADDRESSES*>(Room.data()), &Size);
		}
		if (Result != ERROR_SUCCESS) return Out;
		for (const IP_ADAPTER_ADDRESSES* A = reinterpret_cast<const IP_ADAPTER_ADDRESSES*>(Room.data()); A; A = A->Next)
		{
			if (A->OperStatus != IfOperStatusUp) continue;
			for (const IP_ADAPTER_UNICAST_ADDRESS* U = A->FirstUnicastAddress; U; U = U->Next)
			{
				char Text[INET_ADDRSTRLEN];
				if (inet_ntop(AF_INET, &reinterpret_cast<sockaddr_in*>(U->Address.lpSockaddr)->sin_addr, Text, sizeof(Text))) Out.push_back(Text);
			}
		}
		return Out;
	}
#else
	using Native = int;
	using Waiting = pollfd;

	static void Begin() {}
	static std::string Why() { return std::strerror(errno); }
	static void NeverWait(Native S) { fcntl(S, F_SETFL, O_NONBLOCK); }
	static bool OnlyLater() { return errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR; }
	using Length = socklen_t;
	using Amount = size_t;
#ifdef MSG_NOSIGNAL
	static constexpr int Quietly = MSG_NOSIGNAL; // or writing to someone who has gone would end the app
#else
	static constexpr int Quietly = 0;
#endif
	static int Poll(std::vector<Waiting>& All, int Milliseconds) { return poll(All.data(), nfds_t(All.size()), Milliseconds); }
	void Close(Socket S) { close(Native(S)); }

	static std::vector<std::string> Found()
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
		return Out;
	}
#endif

	/** Windows wants its options as text. */
	template <typename T>
	static void Set(Native S, int Level, int Name, const T& Value) { setsockopt(S, Level, Name, reinterpret_cast<const char*>(&Value), sizeof(Value)); }

	std::vector<std::string> Addresses()
	{
		Begin();
		std::vector<std::string> Out = Found();
		std::sort(Out.begin(), Out.end());
		Out.erase(std::unique(Out.begin(), Out.end()), Out.end());
		return Out;
	}

	Socket Open(int Port, std::string& Problem, const char* Group)
	{
		Begin();
		const Native S = socket(AF_INET, SOCK_DGRAM, 0);
		if (Socket(S) == None)
		{
			Problem = "No network: " + Why();
			return None;
		}
		// Other programs on this computer may listen to the same light data
		const int Yes = 1, Room = 1 << 20;
		Set(S, SOL_SOCKET, SO_REUSEADDR, Yes);
#ifdef SO_REUSEPORT
		Set(S, SOL_SOCKET, SO_REUSEPORT, Yes);
#endif
		Set(S, SOL_SOCKET, SO_RCVBUF, Room);
		NeverWait(S);
		sockaddr_in To = {};
		To.sin_family = AF_INET;
		To.sin_port = htons(uint16_t(Port));
		To.sin_addr.s_addr = htonl(INADDR_ANY);
#ifndef _WIN32
		if (Group) inet_pton(AF_INET, Group, &To.sin_addr);
#else
		(void)Group; // Windows does not know this, and shares the port anyway
#endif
		if (bind(S, reinterpret_cast<sockaddr*>(&To), sizeof(To)) == 0) return Socket(S);
		Problem = "Port " + std::to_string(Port) + ": " + Why();
		Close(Socket(S));
		return None;
	}

	void Join(Socket S, int Universe, const std::string& Interface)
	{
		ip_mreq M = {};
		M.imr_multiaddr.s_addr = htonl(0xefff0000u | uint32_t(Universe)); // 239.255.<high>.<low>
		inet_pton(AF_INET, Interface.c_str(), &M.imr_interface);
		Set(Native(S), IPPROTO_IP, IP_ADD_MEMBERSHIP, M);
	}

	void JoinGroup(Socket S, const char* Group, const std::string& Interface)
	{
		ip_mreq M = {};
		inet_pton(AF_INET, Group, &M.imr_multiaddr);
		inet_pton(AF_INET, Interface.c_str(), &M.imr_interface);
		Set(Native(S), IPPROTO_IP, IP_ADD_MEMBERSHIP, M);
	}

	std::vector<size_t> Wait(const std::vector<std::pair<Socket, bool>>& Sockets, int Milliseconds)
	{
		std::vector<Waiting> All;
		for (const auto& S : Sockets) All.push_back({Native(S.first), POLLIN, 0});
		std::vector<size_t> Out;
		if (Poll(All, Milliseconds) <= 0) return Out;
		for (size_t I = 0; I < All.size(); I++)
			if (All[I].revents) Out.push_back(I);
		return Out;
	}

	int Receive(Socket S, std::vector<uint8_t>& Buffer)
	{
		return int(recv(Native(S), reinterpret_cast<char*>(Buffer.data()), int(Buffer.size()), 0));
	}

	int Receive(Socket S, std::vector<uint8_t>& Buffer, std::string& From, int& FromPort)
	{
		sockaddr_in Sender = {};
		Length Size = sizeof(Sender);
		const int Got = int(recvfrom(Native(S), reinterpret_cast<char*>(Buffer.data()), Amount(Buffer.size()), 0, reinterpret_cast<sockaddr*>(&Sender), &Size));
		char Text[INET_ADDRSTRLEN] = {};
		if (Got < 0 || !inet_ntop(AF_INET, &Sender.sin_addr, Text, sizeof(Text))) return -1;
		From = Text;
		FromPort = ntohs(Sender.sin_port);
		return Got;
	}

	void Send(Socket S, const uint8_t* Data, size_t Size, const std::string& To, int ToPort)
	{
		sockaddr_in There = {};
		There.sin_family = AF_INET;
		There.sin_port = htons(uint16_t(ToPort));
		if (inet_pton(AF_INET, To.c_str(), &There.sin_addr) == 1) sendto(Native(S), reinterpret_cast<const char*>(Data), Amount(Size), 0, reinterpret_cast<const sockaddr*>(&There), sizeof(There));
	}

	Socket OpenDoor(int& Port, std::string& Problem)
	{
		Begin();
		const Native S = socket(AF_INET, SOCK_STREAM, 0);
		if (Socket(S) == None)
		{
			Problem = "No network: " + Why();
			return None;
		}
#ifdef SO_EXCLUSIVEADDRUSE
		const int Yes = 1;
		Set(S, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, Yes); // on Windows another program could take the port over otherwise
#endif
		NeverWait(S);
		sockaddr_in Here = {};
		Here.sin_family = AF_INET;
		Here.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
		Length Size = sizeof(Here);
		if (bind(S, reinterpret_cast<sockaddr*>(&Here), Size) == 0 && listen(S, 8) == 0 && getsockname(S, reinterpret_cast<sockaddr*>(&Here), &Size) == 0)
		{
			Port = ntohs(Here.sin_port);
			return Socket(S);
		}
		Problem = Why();
		Close(Socket(S));
		return None;
	}

	Socket Accept(Socket Door)
	{
		const Native S = accept(Native(Door), nullptr, nullptr);
		if (Socket(S) == None) return None;
		NeverWait(S);
#ifdef SO_NOSIGPIPE
		const int Yes = 1;
		Set(S, SOL_SOCKET, SO_NOSIGPIPE, Yes);
#endif
		return Socket(S);
	}

	int Read(Socket S, char* To, int Size)
	{
		const int Got = int(recv(Native(S), To, Amount(Size), 0));
		return Got > 0 ? Got : Got < 0 && OnlyLater() ? 0 : -1;
	}

	int Write(Socket S, const char* From, int Size)
	{
		const int Gone = int(send(Native(S), From, Amount(Size), Quietly));
		return Gone >= 0 ? Gone : OnlyLater() ? 0 : -1;
	}
}
