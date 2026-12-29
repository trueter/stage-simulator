#include "Sender.h"

#include "Engine/Engine.h"
#include "Modules/ModuleManager.h"
#include "SentrySettings.h"
#include "SentrySubsystem.h"
#include "SentryUser.h"
#include "SentryVariant.h"
#include "WithoutPlace.h"

IMPLEMENT_MODULE(FDefaultModuleImpl, StageReports);

namespace Stage::Sender
{
	static USentrySubsystem* Its() { return GEngine ? GEngine->GetEngineSubsystem<USentrySubsystem>() : nullptr; }

	bool Start(const FString& Address, const FString& Release, const FString& Environment)
	{
		USentrySubsystem* Sentry = Its();
		if (!Sentry) return false;
		if (Sentry->IsEnabled()) return true;
		// Every setting that decides what is sent stands here, also where it is what the plugin does anyway, so that a newer plugin changes nothing
		Sentry->InitializeWithSettings(FConfigureSettingsNativeDelegate::CreateLambda([&](USentrySettings* Set)
		{
			Set->Dsn = Address;
			Set->OverrideReleaseName = true;
			Set->Release = Release;
			Set->Environment = Environment;
			Set->Dist = PLATFORM_MAC ? TEXT("mac") : TEXT("windows");
			Set->Debug = false;
			Set->SendDefaultPii = false;
			Set->EnableAutoSessionTracking = false; // it would count every start of the app
			Set->EnableAutoLogAttachment = false;
			Set->AttachScreenshot = false;
			Set->AttachSessionReplay = false;
			Set->AttachGameState = false;
			Set->AttachGpuDump = false; // nobody knows yet what NVIDIA writes in there
			Set->EnableTracing = false;
			Set->EnableStructuredLogging = false;
			Set->EnableMetrics = false;
			Set->EnableAppNotRespondingTracking = false; // the app may stand still for seconds while it starts
			Set->EnableHangTracking = false;
			Set->MaxBreadcrumbs = 30;
			Set->AutomaticBreadcrumbs = FAutomaticBreadcrumbs();
			FAutomaticBreadcrumbsForLogs& Log = Set->AutomaticBreadcrumbsForLogs; // lines of the log can hold paths and addresses
			Log.bOnFatalLog = Log.bOnErrorLog = Log.bOnWarningLog = Log.bOnInfoLog = Log.bOnDebugLog = false;
			FTagsPromotion& Tags = Set->TagsPromotion; // they are the same in every copy of the app
			Tags.bPromoteBuildConfiguration = Tags.bPromoteTargetType = Tags.bPromoteEngineMode = Tags.bPromoteIsGame = Tags.bPromoteIsStandalone = Tags.bPromoteIsUnattended = Tags.bPromoteIsPromotedBuild = Tags.bPromoteEngineBranch = Tags.bPromoteEngineChangelist = false;
			if (PLATFORM_MAC) Set->BeforeSendHandler = UWithoutPlace::StaticClass(); // on Windows nothing of this is added, and in the middle of a crash less code is better
		}));
		if (!Sentry->IsEnabled()) return false;
		USentryUser* Nobody = NewObject<USentryUser>(); // otherwise Sentry makes a number for this computer and keeps it
		Nobody->Initialize();
		Nobody->SetId(TEXT("anonymous"));
		Sentry->SetUser(Nobody);
		return true;
	}

	void Stop()
	{
		if (USentrySubsystem* Sentry = Its()) Sentry->Close();
	}

	bool IsOn()
	{
		const USentrySubsystem* Sentry = Its();
		return Sentry && Sentry->IsEnabled();
	}

	void Tag(const FString& Name, const FString& Value)
	{
		if (USentrySubsystem* Sentry = Its(); !Sentry) return;
		else if (Value.IsEmpty()) Sentry->RemoveTag(Name);
		else Sentry->SetTag(Name, Value);
	}

	void Computer(const TMap<FString, FString>& About)
	{
		TMap<FString, FSentryVariant> All;
		for (const TPair<FString, FString>& One : About) All.Add(One.Key, FSentryVariant(One.Value));
		if (USentrySubsystem* Sentry = Its()) Sentry->SetContext(TEXT("computer"), All);
	}

	void Step(const FString& What)
	{
		if (USentrySubsystem* Sentry = Its()) Sentry->AddBreadcrumbWithParams(What, TEXT("stage"), TEXT("default"), {}, ESentryLevel::Info);
	}

	void Report(const FString& What)
	{
		if (USentrySubsystem* Sentry = Its()) Sentry->CaptureMessage(What, ESentryLevel::Error);
	}
}
