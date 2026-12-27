// Receives Art-Net and sACN light data on a thread of its own. Does the same as tools/bridge, inside the app.
// Knows nothing about Unreal, so Tests/receiver.cpp can check it without.
#pragma once

#include <atomic>
#include <cstdint>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

#include "LightSockets.h"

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
	};

	bool ParseArtNet(const uint8_t* P, size_t Size, Packet& Out);
	bool ParseSacn(const uint8_t* P, size_t Size, Packet& Out);

	/** Is an sACN packet a copy, or older than the newest one of the same sender? The sACN standard says to leave out those up to 19 steps behind. A sender that starts again is further off. */
	inline bool IsLate(int Sequence, int Newest) { return ((Newest - Sequence) & 255) < 20; }

	/** Channels that lie next to each other both in a universe and in a frame. */
	struct Run
	{
		int Universe;
		int At;    // first channel in the universe, from 0
		int Size;
		int Out;   // first channel in the frame
	};

	struct Status
	{
		int ArtNet = 0;    // packets in the last second, only for universes of this stage
		int Sacn = 0;
		int Arriving = 0;  // universes that came within the last two seconds
		int Used = 0;      // universes of this stage
		double Quiet = -1; // seconds since the last packet, or -1 if there was none
		double Dark = -1;  // seconds since the last light went to zero while data goes on arriving, or -1 if some light is on or none ever was
		bool bMadMapper = false; // the last packet may come from MadMapper
		std::string Sender;  // who sent the last packet, for people: sACN from "a desk" on this computer
		std::string Problem;

		/** Something sends. Two seconds, because some programs send light that does not change only once a second. */
		bool IsSending() const { return Quiet >= 0 && Quiet < 2; }
		/** A blackout as MadMapper's demo makes them by itself. A show can be dark for as long too, so this is only a maybe. */
		bool IsLikeDemo() const { return bMadMapper && Dark >= .5 && Dark < 25; } // measured: 9 and 20 seconds, see README.md. The same numbers are in live.ts
	};

	struct Options
	{
		int ArtNetPort = 6454;
		int SacnPort = 5568;
		std::string Interface; // address of one network interface for sACN. Empty: all of them
	};

	class Receiver
	{
	public:
		Receiver(std::vector<Run> InRuns, int InSize, Options InOptions = {});
		~Receiver();
		Receiver(const Receiver&) = delete;
		Receiver& operator=(const Receiver&) = delete;

		/** Fills Frame with all channels of the stage and returns true, if something has arrived since the call before. */
		bool Newest(std::vector<uint8_t>& Frame);
		Status Now();
		/** Whether a universe of this stage counts as arriving. */
		bool Arrives(int Number);

	private:
		struct Universe
		{
			uint8_t Data[512] = {};
			double At = -1e9;
			int Sequence = -1;
			bool bLit = false; // any channel above zero
			Packet::Kind Protocol = Packet::Kind::ArtNet;
			uint8_t Sender[16] = {};
		};

		void Listen();
		void Open(const std::vector<std::string>& Addresses);
		void Close();
		bool Bind(int Port, bool bSacn);
		void Store(const Packet& P, const std::string& From, bool bHere);

		const std::vector<Run> Runs;
		const int Size;
		const Options Settings;
		std::vector<int> Groups;                  // the universes of this stage, in order
		std::vector<std::pair<Net::Socket, bool>> Sockets; // and whether it is one for sACN
		std::mutex Lock;                          // guards everything below
		std::unordered_map<int, Universe> Universes;
		std::string Problem, Sender;
		double Last = -1e9;
		double DarkSince = -1;
		int Lit = 0;                              // universes with any light
		bool bMadMapper = false;
		double Second = 0;
		int Count[2] = {}, Before[2] = {};
		bool News = false;
		std::atomic<bool> Stop{false};
		std::thread Thread;                       // last, so that it starts when all else is ready
	};
}
