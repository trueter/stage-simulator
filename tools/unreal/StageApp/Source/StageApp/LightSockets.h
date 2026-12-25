// The network as the light receiver needs it, the same on a Mac and on Windows. Knows nothing about Unreal.
#pragma once

#include <cstdint>
#include <string>
#include <utility>
#include <vector>

namespace Stage::Net
{
	using Socket = std::intptr_t;
	constexpr Socket None = -1;

	/** The IPv4 addresses of this computer that are in use, in order. */
	std::vector<std::string> Addresses();

	/** A socket that hears what arrives on a port and never waits. None if that fails: then Problem says why. */
	Socket Open(int Port, std::string& Problem);
	void Close(Socket S);

	/** Asks the network for the sACN data of a universe. An interface that cannot do multicast is no problem. */
	void Join(Socket S, int Universe, const std::string& Interface);

	/** Waits until something arrives, at most so many milliseconds. Returns which of the sockets have something. */
	std::vector<size_t> Wait(const std::vector<std::pair<Socket, bool>>& Sockets, int Milliseconds);

	/** The size of the next packet, or -1 if there is none. */
	int Receive(Socket S, std::vector<uint8_t>& Buffer);

	// ---- Connections, for ControlDoor ----
	/** A door that only programs on this computer can come through. The system chooses the port. None if that fails: then Problem says why. */
	Socket OpenDoor(int& Port, std::string& Problem);
	/** The next one who wants in, or None. */
	Socket Accept(Socket Door);
	/** How much was read or written. 0: nothing just now. -1: the other side is gone. Neither of them waits. */
	int Read(Socket S, char* To, int Size);
	int Write(Socket S, const char* From, int Size);
}
