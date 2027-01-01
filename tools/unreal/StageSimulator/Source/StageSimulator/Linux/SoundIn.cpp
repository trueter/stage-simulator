// The sound of this computer or of a microphone, through PulseAudio or PipeWire, which answers to the same questions.
#include "../SoundIn.h"

#include <dlfcn.h>

#include <chrono>
#include <cstdint>
#include <mutex>
#include <thread>
#include <utility>

namespace Stage
{
	/** The simple part of PulseAudio's library. It is looked up while the app runs, so that the app starts without it too. As in pulse/simple.h, sample.h and def.h. */
	struct PulseCalls
	{
		struct Kind // pa_sample_spec
		{
			int Format;
			uint32_t Rate;
			uint8_t Channels;
		};
		struct Room // pa_buffer_attr
		{
			uint32_t Most, Target, Before, Least, Piece;
		};
		static constexpr int Float32 = 5, Record = 2, Refused = 6; // PA_SAMPLE_FLOAT32LE, PA_STREAM_RECORD, PA_ERR_CONNECTIONREFUSED
		static constexpr uint32_t Usual = uint32_t(-1);

		void* (*Open)(const char* Server, const char* Program, int Way, const char* Device, const char* About, const Kind*, const void* Map, const Room*, int* Error) = nullptr;
		int (*Read)(void*, void* Data, size_t Bytes, int* Error) = nullptr;
		void (*Close)(void*) = nullptr;

		bool Find()
		{
			void* const Library = dlopen("libpulse-simple.so.0", RTLD_NOW | RTLD_LOCAL);
			if (!Library) return false;
			Open = reinterpret_cast<decltype(Open)>(dlsym(Library, "pa_simple_new"));
			Read = reinterpret_cast<decltype(Read)>(dlsym(Library, "pa_simple_read"));
			Close = reinterpret_cast<decltype(Close)>(dlsym(Library, "pa_simple_free"));
			return Open && Read && Close;
		}
	};

	/** Everything happens on a thread of its own, which may outlive the SoundIn for a moment: reading waits until sound comes. */
	struct SoundIn::Ear
	{
		Ear(SoundFrom InFrom, Taker InTake) : bComputer(InFrom == SoundFrom::Computer), Take(std::move(InTake)) {}

		void Run()
		{
			if (!Calls.Find()) return Fail("The app needs the package libpulse0 to listen, which this Linux does not have.");
			for (int Lost = 0; Lost < 20 && !IsOver();) // it begins again when the loudspeaker or the microphone is gone
			{
				int Error = 0;
				if (Listen(Error)) Lost = 0;
				else if (++Lost < 20) std::this_thread::sleep_for(std::chrono::milliseconds(100));
				else if (Error == PulseCalls::Refused) Fail("Nothing here deals with sound: the app needs PulseAudio or PipeWire.");
				else Fail(bComputer ? "There is nothing on this computer that plays sound." : "There is no microphone.");
			}
		}

		/** Nobody is called any more after this. */
		void Stop()
		{
			std::lock_guard<std::mutex> Hold(Taking);
			bStop = true;
		}

		std::string Problem() const
		{
			std::lock_guard<std::mutex> Hold(Lock);
			return Wrong;
		}

	private:
		void Fail(const char* Why)
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Wrong = Why;
		}

		bool IsOver()
		{
			std::lock_guard<std::mutex> Hold(Taking);
			return bStop;
		}

		/** Listens until the device is gone. False if that did not even begin. */
		bool Listen(int& Error)
		{
			static constexpr uint32_t Rate = 48000, Piece = 480; // a hundredth of a second
			static constexpr PulseCalls::Kind Kind = {PulseCalls::Float32, Rate, 1}; // the server mixes and converts
			static constexpr PulseCalls::Room Room = {PulseCalls::Usual, PulseCalls::Usual, PulseCalls::Usual, PulseCalls::Usual, Piece * sizeof(float)};
			void* const Stream = Calls.Open(nullptr, "Stage Simulator", PulseCalls::Record, bComputer ? "@DEFAULT_MONITOR@" : "@DEFAULT_SOURCE@", "The lights listen", &Kind, nullptr, &Room, &Error);
			if (!Stream) return false;
			bool bAny = false;
			float Lot[Piece];
			while (Calls.Read(Stream, Lot, sizeof(Lot), &Error) >= 0)
			{
				bAny = true;
				std::lock_guard<std::mutex> Hold(Taking);
				if (bStop) break;
				Take(Lot, Piece, Rate);
			}
			Calls.Close(Stream);
			return bAny;
		}

		const bool bComputer;
		const Taker Take;
		PulseCalls Calls;
		std::mutex Taking; // guards bStop, and is held while Take runs
		bool bStop = false;
		mutable std::mutex Lock; // guards Wrong
		std::string Wrong;
	};

	SoundIn::SoundIn(SoundFrom From, Taker Take) : Own(std::make_shared<Ear>(From, std::move(Take)))
	{
		std::thread([Its = Own] { Its->Run(); }).detach();
	}

	SoundIn::~SoundIn() { Own->Stop(); }

	std::string SoundIn::Problem() const { return Own->Problem(); }
}
