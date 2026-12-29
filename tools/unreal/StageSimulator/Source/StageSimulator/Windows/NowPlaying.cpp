// Reads what Spotify tells the media controls of Windows, the ones that show the song when somebody changes the volume (Windows 10 1809 and later).
// They know no number for a song, so its names stand for it, and Spotify says the place only now and then, together with the moment it was right.
#include "../NowPlaying.h"

#if __has_include("Windows/AllowWindowsPlatformTypes.h") // as in LightSockets.cpp
#include "Windows/AllowWindowsPlatformTypes.h"
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#if __has_include(<windows.media.control.h>) // MinGW, which only tests this, does not have it
#define STAGE_HAS_MEDIA 1
#include <asyncinfo.h>
#include <roapi.h>
#include <windows.media.control.h>
#include <winstring.h>
#include <wrl/client.h>
#else
#define STAGE_HAS_MEDIA 0
#endif
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

#include <condition_variable>
#include <mutex>
#include <thread>

namespace Stage
{
	struct NowPlaying::Eye
	{
		void Begin() { Works = std::thread([this] { Run(); }); }

		void End()
		{
			{
				std::lock_guard<std::mutex> Hold(Lock);
				bEnded = true;
			}
			Wake.notify_all();
			Works.join();
		}

		Song Now() const
		{
			std::lock_guard<std::mutex> Hold(Lock);
			return Its;
		}

		std::string Problem() const
		{
			std::lock_guard<std::mutex> Hold(Lock);
			return Wrong;
		}

	private:
		/** False once it is to end. */
		bool Rest(int Milliseconds)
		{
			std::unique_lock<std::mutex> Hold(Lock);
			return !Wake.wait_for(Hold, std::chrono::milliseconds(Milliseconds), [this] { return bEnded; });
		}

		void Say(const Song& New, const char* Why = "")
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Its = New;
			Wrong = Why;
		}

#if STAGE_HAS_MEDIA
		template <typename T>
		using TPart = Microsoft::WRL::ComPtr<T>;
		using FManagers = ABI::Windows::Media::Control::IGlobalSystemMediaTransportControlsSessionManagerStatics;
		using FManager = ABI::Windows::Media::Control::IGlobalSystemMediaTransportControlsSessionManager;
		using FSession = ABI::Windows::Media::Control::IGlobalSystemMediaTransportControlsSession;
		using FNames = ABI::Windows::Media::Control::IGlobalSystemMediaTransportControlsSessionMediaProperties;

		static std::string Text(HSTRING From)
		{
			UINT32 Long = 0;
			const wchar_t* const Wide = WindowsGetStringRawBuffer(From, &Long);
			std::string Out(size_t(WideCharToMultiByte(CP_UTF8, 0, Wide, int(Long), nullptr, 0, nullptr, nullptr)), 0);
			WideCharToMultiByte(CP_UTF8, 0, Wide, int(Long), Out.data(), int(Out.size()), nullptr, nullptr);
			WindowsDeleteString(From);
			return Out;
		}

		/** Waits for what Windows does in the background, for two seconds at most. */
		template <typename TDoes, typename TOut>
		bool Await(const TPart<TDoes>& Does, TPart<TOut>& Out)
		{
			TPart<IAsyncInfo> About;
			if (!Does || FAILED(Does.As(&About))) return false;
			for (int Tries = 0; Tries < 200; Tries++)
			{
				AsyncStatus Status = AsyncStatus::Started;
				if (FAILED(About->get_Status(&Status))) return false;
				if (Status == AsyncStatus::Completed) return SUCCEEDED(Does->GetResults(&Out)) && Out;
				if (Status != AsyncStatus::Started || !Rest(10)) return false;
			}
			return false;
		}

		bool Open(TPart<FManager>& Out)
		{
			const std::wstring Name = RuntimeClass_Windows_Media_Control_GlobalSystemMediaTransportControlsSessionManager;
			HSTRING Whole = nullptr;
			if (FAILED(WindowsCreateString(Name.c_str(), UINT32(Name.size()), &Whole))) return false;
			TPart<FManagers> All;
			const HRESULT Went = RoGetActivationFactory(Whole, IID_PPV_ARGS(&All));
			WindowsDeleteString(Whole);
			TPart<__FIAsyncOperation_1_Windows__CMedia__CControl__CGlobalSystemMediaTransportControlsSessionManager> Does;
			return SUCCEEDED(Went) && SUCCEEDED(All->RequestAsync(&Does)) && Await(Does, Out);
		}

		/** The one that belongs to Spotify, from its installer or from the store. */
		static bool Find(const TPart<FManager>& Manager, TPart<FSession>& Out)
		{
			TPart<__FIVectorView_1_Windows__CMedia__CControl__CGlobalSystemMediaTransportControlsSession> All;
			UINT32 Count = 0;
			if (FAILED(Manager->GetSessions(&All)) || FAILED(All->get_Size(&Count))) return false;
			for (UINT32 I = 0; I < Count; I++)
			{
				TPart<FSession> One;
				HSTRING Whose = nullptr;
				if (FAILED(All->GetAt(I, &One)) || FAILED(One->get_SourceAppUserModelId(&Whose)) || Text(Whose).find("Spotify") == std::string::npos) continue;
				Out = One;
				return true;
			}
			return false;
		}

		void Look(const TPart<FSession>& Session)
		{
			using namespace ABI::Windows::Media::Control;
			TPart<IGlobalSystemMediaTransportControlsSessionPlaybackInfo> Info;
			TPart<IGlobalSystemMediaTransportControlsSessionTimelineProperties> Line;
			TPart<__FIAsyncOperation_1_Windows__CMedia__CControl__CGlobalSystemMediaTransportControlsSessionMediaProperties> Does;
			TPart<FNames> Names;
			GlobalSystemMediaTransportControlsSessionPlaybackStatus Status = GlobalSystemMediaTransportControlsSessionPlaybackStatus_Closed;
			if (FAILED(Session->GetPlaybackInfo(&Info)) || FAILED(Info->get_PlaybackStatus(&Status)) || FAILED(Session->GetTimelineProperties(&Line)) || FAILED(Session->TryGetMediaPropertiesAsync(&Does)) || !Await(Does, Names)) return;
			Song New;
			New.Is = Status == GlobalSystemMediaTransportControlsSessionPlaybackStatus_Playing ? Song::State::Playing : Status == GlobalSystemMediaTransportControlsSessionPlaybackStatus_Paused ? Song::State::Paused : Song::State::Empty;
			HSTRING Word = nullptr;
			if (SUCCEEDED(Names->get_Title(&Word))) New.Title = Text(Word);
			if (SUCCEEDED(Names->get_Artist(&Word))) New.Artist = Text(Word);
			if (SUCCEEDED(Names->get_AlbumTitle(&Word))) New.Album = Text(Word);
			if (New.Title.empty()) New.Is = Song::State::Empty;
			ABI::Windows::Foundation::TimeSpan At{}, End{};
			ABI::Windows::Foundation::DateTime Then{};
			FILETIME Clock{};
			if (FAILED(Line->get_Position(&At)) || FAILED(Line->get_EndTime(&End)) || FAILED(Line->get_LastUpdatedTime(&Then))) return;
			GetSystemTimePreciseAsFileTime(&Clock);
			New.Read = SecondsNow();
			const long long Today = static_cast<long long>(Clock.dwHighDateTime) << 32 | Clock.dwLowDateTime;
			const double Since = double(Today - Then.UniversalTime) / 1e7; // both count tenths of a millionth of a second since 1601
			New.At = double(At.Duration) / 1e7 + (New.Is == Song::State::Playing && Since > 0 && Since < 3600 ? Since : 0);
			New.Length = double(End.Duration) / 1e7;
			New.Id = New.HasSong() ? "windows:" + New.Artist + " / " + New.Title + " / " + New.Album : std::string();
			if (!New.HasSong()) New.At = New.Length = 0;
			Say(New);
		}

		void Run()
		{
			const HRESULT Went = RoInitialize(RO_INIT_MULTITHREADED);
			{
				TPart<FManager> Manager;
				do
				{
					TPart<FSession> Session;
					if (!Manager && !Open(Manager)) Say(Song(), "Windows does not say which song plays.");
					else if (Find(Manager, Session)) Look(Session);
					else Say(Song());
				} while (Rest(1000));
			}
			if (SUCCEEDED(Went)) RoUninitialize();
		}
#else
		void Run()
		{
			Say(Song(), "This app was built without the media controls of Windows.");
			while (Rest(1000)) {}
		}
#endif

		mutable std::mutex Lock; // guards the next three
		Song Its;
		std::string Wrong;
		bool bEnded = false;
		std::condition_variable Wake;
		std::thread Works;
	};

	NowPlaying::NowPlaying() : Own(std::make_shared<Eye>()) { Own->Begin(); }
	NowPlaying::~NowPlaying() { Own->End(); }
	Song NowPlaying::Now() const { return Own->Now(); }
	std::string NowPlaying::Problem() const { return Own->Problem(); }
}
