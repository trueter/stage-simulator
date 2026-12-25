// Plays the light programs of the stage page, when no light data comes from outside.
#pragma once

#include <atomic>
#include <mutex>
#include <thread>

#include "DemoScript.h"

namespace Stage
{
	/** Runs the script on a thread of its own, 40 times a second. */
	class DemoPlayer
	{
	public:
		DemoPlayer(std::string InScript, size_t InSize);
		~DemoPlayer();

		/** A number from Names, or -1 for a rest. */
		void Play(int InChoice) { Choice = InChoice; }
		/** Time stands still. Another program shows at once then. */
		void Hold(bool bOn) { Held = bOn; }
		/** Fills both and returns true, if there is a new frame. */
		bool Newest(std::vector<uint8_t>& Out, Tent& OnTent);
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
		std::vector<std::string> Known;
		std::string Wrong;
		bool News = false;
		std::thread Thread; // last, so that it starts when all else is ready
	};
}
