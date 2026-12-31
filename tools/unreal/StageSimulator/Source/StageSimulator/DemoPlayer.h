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
		/** What the one who plays live has pressed just now. Forgotten during a rest, except for the end of a blackout: that is made up for afterwards. */
		void Give(Press What, double Value);
		/** Where sound comes from while somebody plays live, or Nothing. */
		void ListenTo(SoundFrom InFrom);
		/** The next samples, one channel, from any thread. Rate: samples a second. */
		void Hear(const float* Samples, size_t Count, double Rate);
		/** Whether tempo and beat should come from Ableton Link while somebody plays live. */
		void UseLink(bool bOn);
		/** What Link says now, from any thread. */
		void TellLink(const LinkNow& Says);
		/** Takes in the two files that rekordbox keeps about a song. Number: any but 0, another one for each song. */
		void Know(int Number, std::string Dat, std::string Ext);
		/** How many chapters that song has, or -1 until they are counted. */
		int ChaptersOf(int Number);
		/** Which known song plays now, or 0, and at which second it was at that moment. Its saved beat and chapters lead the lights then, as long as they listen to any sound. */
		void TellSong(int Number, double Second, std::chrono::steady_clock::time_point When);
		/** Fills all four and returns true, if there is a new frame. */
		bool Newest(std::vector<uint8_t>& Out, Tent& OnTent, LiveNow& OfLive, Heard& OfSound);
		/** Something happened while somebody played live. */
		struct Event
		{
			std::string What, Sign; // Sign: a short word for it, or empty
			bool bByHand = false;
		};
		/** What has happened since the call before, the oldest first. */
		std::vector<Event> Events();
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
		bool bDark = false; // whether anybody still holds the blackout
		LiveNow Playing;
		Heard Hears;
		std::vector<Event> Happened;
		SoundFrom Source = SoundFrom::Nothing;
		std::vector<float> Waiting; // sound for the next frame
		double WaitingRate = 0;
		std::chrono::steady_clock::time_point HeardAt;
		bool bLink = false;
		LinkNow Said;
		std::chrono::steady_clock::time_point SaidAt;
		struct Notes
		{
			int Number = 0, Chapters = -1;
			std::string Dat, Ext; // until the script has them
		};
		Notes Book;
		int Song = 0;
		double Second = 0;
		std::chrono::steady_clock::time_point SecondAt;
		bool bPlayed = false;
		std::vector<std::string> Known;
		std::string Wrong;
		bool News = false;
		std::thread Thread; // last, so that it starts when all else is ready
	};
}
