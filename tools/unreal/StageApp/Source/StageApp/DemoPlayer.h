// Plays the light programs of the stage page, when no light data comes from outside.
#pragma once

#include <atomic>
#include <chrono>
#include <deque>
#include <mutex>
#include <thread>

#include "DemoScript.h"

namespace Stage
{
	/** How fast something runs, 1 being the usual speed. Wires: the patterns along the wire. They and the sign stand still when All is 0. */
	struct DemoSpeeds
	{
		double All = 1, Wires = 1, Sign = 1;
	};

	/** Runs the script on a thread of its own, 40 times a second. */
	class DemoPlayer
	{
	public:
		DemoPlayer(std::string InScript, size_t InSize);
		~DemoPlayer();

		/** A number from Names, or -1 for a rest. */
		void Play(int InChoice) { Choice = InChoice; }
		/** Time stands still. Another program, or another choice, shows at once then. */
		void Hold(bool bOn) { Held = bOn; }
		/** What people want of all programs. The three times in it are not theirs, those run in here. */
		void Choose(const Choices& What, const DemoSpeeds& How);
		/** Somebody plays live, in place of the program, or stops that. */
		void PlayLive(bool bOn);
		/** What the one who plays live has pressed just now. Forgotten during a rest. */
		void Give(Press What, double Value);
		/** Fills all three and returns true, if there is a new frame. */
		bool Newest(std::vector<uint8_t>& Out, Tent& OnTent, LiveNow& OfLive);
		/** Empty until the script has been read, which takes a moment. */
		std::vector<std::string> Names();
		std::string Problem();
		int Showing() const { return Now; }

	private:
		void Run(const std::string& Script, size_t Size);

		std::atomic<int> Choice{-1}, Now{-1};
		std::atomic<bool> Stop{false}, Held{false};
		std::mutex Lock; // guards everything below
		std::vector<uint8_t> Frame;
		Tent Video;
		Choices Chosen;
		DemoSpeeds Fast;
		struct Given
		{
			Press What;
			double Value;
			std::chrono::steady_clock::time_point At;
		};
		std::deque<Given> Pressed; // one for each frame, so that none is lost
		LiveNow Playing;
		bool bPlayed = false;
		std::vector<std::string> Known;
		std::string Wrong;
		bool News = false;
		std::thread Thread; // last, so that it starts when all else is ready
	};
}
