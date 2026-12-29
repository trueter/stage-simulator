#include "ControlDoor.h"

#include <algorithm>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <random>
#include <system_error>

#ifndef _WIN32
#include <fcntl.h>
#include <unistd.h>
#endif

namespace Stage
{
	static constexpr size_t LongestLine = 1 << 20, MostGuests = 8;

	static std::filesystem::path PathOf(const std::string& Utf8) { return std::filesystem::path(std::u8string(Utf8.begin(), Utf8.end())); }

	static std::string NewToken()
	{
		std::random_device Dice;
		std::string Out;
		for (int I = 0; I < 32; I++) Out += "0123456789abcdef"[Dice() & 15];
		return Out;
	}

	/** Writes a file that nobody else on this computer can read. On Windows the folder of a person is closed to others anyway. */
	static bool WriteForMe(const std::string& File, const std::string& Text)
	{
		std::error_code Ignored;
		std::filesystem::remove(PathOf(File), Ignored); // an old one could be open to others
#ifdef _WIN32
		std::ofstream Out(PathOf(File), std::ios::binary);
		Out << Text;
		return bool(Out.flush());
#else
		const int Out = open(File.c_str(), O_WRONLY | O_CREAT | O_EXCL, 0600);
		if (Out < 0) return false;
		const bool bGood = write(Out, Text.data(), Text.size()) == ssize_t(Text.size());
		return close(Out) == 0 && bGood;
#endif
	}

	ControlDoor::ControlDoor(const std::string& Folder, const std::string& Name) : File(Folder + "/" + Name), Token(NewToken())
	{
		int Port = 0;
		Door = Net::OpenDoor(Port, Wrong);
		if (Door == Net::None) return;
		Note = "{\"port\":" + std::to_string(Port) + ",\"token\":\"" + Token + "\"}\n";
		std::error_code Ignored;
		std::filesystem::create_directories(PathOf(Folder), Ignored);
		if (!WriteForMe(File, Note))
		{
			Wrong = "Cannot write " + File;
			return;
		}
		Thread = std::thread([this] { Serve(); });
	}

	ControlDoor::~ControlDoor()
	{
		bStop = true;
		if (Thread.joinable()) Thread.join();
		for (const Guest& G : Guests) Net::Close(G.Socket);
		if (Door != Net::None) Net::Close(Door);
		std::string There;
		{
			std::ifstream In(PathOf(File), std::ios::binary);
			There.assign(std::istreambuf_iterator<char>(In), std::istreambuf_iterator<char>());
		}
		std::error_code Ignored;
		if (!Note.empty() && There == Note) std::filesystem::remove(PathOf(File), Ignored); // not the one of an app that was started later
	}

	void ControlDoor::Remind()
	{
		std::error_code Ignored;
		if (Wrong.empty() && !std::filesystem::exists(PathOf(File), Ignored)) WriteForMe(File, Note);
	}

	bool ControlDoor::Next(Question& Out)
	{
		const std::lock_guard<std::mutex> Mine(Lock);
		if (Questions.empty()) return false;
		Out = std::move(Questions.front());
		Questions.pop_front();
		return true;
	}

	void ControlDoor::Answer(int To, const std::string& Line)
	{
		const std::lock_guard<std::mutex> Mine(Lock);
		for (Guest& G : Guests)
			if (G.Id == To) G.Out += Line + "\n";
	}

	bool ControlDoor::Hear(Guest& G)
	{
		char Some[16384];
		int Got = 0;
		while ((Got = Net::Read(G.Socket, Some, sizeof(Some))) > 0)
		{
			G.In.append(Some, size_t(Got));
			for (size_t End; (End = G.In.find('\n')) != std::string::npos; G.In.erase(0, End + 1))
			{
				std::string Line = G.In.substr(0, End);
				if (!Line.empty() && Line.back() == '\r') Line.pop_back();
				if (G.bKnown) Questions.push_back({G.Id, std::move(Line)});
				else if (Line != Token) return false;
				else G.bKnown = true;
			}
			if (G.In.size() > (G.bKnown ? LongestLine : Token.size() + 1)) return false;
		}
		return Got == 0;
	}

	bool ControlDoor::Tell(Guest& G)
	{
		while (!G.Out.empty())
		{
			const int Gone = Net::Write(G.Socket, G.Out.data(), int(std::min<size_t>(G.Out.size(), 1 << 16)));
			if (Gone < 0) return false;
			if (Gone == 0) break;
			G.Out.erase(0, size_t(Gone));
		}
		return true;
	}

	void ControlDoor::Serve()
	{
		while (!bStop)
		{
			std::vector<std::pair<Net::Socket, bool>> All = {{Door, false}};
			for (const Guest& G : Guests) All.push_back({G.Socket, false}); // only this thread changes the list
			Net::Wait(All, 15); // an answer waits no longer than this

			const std::lock_guard<std::mutex> Mine(Lock);
			for (Net::Socket New; (New = Net::Accept(Door)) != Net::None;)
			{
				if (Guests.size() < MostGuests) Guests.push_back({++LastId, New, false, {}, {}});
				else Net::Close(New);
			}
			for (size_t I = 0; I < Guests.size();)
			{
				if (Hear(Guests[I]) && Tell(Guests[I])) I++;
				else
				{
					Net::Close(Guests[I].Socket);
					Guests.erase(Guests.begin() + std::ptrdiff_t(I));
				}
			}
		}
	}
}
