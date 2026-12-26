// Replaces the app with a newer version, through the library of Velopack (velopack.ts fetches it). Knows nothing about Unreal, so Tests/updater.cpp checks it without.
// Only an app that Velopack has packed can be replaced. For any other, or without the library, IsThere() is false and nothing else does anything.
// It does nothing by itself: somebody has to call Check, then Load, then Replace.
#pragma once

#include <atomic>
#include <cstdint>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

struct vpkc_update_info_t; // of Velopack

namespace Stage
{
	class Updater
	{
	public:
		enum class Step { Nothing, Checking, Newest, Found, Loading, Loaded, Failed };
		struct Status
		{
			Step At = Step::Nothing;
			std::string Version;  // the newer one
			std::string Problem;
			uint64_t Bytes = 0;   // to load
			bool bOnlyChanges = false; // otherwise the whole app
			int Percent = 0;
		};
		/** Where an app is. For tests only: otherwise Velopack finds out by itself. */
		struct Place { std::string Root, Program, Packages, Manifest, Binaries; };

		/** From: a folder or an address with releases in it, or a repo on GitHub. All text is UTF-8. */
		Updater(const std::string& Library, const std::string& From, const Place* Where = nullptr);
		/** Waits for what runs. */
		~Updater();
		Updater(const Updater&) = delete;
		Updater& operator=(const Updater&) = delete;

		bool IsThere() const { return Manager != nullptr; }
		/** Why it is not there. */
		const std::string& WhyNot() const { return Missing; }
		Status Now() const;
		void Check();
		/** Loads what Check has found. The app goes on as it is. */
		void Load();
		/** Puts the new version in place as soon as the app has closed, and starts it with these words behind its name. The app has to close within a minute after this. */
		bool Replace(std::vector<std::string> Words = {});

	private:
		struct Calls;
		void Run(Step During, void (Updater::*Do)());
		void DoCheck();
		void DoLoad();
		void Fail();
		std::string LastError() const;

		Calls* Do = nullptr;
		void* Manager = nullptr;
		void* Source = nullptr;
		::vpkc_update_info_t* Info = nullptr;
		std::string Missing;
		mutable std::mutex Lock;
		Status Its;
		std::atomic<int> Percent{0};
		std::thread Thread;
	};

	/** Velopack starts the app once for a moment while it replaces it, on Windows only. True: that is what this start is for, and the app has to close at once. */
	bool IsStartOfVelopack();
}
