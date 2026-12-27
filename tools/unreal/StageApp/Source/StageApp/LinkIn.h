// Reads the tempo and the beat that music programs share over Ableton Link, such as rekordbox or Ableton Live. Does the same as tools/link/link.ts, which says how it works.
// It only listens, so no program counts the app and it can never change anybody's tempo. Written by us, without Ableton's library. Knows nothing about Unreal, so Tests/link.cpp can check it without.
#pragma once

#include <atomic>
#include <cstdint>
#include <functional>
#include <map>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "DemoScript.h"
#include "LightSockets.h"

namespace Stage
{
	/** Listens from its beginning to its end, on a thread of its own. */
	class LinkIn
	{
	public:
		/** Gets how things stand, on that other thread: when something is new, and once a second. */
		using Taker = std::function<void(const LinkNow& Says)>;
		struct Place
		{
			std::string Group = "224.76.78.75";
			int Port = 20808;
			std::string Interface; // address of one network interface. Empty: all of them
		};

		explicit LinkIn(Taker InTake);
		LinkIn(Taker InTake, Place InWhere);
		/** Nobody is called any more after this. */
		~LinkIn();
		LinkIn(const LinkIn&) = delete;
		LinkIn& operator=(const LinkIn&) = delete;

		/** Why it cannot listen, for people, or empty. */
		std::string Problem();

	private:
		/** Microseconds a beat; millionths of a beat; microseconds of the session's clock. */
		struct Timeline
		{
			int64_t Long = 0, Beat = 0, At = 0;
			bool operator==(const Timeline&) const = default;
		};
		struct Program
		{
			uint64_t Session = 0;
			Timeline Line;
			std::map<std::string, int> Doors; // where it answers for its clock
			double Until = 0;
		};
		struct Answer
		{
			double Apart, Took; // microseconds
		};

		void Listen();
		bool Open();
		void Close();
		void Heard(const uint8_t* P, size_t Size, const std::string& From);
		void Answered(const uint8_t* P, size_t Size, const std::string& From, int FromPort);
		void Ask();
		void Choose();
		int Members(uint64_t InSession) const;
		const Timeline* Agreed() const;
		void Say(bool bAlways);

		const Taker Take;
		const Place Where;
		// only for the thread
		Net::Socket Ear = Net::None, Voice = Net::None;
		std::map<uint64_t, Program> Programs;
		uint64_t Session = 0;
		std::vector<Answer> Answers;
		std::map<int64_t, std::pair<std::string, int>> Asked;
		size_t Turn = 0;
		double SaidAt = -1e18, AskedAt = -1e18;
		struct
		{
			int Members = -1;
			uint64_t Session = 0;
			Timeline Line;
			bool bBeat = false;
		} Told;
		std::mutex Lock; // guards the next one
		std::string Wrong;
		std::atomic<bool> Stop{false};
		std::thread Thread; // last, so that it starts when all else is ready
	};
}
