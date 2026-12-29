#include "SavedSongs.h"

#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <system_error>
#include <utility>

namespace Stage
{
	namespace SavedFiles = std::filesystem;

	static SavedFiles::path SavedPath(const std::string& From) { return SavedFiles::path(std::u8string(From.begin(), From.end())); }
	static std::string SavedText(const SavedFiles::path& From)
	{
		const std::u8string Out = From.u8string();
		return std::string(Out.begin(), Out.end());
	}

	static std::string SavedBytes(const SavedFiles::path& From, size_t Most = 1 << 24)
	{
		std::ifstream File(From, std::ios::binary);
		std::string Out;
		if (!File) return Out;
		if (Most < 1 << 24)
		{
			Out.resize(Most);
			File.read(Out.data(), std::streamsize(Most));
			Out.resize(size_t(File.gcount()));
		}
		else Out.assign(std::istreambuf_iterator<char>(File), std::istreambuf_iterator<char>());
		return Out;
	}

	/** The name of the song at the beginning of a .DAT, without the "?/" in front, if it comes from Spotify. Otherwise empty. The section PPTH has it in UTF-16. */
	static std::string SpotifyIdIn(const std::string& Dat)
	{
		static constexpr char Begins[] = "?/spotify:";
		const auto Number = [&Dat](size_t At)
		{
			uint32_t Out = 0;
			for (size_t I = 0; I < 4; I++) Out = Out << 8 | uint8_t(Dat[At + I]);
			return size_t(Out);
		};
		const size_t At = Dat.compare(0, 4, "PMAI") == 0 ? Dat.find("PPTH") : std::string::npos;
		if (At == std::string::npos || At + 16 > Dat.size()) return {};
		const size_t Long = Number(At + 12);
		if (Long > 512 || At + 16 + Long > Dat.size()) return {};
		std::string Out;
		for (size_t I = At + 16; I + 1 < At + 16 + Long && (Dat[I] || Dat[I + 1]); I += 2)
		{
			if (Dat[I]) return {}; // no letter of an Id
			Out += Dat[I + 1];
		}
		return Out.compare(0, sizeof(Begins) - 1, Begins) == 0 ? Out.substr(2) : std::string();
	}

	SavedSongs::SavedSongs(std::string InFolder) : Folder(std::move(InFolder)), Thread([this] { Run(); }) {}

	SavedSongs::~SavedSongs()
	{
		{
			std::lock_guard<std::mutex> Hold(Lock);
			bStop = true;
		}
		Bell.notify_all();
		Thread.join();
	}

	void SavedSongs::Want(const std::string& Id)
	{
		{
			std::lock_guard<std::mutex> Hold(Lock);
			if (Id == Wanted) return;
			Wanted = Id;
			Its = {};
			Its.Id = Id;
		}
		Bell.notify_all();
	}

	SavedSong SavedSongs::Now()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return Its;
	}

	void SavedSongs::ReadNames()
	{
		std::error_code Wrong;
		Names.clear();
		const SavedFiles::path Root = SavedPath(Folder) / "share" / "PIONEER" / "USBANLZ";
		bThere = SavedFiles::is_directory(Root, Wrong);
		if (!bThere) return;
		SavedFiles::recursive_directory_iterator One(Root, SavedFiles::directory_options::skip_permission_denied, Wrong);
		for (const SavedFiles::recursive_directory_iterator End; !Wrong && One != End; One.increment(Wrong))
		{
			if (One->path().filename() != "ANLZ0000.DAT") continue;
			const std::string Id = SpotifyIdIn(SavedBytes(One->path(), 2048));
			if (!Id.empty()) Names[Id] = SavedText(One->path());
			std::lock_guard<std::mutex> Hold(Lock);
			if (bStop) return;
		}
	}

	void SavedSongs::Run()
	{
		std::string Done;
		std::unique_lock<std::mutex> Hold(Lock);
		while (true)
		{
			Bell.wait(Hold, [&] { return bStop || Wanted != Done; });
			if (bStop) return;
			SavedSong New;
			New.Id = Done = Wanted;
			if (Done.empty()) continue;
			Hold.unlock();
			auto Name = Names.find(Done);
			if (Name == Names.end()) // rekordbox may have analysed it meanwhile
			{
				ReadNames();
				Name = Names.find(Done);
			}
			if (Name != Names.end())
			{
				const SavedFiles::path Dat = SavedPath(Name->second);
				New.Dat = SavedBytes(Dat);
				New.Ext = SavedBytes(SavedFiles::path(Dat).replace_extension(".EXT"));
			}
			New.Is = !New.Dat.empty() ? SavedSong::State::Found : bThere ? SavedSong::State::Missing : SavedSong::State::NoRekordbox;
			Hold.lock();
			if (Wanted == Done) Its = std::move(New);
		}
	}
}
