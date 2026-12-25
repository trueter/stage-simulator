// The light programs of the stage page. They are the same code: app.ts packs them into Data/demos.js, and the JavaScript engine that comes with
// macOS (JavaScriptCore) or Windows (Chakra) runs that. Knows nothing about Unreal, so Tests/demo.cpp can check it without.
#pragma once

#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace Stage
{
	/** What a light program projects on the tent: three colours as light, how bright, and how fast they flow. demos.ts writes it after the channels of a frame. */
	struct Tent
	{
		float Colours[3][3] = {};
		float Strength = 0, Speed = 0;
	};

	/** What people have chosen for all light programs. demos.ts reads it behind the Tent, in this order. The patterns count from 0, which is the one of the program. */
	struct Choices
	{
		double Level = 1;               // how bright
		double Spirals = 0, Poles = 0;  // pattern
		double WireTime = 0, Turn = .5; // the seconds that spirals and poles have run, and how far one of them is behind the one before
		double Logo = 0, LogoWay = 1;   // the sign in two parts: pattern, and 1 for clockwise or -1
		double Edge = 0, EdgeWay = -1;
		double SignTime = 0, Clock = 0; // the seconds that the sign has run, and real ones

		bool operator==(const Choices&) const = default;
	};

	/** Use it from one thread only. */
	class DemoScript
	{
	public:
		/** Problem says what went wrong, if anything did. */
		DemoScript(const std::string& Script, size_t InSize);
		~DemoScript();
		DemoScript(const DemoScript&) = delete;
		DemoScript& operator=(const DemoScript&) = delete;

		/** Fills Frame. Choice: a number from Names. Seconds: the time of the program, which can run faster or slower. Gives back the number of the program that shows, or -1. */
		int Draw(int Choice, double Seconds, const Choices& With);

		std::vector<std::string> Names; // the first one plays all others in turn
		std::vector<uint8_t> Frame;     // the script writes straight into it, so it never changes its size. A Tent and the Choices come after the channels
		std::string Problem;

	private:
		struct Engine; // of this system, in DemoScript.cpp
		std::unique_ptr<Engine> Own;
	};
}
