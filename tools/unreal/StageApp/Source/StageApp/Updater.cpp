#include "Updater.h"

#if __has_include("Velopack.h")
#define STAGE_VELOPACK 1
#ifdef _WIN32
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
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif
#else
#include <dlfcn.h>
#endif
#include "Velopack.h"
#else
#define STAGE_VELOPACK 0
#endif

namespace Stage
{
	Updater::Status Updater::Now() const
	{
		std::lock_guard Hold(Lock);
		Status Out = Its;
		if (Out.At == Step::Loading) Out.Percent = Percent;
		return Out;
	}

#if STAGE_VELOPACK
	/** What it needs from the library, which is loaded when the app runs: so the app also runs without it. */
	struct Updater::Calls
	{
#define STAGE_CALLS(X) X(vpkc_new_source_github) X(vpkc_free_source) X(vpkc_new_update_manager) X(vpkc_new_update_manager_with_source) X(vpkc_free_update_manager) \
	X(vpkc_check_for_updates) X(vpkc_download_updates) X(vpkc_wait_exit_then_apply_updates) X(vpkc_free_update_info) X(vpkc_get_last_error) X(vpkc_app_set_auto_apply_on_startup) X(vpkc_app_run)
#define STAGE_CALL(Name) decltype(&::Name) Name = nullptr;
		STAGE_CALLS(STAGE_CALL)
#undef STAGE_CALL

		bool Load(const std::string& File)
		{
#ifdef _WIN32
			std::wstring Wide(size_t(MultiByteToWideChar(CP_UTF8, 0, File.data(), int(File.size()), nullptr, 0)), L'\0');
			MultiByteToWideChar(CP_UTF8, 0, File.data(), int(File.size()), Wide.data(), int(Wide.size()));
			const HMODULE Lib = LoadLibraryW(Wide.c_str());
#define STAGE_CALL(Name) Name = reinterpret_cast<decltype(Name)>(reinterpret_cast<void*>(GetProcAddress(Lib, #Name)));
#else
			void* const Lib = dlopen(File.c_str(), RTLD_NOW | RTLD_LOCAL);
#define STAGE_CALL(Name) Name = reinterpret_cast<decltype(Name)>(dlsym(Lib, #Name));
#endif
			if (!Lib) return false;
			STAGE_CALLS(STAGE_CALL)
#undef STAGE_CALL
#define STAGE_CALL(Name) && Name
			return true STAGE_CALLS(STAGE_CALL);
#undef STAGE_CALL
		}
	};

	Updater::Updater(const std::string& Library, const std::string& From, const Place* Where)
	{
		Do = new Calls;
		if (!Do->Load(Library))
		{
			Missing = "The library for updates is not there";
			return;
		}
		vpkc_locator_config_t Locator{};
		Place Mine;
		if (Where)
		{
			Mine = *Where;
			Locator = {Mine.Root.data(), Mine.Program.data(), Mine.Packages.data(), Mine.Manifest.data(), Mine.Binaries.data(), true};
		}
		else
		{
			Do->vpkc_app_set_auto_apply_on_startup(false); // only a person decides that
			Do->vpkc_app_run(nullptr);                     // clears away what an update has left
		}
		vpkc_update_options_t Options{false, nullptr, 10};
		vpkc_locator_config_t* const At = Where ? &Locator : nullptr;
		bool bGood = false;
		if (From.rfind("https://github.com/", 0) == 0)
		{
			Source = Do->vpkc_new_source_github(From.c_str(), nullptr, false);
			bGood = Source && Do->vpkc_new_update_manager_with_source(Source, &Options, At, &Manager);
		}
		else bGood = Do->vpkc_new_update_manager(From.c_str(), &Options, At, &Manager);
		if (bGood) return;
		Manager = nullptr;
		Missing = LastError(); // mostly: this app was not packed by Velopack
	}

	Updater::~Updater()
	{
		if (Thread.joinable()) Thread.join();
		if (Info) Do->vpkc_free_update_info(Info);
		if (Manager) Do->vpkc_free_update_manager(Manager);
		if (Source) Do->vpkc_free_source(Source);
		delete Do;
	}

	std::string Updater::LastError() const
	{
		char Text[1024] = {};
		Do->vpkc_get_last_error(Text, sizeof(Text) - 1);
		return Text[0] ? Text : "Velopack does not say why";
	}

	void Updater::Fail()
	{
		const std::string Why = LastError(); // of this thread
		std::lock_guard Hold(Lock);
		Its.At = Step::Failed;
		Its.Problem = Why;
	}

	void Updater::Run(Step During, void (Updater::*What)())
	{
		if (Thread.joinable()) Thread.join(); // it has finished, or At would say so
		{
			std::lock_guard Hold(Lock);
			Its.At = During;
			Its.Problem.clear();
		}
		Percent = 0;
		Thread = std::thread(What, this);
	}

	void Updater::Check()
	{
		const Step At = Now().At;
		if (Manager && At != Step::Checking && At != Step::Loading && At != Step::Loaded) Run(Step::Checking, &Updater::DoCheck);
	}

	void Updater::DoCheck()
	{
		if (Info) Do->vpkc_free_update_info(Info);
		Info = nullptr;
		const vpkc_update_check_t Answer = Do->vpkc_check_for_updates(Manager, &Info);
		if (Answer == UPDATE_ERROR) return Fail();
		std::lock_guard Hold(Lock);
		if (Answer != UPDATE_AVAILABLE || !Info || !Info->TargetFullRelease)
		{
			Its = Status();
			Its.At = Step::Newest;
			return;
		}
		Its.At = Step::Found;
		Its.Version = Info->TargetFullRelease->Version;
		Its.bOnlyChanges = Info->BaseRelease && Info->DeltasToTargetCount;
		Its.Bytes = Its.bOnlyChanges ? 0 : Info->TargetFullRelease->Size;
		if (Its.bOnlyChanges)
			for (size_t I = 0; I < Info->DeltasToTargetCount; I++) Its.Bytes += Info->DeltasToTarget[I]->Size;
	}

	void Updater::Load()
	{
		const Step At = Now().At;
		if (Info && (At == Step::Found || At == Step::Failed)) Run(Step::Loading, &Updater::DoLoad);
	}

	void Updater::DoLoad()
	{
		if (!Do->vpkc_download_updates(Manager, Info, [](void* Me, size_t Done) { static_cast<Updater*>(Me)->Percent = int(Done); }, this)) return Fail();
		std::lock_guard Hold(Lock);
		Its.At = Step::Loaded;
	}

	bool Updater::Replace(std::vector<std::string> Words)
	{
		if (Now().At != Step::Loaded) return false;
		std::vector<char*> Each;
		for (std::string& Word : Words) Each.push_back(Word.data());
		if (Do->vpkc_wait_exit_then_apply_updates(Manager, Info->TargetFullRelease, false, true, Each.data(), Each.size())) return true;
		Fail();
		return false;
	}
#else
	struct Updater::Calls {};
	Updater::Updater(const std::string&, const std::string&, const Place*) : Missing("This app was built without Velopack") {}
	Updater::~Updater() = default;
	void Updater::Check() {}
	void Updater::Load() {}
	bool Updater::Replace(std::vector<std::string>) { return false; }
#endif

	bool IsStartOfVelopack()
	{
#if STAGE_VELOPACK && defined(_WIN32)
		return std::wstring(GetCommandLineW()).find(L" --veloapp-") != std::wstring::npos;
#else
		return false;
#endif
	}
}
