// The sound of this computer or of a microphone, through Windows' own WASAPI.
#include "../SoundIn.h"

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
#include <objbase.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <mmreg.h>
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

#include <atomic>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <cwchar>
#include <mutex>
#include <thread>
#include <vector>

namespace Stage
{
	/** Something of Windows that has to be given back. */
	template <typename T>
	struct TLent
	{
		T* It = nullptr;
		TLent() = default;
		TLent(const TLent&) = delete;
		TLent& operator=(const TLent&) = delete;
		~TLent()
		{
			if (It) It->Release();
		}
		T* operator->() const { return It; }
		void** Place() { return reinterpret_cast<void**>(&It); }
	};

	/** Everything happens on its own thread. */
	struct SoundIn::Ear
	{
		Ear(SoundFrom InFrom, Taker InTake) : bComputer(InFrom == SoundFrom::Computer), Take(std::move(InTake)) {}

		void Run()
		{
			if (FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) return Fail("Windows does not let the app listen.");
			{
				TLent<IMMDeviceEnumerator> All;
				if (FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), All.Place()))) Fail("Windows does not let the app listen.");
				else
					for (int Lost = 0; !bStop && Lost < 20;) // it begins again when somebody plugs in headphones or changes the settings of the device
					{
						if (Listen(*All.It)) Lost = 0;
						else if (++Lost < 20) std::this_thread::sleep_for(std::chrono::milliseconds(100));
						else if (Problem().empty()) Fail(bComputer ? "There is nothing on this computer that plays sound." : "There is no microphone.");
						if (!Problem().empty()) break;
					}
			}
			CoUninitialize();
		}

		std::string Problem() const
		{
			std::lock_guard<std::mutex> Hold(Lock);
			return Wrong;
		}

		std::atomic<bool> bStop{false};
		std::thread Thread;

	private:
		void Fail(const char* Why)
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Wrong = Why;
		}

		bool Usual(IMMDeviceEnumerator& All, TLent<IMMDevice>& Out, std::wstring& Name) const
		{
			LPWSTR Id = nullptr;
			if (FAILED(All.GetDefaultAudioEndpoint(bComputer ? eRender : eCapture, eConsole, &Out.It)) || FAILED(Out->GetId(&Id))) return false;
			Name = Id;
			CoTaskMemFree(Id);
			return true;
		}

		/** Listens to the device that the computer uses now, until it is another one. False if that did not even begin. */
		bool Listen(IMMDeviceEnumerator& All)
		{
			TLent<IMMDevice> Device;
			TLent<IAudioClient> Client;
			TLent<IAudioCaptureClient> Capture;
			std::wstring Name;
			if (!Usual(All, Device, Name)) return false;
			WAVEFORMATEX* Format = nullptr;
			HRESULT Went = Device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, Client.Place());
			if (SUCCEEDED(Went)) Went = Client->GetMixFormat(&Format);
			constexpr REFERENCE_TIME Room = 2'000'000; // a fifth of a second, in steps of 100 ns
			if (SUCCEEDED(Went)) Went = Client->Initialize(AUDCLNT_SHAREMODE_SHARED, bComputer ? AUDCLNT_STREAMFLAGS_LOOPBACK : 0, Room, 0, Format, nullptr);
			if (SUCCEEDED(Went)) Went = Client->GetService(__uuidof(IAudioCaptureClient), Capture.Place());
			if (SUCCEEDED(Went)) Went = Client->Start();
			unsigned Channels = 0, Rate = 0, Bits = 0;
			bool bFloat = false;
			if (Format)
			{
				Channels = Format->nChannels;
				Rate = Format->nSamplesPerSec;
				Bits = Format->wBitsPerSample;
				bFloat = Format->wFormatTag == WAVE_FORMAT_IEEE_FLOAT || (Format->wFormatTag == WAVE_FORMAT_EXTENSIBLE && reinterpret_cast<const WAVEFORMATEXTENSIBLE*>(Format)->SubFormat.Data1 == WAVE_FORMAT_IEEE_FLOAT);
				CoTaskMemFree(Format);
			}
			if (Went == E_ACCESSDENIED) Fail("The microphone is not allowed. In the settings of Windows, under Privacy & security > Microphone, let desktop apps use it.");
			if (FAILED(Went)) return false;
			if (!Channels || !Rate || (bFloat ? Bits != 32 : Bits != 16 && Bits != 32)) return Fail("The sound comes in a form that the app does not know."), true;

			using Clock = std::chrono::steady_clock;
			Clock::time_point Heard = Clock::now(), Checked = Heard;
			std::vector<float> Lot;
			while (!bStop)
			{
				std::this_thread::sleep_for(std::chrono::milliseconds(5));
				const Clock::time_point T = Clock::now();
				if (T - Checked > std::chrono::seconds(1))
				{
					Checked = T;
					TLent<IMMDevice> Other;
					std::wstring Its;
					if (!Usual(All, Other, Its) || Its != Name) break;
				}
				Lot.clear();
				UINT32 Waits = 0;
				while (SUCCEEDED(Went = Capture->GetNextPacketSize(&Waits)) && Waits)
				{
					BYTE* Data = nullptr;
					UINT32 Count = 0;
					DWORD Flags = 0;
					if (FAILED(Went = Capture->GetBuffer(&Data, &Count, &Flags, nullptr, nullptr))) break;
					for (UINT32 I = 0; I < Count; I++)
					{
						float Sum = 0;
						for (unsigned C = 0; C < Channels && !(Flags & AUDCLNT_BUFFERFLAGS_SILENT); C++) Sum += One(Data, size_t(I) * Channels + C, Bits, bFloat);
						Lot.push_back(Sum / float(Channels));
					}
					Capture->ReleaseBuffer(Count);
				}
				if (FAILED(Went)) break; // the device is gone, or plays in another form now
				if (!Lot.empty()) Heard = T;
				else if (bComputer && T - Heard > std::chrono::milliseconds(100)) // while nothing plays, nothing comes. That is silence too
				{
					Lot.assign(size_t(std::chrono::duration<double>(T - Heard).count() * Rate), 0.f);
					Heard = T;
				}
				if (!Lot.empty()) Take(Lot.data(), Lot.size(), Rate);
			}
			Client->Stop();
			return true;
		}

		static float One(const BYTE* Data, size_t At, unsigned Bits, bool bFloat)
		{
			if (Bits == 16)
			{
				int16_t V;
				std::memcpy(&V, Data + At * 2, 2);
				return float(V) / 32768.f;
			}
			int32_t Whole;
			float V;
			std::memcpy(&Whole, Data + At * 4, 4);
			std::memcpy(&V, Data + At * 4, 4);
			return bFloat ? V : float(Whole) / 2147483648.f;
		}

		const bool bComputer;
		const Taker Take;
		mutable std::mutex Lock; // guards Wrong
		std::string Wrong;
	};

	SoundIn::SoundIn(SoundFrom From, Taker Take) : Own(std::make_shared<Ear>(From, std::move(Take)))
	{
		Own->Thread = std::thread([Its = Own.get()] { Its->Run(); });
	}

	SoundIn::~SoundIn()
	{
		Own->bStop = true;
		Own->Thread.join();
	}

	std::string SoundIn::Problem() const { return Own->Problem(); }
}
