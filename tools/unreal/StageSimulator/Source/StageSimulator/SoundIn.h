// Lets sound into the app: what this computer plays, or a microphone. It only listens. Nothing is saved, and nothing leaves the computer.
// Mac/SoundIn.mm, Windows/SoundIn.cpp and Linux/SoundIn.cpp do it. Knows nothing about Unreal, so Tests/sound.cpp can check it without.
#pragma once

#include <cstddef>
#include <functional>
#include <memory>
#include <string>

#include "DemoScript.h"

namespace Stage
{
	/** Listens from its beginning to its end. It takes a moment until sound comes, and longer if somebody has to allow it first. */
	class SoundIn
	{
	public:
		/** Gets the next samples, one channel, as they come, on another thread. Rate: samples a second. */
		using Taker = std::function<void(const float* Samples, size_t Count, double Rate)>;

		SoundIn(SoundFrom From, Taker Take);
		/** Nobody is called any more after this. */
		~SoundIn();
		SoundIn(const SoundIn&) = delete;
		SoundIn& operator=(const SoundIn&) = delete;

		/** What went wrong, for people, or empty. Then no sound comes any more. */
		std::string Problem() const;

	private:
		struct Ear; // of this system
		std::shared_ptr<Ear> Own;
	};
}
