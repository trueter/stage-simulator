// Lets programs on this computer talk to the app, such as the MCP server in tools/mcp. Knows nothing about Unreal, so Tests/control.cpp can check it without.
// Whoever connects sends the token as the first line, then questions, one line each, and gets one line back for each.
// The port and the token are in control.json, which only the person who runs the app can read. A web page can reach the port too, but it does not know the token.
#pragma once

#include <atomic>
#include <cstdint>
#include <deque>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "LightSockets.h"

namespace Stage
{
	class ControlDoor
	{
	public:
		struct Question
		{
			int From = 0;
			std::string Line;
		};

		/** The folder for control.json, UTF-8. It is made if it is not there. Name: another name for the file, for a door of its own. */
		explicit ControlDoor(const std::string& Folder, const std::string& Name = "control.json");
		/** Closes the door and takes the file away. */
		~ControlDoor();
		ControlDoor(const ControlDoor&) = delete;
		ControlDoor& operator=(const ControlDoor&) = delete;

		/** Empty if the door is open, otherwise what went wrong. */
		const std::string& Problem() const { return Wrong; }
		/** The oldest question that nobody has taken yet. */
		bool Next(Question& Out);
		/** Writes the file again if it is gone: another copy of the app that was open for a while takes its own away. */
		void Remind();
		/** One line without a line break. Nothing happens if whoever asked has gone. */
		void Answer(int To, const std::string& Line);

	private:
		struct Guest
		{
			int Id;
			Net::Socket Socket;
			bool bKnown = false; // has said the token
			std::string In, Out;
		};

		void Serve();
		/** False if the guest has to go. */
		bool Hear(Guest& G);
		bool Tell(Guest& G);

		std::string File, Token, Note, Wrong;
		Net::Socket Door = Net::None;
		std::mutex Lock; // guards the guests and the questions
		std::vector<Guest> Guests;
		std::deque<Question> Questions;
		int LastId = 0;
		std::atomic<bool> bStop{false};
		std::thread Thread; // last, so that it starts when all else is ready
	};
}
