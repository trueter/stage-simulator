// The light programs of the stage page. They are the same code: app.ts packs them into Data/demos.js, and the JavaScript engine that comes with
// macOS (JavaScriptCore) or Windows (Chakra) runs that. Linux takes JavaScriptCore from WebKitGTK. Knows nothing about Unreal, so Tests/demo.cpp can check it without.
#pragma once

#include <cstddef>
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

	/** What somebody who plays live can press. In the order of PRESSES in packages/lights/src/live-play.ts, which says what the number with each of them means. Hit is not one of those: somebody hits a drum, which demos.ts knows by its number, and nobody has to play live for that. */
	enum class Press : uint8_t { Nothing, Level, Look, Moment, Accent, Build, Drop, Safe, Tap, Bpm, Times, Auto, Follow, Mood, Blackout, Hit };

	/** How playing live stands. demos.ts writes it behind the Tent, in this order. */
	struct LiveNow
	{
		float On = 0, Level = 0, Look = 0, Moment = -1; // numbers in the lists of looks.json, counted from 0. Moment: -1 for none
		float Build = 0, Building = 0;                  // how far the light has gathered, 0 to 1, and whether it is on its way to a drop
		float Safe = 0, Auto = 0;
		float Bpm = 120, Known = 0, Taps = 0, Beat = 0; // beats a minute, whether somebody said so, taps in this series, and where the bar is, 0 to 4
		float Held = 0;                                 // how much light the flash limiter holds back, 0 to 1
		float Mood = 0, Since = 0;                      // which set of colours, and for how many beats the level or moment has lasted
		float Colours[3][3] = {};                       // the three that show, as in a web colour, 0 to 1
		float LaserPattern = -1, LaserBeams = 0, LaserSpread = 0, LaserTilt = 0, LaserTurn = 0; // what the show does with the laser, as in LaserSettings. Pattern: -1 while it is dark
		float LaserMoved = 0, LaserRate = 0, LaserBright = 0, LaserColour[3] = {}; // how far the pattern has gone on, by how much it does in a second, and the colour as light
		float Dark = 0;                                  // somebody holds the blackout
	};

	/** Where sound comes from while somebody plays live. TestBeat is a made-up song that nobody hears: demos.ts makes it. */
	enum class SoundFrom : uint8_t { Nothing, Computer, Microphone, TestBeat };

	/** What the light programs hear and make of it, for the debug view. demos.ts writes it behind the LiveNow, in this order. Shares are from 0 to 1. */
	struct Heard
	{
		static constexpr int BandCount = 24, ZoneCount = 8;
		float Arrives = 0, Loud = -120, Silent = 0;       // whether there is any sound to say something about, in dB, and whether it is too quiet
		float Bass = 0, Middle = 0, Treble = 0;           // what moves the lights right now
		float Kicks = 0;                                  // hard hits of the bass, how many so far: the drum, but other low notes too
		float Bpm = 0, Sure = 0;                          // the tempo that the lights follow, 0 for none
		float Strength = 0, Loudness = 0, Low = 0, High = 0; // of the music, and what it is made of: how loud it is, how much bass and treble
		float Gap = 0;                                    // seconds for which the bass has been missing
		float Follows = 1, Moves = 0;                     // the music picks the level, and the lights move with the sound
		float Lost = 0;                                   // the light that the flash limiter takes away
		float Bands[BandCount] = {};                      // in dB, from low to high
		float Zones[ZoneCount] = {};                      // the light of each zone, in the order of looks.json
		float Trouble = 0;                                // with the sound: 1 if Words say what, 2 if there is nothing but silence
		float Told = 0, ByHand = 0;                       // how many things have happened so far, and whether a person did the last one
		float Linked = 0;                                 // the tempo comes from Ableton Link
		float Between = 0;                                // how many of the Kicks fell between two beats of the lights
		float Known = 0, NextIn = 0;                      // rekordbox's saved beat and chapters lead, and in how many bars the next chapter comes, or 0
		char Words[160] = {}, What[160] = {}, Sign[16] = {}; // about the sound that comes in, about the last thing that happened, and a short word for it, or nothing
		char LinkWords[160] = {};                         // about Ableton Link
		char Next[16] = {};                               // the next chapter of the known song, or nothing
	};

	/** What music programs agree on over Ableton Link, see LinkIn.h. */
	struct LinkNow
	{
		double Programs = 0, Bpm = 0; // how many there are, and beats a minute
		double Beat = -1;             // where the bar is, 0 to 4, or -1 while only the tempo is known
	};

	/** The next sound, one channel, and what Link says. demos.ts reads it behind the Choices, in this order. */
	struct SoundLot
	{
		static constexpr size_t Most = 8192;
		double From = 0, Rate = 0, Count = 0, Ago = 0; // a SoundFrom, samples a second, how many there are, and how many seconds ago the last one was heard
		double Link = 0;                                // 1 if tempo and beat should come from Ableton Link
		LinkNow Said;
		double SaidAgo = 0;                             // seconds
		double Song = 0, Second = 0;                    // the number that DemoScript::Know was given for the song that plays now, or 0, and where in it
		float Samples[Most] = {};
	};

	/** What people have chosen for all light programs. demos.ts reads it behind the Heard, in this order. The patterns count from 0, which is the one of the program. */
	struct Choices
	{
		double Level = 1;               // how bright
		double Spirals = 0, Poles = 0;  // pattern
		double WireTime = 0, Turn = .5; // the seconds that spirals and poles have run, and how far one of them is behind the one before
		double Logo = 0, LogoWay = 1;   // the sign in two parts: pattern, and 1 for clockwise or -1
		double Edge = 0, EdgeWay = -1;
		double SignTime = 0, Clock = 0; // the seconds that the sign has run, and real ones
		double Flashes = 3;             // the most in a second, for any part of the stage
		double Live = 0;                // 1 while somebody plays live, which replaces the program and all patterns
		double Pressed = 0, Value = 0, Ago = 0; // a Press, the number that goes with it, and how many seconds ago it was
		double Opens = -1;              // while the stage opens: the second of its lights, as in packages/core/src/opening.ts. -1 otherwise
		double Theme = 0;               // what the stage wears: a number in the list of looks.json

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
		int Draw(int Choice, double Seconds, const Choices& With, const SoundLot* Sound = nullptr);

		/** Takes in the two files that rekordbox keeps about a song, see tools/rekordbox/song.ts. Number: what it is called in a SoundLot. Gives back how many chapters it has, or 0. */
		int Know(int Number, const std::string& Dat, const std::string& Ext);

		std::vector<std::string> Names; // the first one plays all others in turn
		std::vector<uint8_t> Frame;     // the script writes straight into it, so it never changes its size. A Tent, a LiveNow, a Heard, the Choices and a SoundLot come after the channels
		std::string Problem;

	private:
		struct Engine; // of this system, in DemoScript.cpp
		std::unique_ptr<Engine> Own;
	};
}
