// Plays the light programs of the stage page, when no light data comes from outside. They are the same code: app.ts packs them into Data/demos.js,
// and macOS's own JavaScript engine runs that. Knows nothing about Unreal, so Tests/demo.cpp can check it without.
#pragma once

#include <atomic>
#include <cstdint>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

struct OpaqueJSContext;
struct OpaqueJSValue;

namespace Stage
{
	/** The script itself. Use it from one thread only. */
	class DemoScript
	{
	public:
		/** Problem says what went wrong, if anything did. */
		DemoScript(const std::string& Script, size_t InSize);
		~DemoScript();
		DemoScript(const DemoScript&) = delete;
		DemoScript& operator=(const DemoScript&) = delete;

		/** Fills Frame. Choice: a number from Names. Gives back the number of the program that shows, or -1. */
		int Draw(int Choice, double Seconds);

		std::vector<std::string> Names; // the first one plays all others in turn
		std::vector<uint8_t> Frame;
		std::string Problem;

	private:
		const OpaqueJSValue* Get(const char* Name);
		bool Failed(const OpaqueJSValue* Error);

		OpaqueJSContext* Context = nullptr;
		OpaqueJSValue* DrawIt = nullptr;
		const OpaqueJSValue* Array = nullptr; // Frame, as the script sees it
	};

	/** Runs the script on a thread of its own, 40 times a second. */
	class DemoPlayer
	{
	public:
		DemoPlayer(std::string InScript, size_t InSize);
		~DemoPlayer();

		/** A number from Names, or -1 for a rest. */
		void Play(int InChoice) { Choice = InChoice; }
		/** Fills Frame and returns true, if there is a new one. */
		bool Newest(std::vector<uint8_t>& Out);
		/** Empty until the script has been read, which takes a moment. */
		std::vector<std::string> Names();
		std::string Problem();
		int Showing() const { return Now; }

	private:
		void Run(const std::string& Script, size_t Size);

		std::atomic<int> Choice{-1}, Now{-1};
		std::atomic<bool> Stop{false};
		std::mutex Lock; // guards everything below
		std::vector<uint8_t> Frame;
		std::vector<std::string> Known;
		std::string Wrong;
		bool News = false;
		std::thread Thread; // last, so that it starts when all else is ready
	};
}
