#include "StageControl.h"

#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/FileManager.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "ImageCore.h"
#include "ImageUtils.h"
#include "Input/Events.h"
#include "InputCoreTypes.h"
#include "LessMotion.h"
#include "Misc/Base64.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Plan/PlanMode.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "SControlBox.h"
#include "SRestartBox.h"
#include "StageCamera.h"
#include "StageAnimals.h"
#include "StageCrowd.h"
#include "StageData.h"
#include "StageDrums.h"
#include "StageFire.h"
#include "StageFlight.h"
#include "StageGuide.h"
#include "StageLaser.h"
#include "StageLyrics.h"
#include "StageOpening.h"
#include "StageOverlay.h"
#include "StagePlace.h"
#include "StageShow.h"
#include "StageSky.h"
#include "StageTent.h"
#include "StageUpdate.h"
#include "StageUsage.h"
#include "StageWorms.h"
#include "UnrealClient.h"
#include "Widgets/SViewport.h"
#include "WindowSight.h"

static constexpr double Settle = 1.5, LongestSettle = 20, GiveUp = 10; // seconds: bounced light and smoothing need some frames after a change
static constexpr double HighUp = 6000; // centimetres. Whoever wants to stand higher than that wants to see the city
static constexpr double Opens = 15; // seconds after the start in which the window comes up, which Slate takes for a touch
static constexpr double RecallAfter = 1, RecallAtLast = 4; // seconds after the start: the settings, and what stops the picture
static constexpr int32 OverAll = 20; // plan mode has 10
static constexpr int32 LongestWords = 160;
static constexpr int32 WidestPicture = 1600, PictureQuality = 85;

/** Where tools/mcp/app.ts looks for control.json. */
static FString ControlFolder()
{
#if PLATFORM_MAC
	return FString(FPlatformProcess::UserHomeDir()) / TEXT("Library/Application Support/Stage Simulator");
#elif PLATFORM_LINUX
	return FString(FPlatformProcess::UserHomeDir()) / TEXT(".local/state/Stage Simulator");
#else
	return FPlatformMisc::GetEnvironmentVariable(TEXT("LOCALAPPDATA")) / TEXT("Stage Simulator");
#endif
}

/** What agents call the numbers of the laser, in the order of ELaserPart. */
static const TCHAR* const LaserWords[AStageLaser::Parts] = {TEXT("beams"), TEXT("spread"), TEXT("tilt"), TEXT("rotation"), TEXT("speed"), TEXT("brightness")};
/** And the light settings, in the order of ELightPart and ELightPlace. Only the sign has directions. */
static const TCHAR* const LookWords[FLightLook::Parts] = {TEXT("brightness"), TEXT("speed"), TEXT("wireSpeed"), TEXT("inTurn"), TEXT("signSpeed")};
static const TCHAR* const LookPlaces[FLightLook::Places] = {TEXT("flowers"), TEXT("pyramids"), TEXT("logo"), TEXT("edge")};
static const TCHAR* const LookWays[FLightLook::Places] = {nullptr, nullptr, TEXT("logoClockwise"), TEXT("edgeClockwise")};

/** What shows alone, in the order of Stage::LightCheck::Alone. */
static const TCHAR* const SoundWords[] = {TEXT("nothing"), TEXT("computer"), TEXT("microphone"), TEXT("test beat")}; // in the order of SoundFrom
/** Which one of these names is meant. */
template <int32 Count>
static bool NumberOf(const FString& Wanted, const char* const (&Names)[Count], int32& Out)
{
	for (int32 I = 0; I < Count; I++)
	{
		if (!Wanted.Equals(FString(Names[I]), ESearchCase::IgnoreCase)) continue;
		Out = I;
		return true;
	}
	return false;
}
static const TCHAR* const AloneWords[] = {TEXT("nothing"), TEXT("light"), TEXT("group")};

static const TCHAR* const NoLiveHere = TEXT("Nobody can play the lights of this stage live. Go back to Why Not first, see go_to_stage");

/** What to say when a part of the app is not there. What: "has no laser". */
static FString NotHere(const TCHAR* What)
{
	if (const FStagePlace* Here = FStagePlace::Here()) return FString::Printf(TEXT("At the stage %s the app %s. Go back to Why Not first, see go_to_stage"), *Here->Name, What);
	return FString::Printf(TEXT("The app %s. Its window says why"), What);
}

/** What goes on when another stage comes, because this ends with the old one: whose turn it is, whether agents may get in, and what is still to be asked again after a restart. */
struct FCarried
{
	bool bIs = false, bIn = false, bRecallLate = false;
	double LastHand = 0;
	Stage::ControlTurn Turn;
	Stage::RestartAsk Restart;
	TArray<TSharedPtr<FJsonValue>> Recalled;
};
static FCarried Carried;

void FStageControl::GuideStatus(FJsonObject& Out) const
{
	const SStageGuide& Its = Overlay->Guiding();
	if (!Its.IsOn()) return;
	const TSharedRef<FJsonObject> One = MakeShared<FJsonObject>();
	One->SetNumberField(TEXT("step"), Its.Now() + 1);
	One->SetStringField(TEXT("title"), Stage::GuideSteps[Its.Now()].Title);
	One->SetBoolField(TEXT("tried"), Its.HasTried());
	Out.SetObjectField(TEXT("guide"), One);
}

/** Centimetres with z up to metres with y up, as everywhere in the repo. */
static TArray<TSharedPtr<FJsonValue>> Metres(const FVector& P)
{
	TArray<TSharedPtr<FJsonValue>> Out;
	for (const double V : {P.X, P.Z, P.Y}) Out.Add(MakeShared<FJsonValueNumber>(FMath::RoundToDouble(V) / 100));
	return Out;
}

static bool ReadPlace(const FJsonObject& Ask, const TCHAR* Name, FVector& Out)
{
	const TArray<TSharedPtr<FJsonValue>>* P = nullptr;
	double X = 0, Y = 0, Z = 0;
	if (!Ask.TryGetArrayField(Name, P) || P->Num() != 3 || !(*P)[0]->TryGetNumber(X) || !(*P)[1]->TryGetNumber(Y) || !(*P)[2]->TryGetNumber(Z)) return false;
	Out = FVector(X, Z, Y) * 100;
	return !Out.ContainsNaN();
}

FStageControl::FStageControl(const FStageData& InData, AStageCamera* InCamera, AStageShow* InShow, AStageSky* InSky, AStageLaser* InLaser, AStageTent* InTent, AStageCrowd* InCrowd, AStageAnimals* InAnimals, AStageFlight* InFlight, AStageWorms* InWorms, AStageFire* InFire, AStageLyrics* InLyrics, AStageOpening* InOpening, AStageDrums* InDrums, const TSharedRef<SStageOverlay>& InOverlay, const TSharedPtr<FPlanMode>& InPlan, const TSharedRef<FStageUpdate>& InUpdate, const TSharedRef<FStageUsage>& InUsage)
	: Data(InData), Camera(InCamera), Show(InShow), Sky(InSky), Laser(InLaser), Tent(InTent), Crowd(InCrowd), Animals(InAnimals), Flight(InFlight), Worms(InWorms), Fire(InFire), Lyrics(InLyrics), Opening(InOpening), Drums(InDrums), Overlay(InOverlay), Plan(InPlan), Update(InUpdate), Usage(InUsage)
{
	On(TEXT("status"), nullptr, [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		TurnStatus(Ask, Out);
		return Status(Out);
	});
	On(TEXT("camera"), TEXT("Moving the camera"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		FStageView View;
		FString Wrong;
		if (!ViewOf(Ask, View, Wrong)) return Wrong.IsEmpty() ? FString(TEXT("Name a view, or a place to stand and one to look at")) : Wrong;
		ToStage();
		bool bAtOnce = false;
		Ask.TryGetBoolField(TEXT("atOnce"), bAtOnce);
		Overlay->LookFrom(View, bAtOnce);
		return FString();
	});
	On(TEXT("demo"), TEXT("Choosing a light demo"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		FString Wanted;
		if (!Ask.TryGetStringField(TEXT("name"), Wanted) || !Show.IsValid()) return FString(TEXT("Name a light demo"));
		if (Wanted.Equals(TEXT("off"), ESearchCase::IgnoreCase))
		{
			ToStage();
			Overlay->PlayDemo(-1);
			return FString();
		}
		const int32 Found = Show->Demos().IndexOfByPredicate([&Wanted](const FText& Name) { return Name.ToString().Equals(Wanted, ESearchCase::IgnoreCase); });
		if (Found == INDEX_NONE) return FString::Printf(TEXT("There is no light demo \"%s\". The status lists them"), *Wanted);
		ToStage();
		Overlay->PlayDemo(Found);
		return FString();
	});
	On(TEXT("colours"), TEXT("Colouring lights"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		const TArray<TSharedPtr<FJsonValue>>* Runs = nullptr;
		int32 Size = 0;
		bool bKeep = true;
		if (!Show.IsValid() || !Ask.TryGetArrayField(TEXT("runs"), Runs) || !Ask.TryGetNumberField(TEXT("size"), Size)) return FString(TEXT("The colours are missing"));
		if (!FStagePlace::IsHome()) return FString(TEXT("Agents can colour only the lights of Why Not. Go back there first, see go_to_stage"));
		if (Size != Data.Size) return FString::Printf(TEXT("The app has %d light channels and the light list %d, so one of them is older. Build the app again"), Data.Size, Size);
		Ask.TryGetBoolField(TEXT("keep"), bKeep);
		std::vector<uint8_t> Frame = bKeep ? Show->Unchecked() : std::vector<uint8_t>();
		Frame.resize(size_t(Size), 0);
		for (const TSharedPtr<FJsonValue>& One : *Runs) // [first channel, how many pixels, red, green, blue]
		{
			const TArray<TSharedPtr<FJsonValue>>* R = nullptr;
			double V[5] = {};
			bool bGood = One->TryGetArray(R) && R->Num() == 5;
			for (int32 I = 0; bGood && I < 5; I++) bGood = (*R)[I]->TryGetNumber(V[I]) && V[I] >= 0 && V[I] <= (I < 2 ? Size : 255);
			if (!bGood || V[0] + V[1] * 3 > Size) return FString(TEXT("A colour is outside the lights of this stage"));
			for (int32 I = 0; I < int32(V[1]); I++)
				for (int32 C = 0; C < 3; C++) Frame[size_t(V[0]) + I * 3 + C] = uint8_t(V[2 + C]);
		}
		ToStage();
		Overlay->GoOn();
		Show->Paint(Frame);
		return FString();
	});
	On(TEXT("sky"), TEXT("Changing the time of day"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Sky.IsValid() || Sky->Moments().IsEmpty()) return NotHere(TEXT("has no sky"));
		FString Name;
		double Hour = 0, Share = 0;
		const bool bHour = Ask.TryGetNumberField(TEXT("hour"), Hour);
		if (Ask.TryGetStringField(TEXT("moment"), Name))
		{
			const AStageSky::FMoment* Found = Sky->Moments().FindByPredicate([&Name](const AStageSky::FMoment& M) { return M.Name.ToString().Equals(Name, ESearchCase::IgnoreCase); });
			if (!Found) return FString::Printf(TEXT("There is no moment \"%s\". The status lists them"), *Name);
			Sky->SetHour(Found->Hour);
		}
		else if (bHour) Sky->SetHour(Hour);
		if (Ask.TryGetNumberField(TEXT("clouds"), Share)) Sky->SetClouds(float(Share));
		if (Ask.TryGetNumberField(TEXT("haze"), Share)) Sky->SetHaze(float(Share));
		ToStage();
		Overlay->ChangeTime();
		SkyStatus(Out);
		return FString();
	});
	On(TEXT("laser"), TEXT("Changing the laser"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Laser.IsValid() || !Laser->IsThere()) return NotHere(TEXT("has no laser"));
		FString Pattern, Colour;
		int32 NextPattern = Laser->Pattern(), NextColour = Laser->Colour();
		if (Ask.TryGetStringField(TEXT("pattern"), Pattern))
		{
			NextPattern = Laser->Patterns().IndexOfByPredicate([&Pattern](const FText& Name) { return Name.ToString().Equals(Pattern, ESearchCase::IgnoreCase); });
			if (NextPattern == INDEX_NONE) return FString::Printf(TEXT("The laser has no pattern \"%s\". The status lists them"), *Pattern);
		}
		if (Ask.TryGetStringField(TEXT("colour"), Colour))
		{
			NextColour = Laser->Colours().IndexOfByPredicate([&Colour](const AStageLaser::FColour& One) { return One.Name.ToString().Equals(Colour, ESearchCase::IgnoreCase); });
			if (NextColour == INDEX_NONE) return FString::Printf(TEXT("The laser has no colour \"%s\". The status lists them"), *Colour);
		}
		if (!Pattern.IsEmpty()) Laser->SetPattern(NextPattern); // only then, because it takes the laser from the demo flight
		if (!Colour.IsEmpty()) Laser->SetColour(NextColour);
		for (int32 I = 0; I < AStageLaser::Parts; I++)
		{
			double Value = 0;
			if (Ask.TryGetNumberField(LaserWords[I], Value)) Laser->Set(ELaserPart(I), Value);
		}
		if (bool bFollows = false; Ask.TryGetBoolField(TEXT("follow"), bFollows)) Laser->Follow(bFollows);
		bool bOn = Laser->IsOn();
		Ask.TryGetBoolField(TEXT("on"), bOn);
		Laser->TurnOn(bOn);
		ToStage();
		Overlay->GoOn();
		LaserStatus(Out);
		return FString();
	});
	On(TEXT("tent"), TEXT("Changing the video on the tent"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Tent.IsValid() || !Tent->IsThere()) return NotHere(TEXT("has no video on the tent"));
		double Bright = 0;
		if (!Ask.TryGetNumberField(TEXT("brightness"), Bright)) return FString(TEXT("Say how bright the video is to be"));
		Tent->SetBright(Bright);
		ToStage();
		Overlay->GoOn();
		TentStatus(Out);
		return FString();
	});
	On(TEXT("looks"), TEXT("Changing the light settings"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Show.IsValid() || !Show->Look().IsThere()) return NotHere(TEXT("has no light settings"));
		FLightLook& Look = Show->Look();
		int32 Next[FLightLook::Places];
		for (int32 I = 0; I < FLightLook::Places; I++)
		{
			FString Wanted;
			Next[I] = INDEX_NONE;
			if (!Ask.TryGetStringField(LookPlaces[I], Wanted)) continue;
			if (!Look.Has(ELightPlace(I))) return FString::Printf(TEXT("This stage has no lights that \"%s\" is about. The status names those that it has"), LookPlaces[I]);
			const TArray<FText>& Patterns = Look.Patterns(ELightPlace(I));
			Next[I] = Patterns.IndexOfByPredicate([&Wanted](const FText& Name) { return Name.ToString().Equals(Wanted, ESearchCase::IgnoreCase); });
			if (Next[I] == INDEX_NONE) return FString::Printf(TEXT("There is no pattern \"%s\" for that. The status lists them"), *Wanted);
		}
		const uint32 Before = Look.Picks();
		for (int32 I = 0; I < FLightLook::Places; I++)
		{
			bool bClockwise = false;
			if (Next[I] != INDEX_NONE) Look.SetPattern(ELightPlace(I), Next[I]);
			if (LookWays[I] && Ask.TryGetBoolField(LookWays[I], bClockwise)) Look.SetClockwise(ELightPlace(I), bClockwise);
		}
		if (Look.Picks() != Before && Flight.IsValid()) Flight->Stop(); // it would end by itself, but only after this answer
		for (int32 I = 0; I < FLightLook::Parts; I++)
		{
			double Value = 0;
			if (Ask.TryGetNumberField(LookWords[I], Value)) Look.Set(ELightPart(I), Value);
		}
		int32 Flashes = 0;
		if (Ask.TryGetNumberField(TEXT("flashes"), Flashes)) Look.PickFlashes(Flashes);
		ToStage();
		Overlay->GoOn();
		LooksStatus(Out);
		return FString();
	});
	On(TEXT("theme"), TEXT("Changing the theme"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Show.IsValid() || Show->Look().Themes().IsEmpty()) return NotHere(TEXT("has no themes"));
		FString Wanted;
		if (!Ask.TryGetStringField(TEXT("name"), Wanted)) return FString(TEXT("Name a theme"));
		const int32 Found = Show->Look().Themes().IndexOfByPredicate([&Wanted](const FStageTheme& One) { return One.Name.ToString().Equals(Wanted, ESearchCase::IgnoreCase); });
		if (Found == INDEX_NONE) return FString::Printf(TEXT("There is no theme \"%s\". The status lists them"), *Wanted);
		Show->Look().Wear(Found);
		ToStage();
		Overlay->GoOn();
		ThemeStatus(Out);
		return FString();
	});
	On(TEXT("live"), TEXT("Playing the lights live"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Show.IsValid() || !Show->Look().IsThere()) return NotHere(TEXT("cannot be played live"));
		if (!Show->HasLive()) return FString(NoLiveHere);
		const FLivePlan& Buttons = Show->Look().Live();
		FString Missing;
		/** The number of a button that is asked for by its name, or -1. */
		const auto Find = [&Ask, &Missing](const TCHAR* Word, const TArray<FLivePlan::FEntry>& Among)
		{
			FString Wanted;
			if (!Ask.TryGetStringField(Word, Wanted)) return int32(INDEX_NONE);
			const int32 Found = Among.IndexOfByPredicate([&Wanted](const FLivePlan::FEntry& One) { return One.Name.ToString().Equals(Wanted, ESearchCase::IgnoreCase); });
			if (Found == INDEX_NONE) Missing = FString::Printf(TEXT("There is no %s \"%s\" for playing live. The status lists them"), Word, *Wanted);
			return Found;
		};
		int32 Level = Find(TEXT("level"), Buttons.Levels), Look = INDEX_NONE;
		const int32 Moment = Find(TEXT("moment"), Buttons.Moments), Accent = Find(TEXT("accent"), Buttons.Accents), Mood = Find(TEXT("colours"), Buttons.Moods);
		if (FString Wanted; Missing.IsEmpty() && Ask.TryGetStringField(TEXT("look"), Wanted))
		{
			for (int32 L = 0; L < Buttons.Levels.Num() && Look == INDEX_NONE; L++)
			{
				if (Level != INDEX_NONE && L != Level) continue;
				Look = Buttons.Levels[L].Looks.IndexOfByPredicate([&Wanted](const FText& Name) { return Name.ToString().Equals(Wanted, ESearchCase::IgnoreCase); });
				if (Look != INDEX_NONE) Level = L; // a look belongs to its level
			}
			if (Look == INDEX_NONE) Missing = FString::Printf(TEXT("There is no look \"%s\" on that level. The status lists them"), *Wanted);
		}
		int32 Source = INDEX_NONE;
		if (FString Wanted; Ask.TryGetStringField(TEXT("listen"), Wanted))
		{
			for (int32 I = 0; I < UE_ARRAY_COUNT(SoundWords); I++)
				if (Wanted == SoundWords[I]) Source = I;
			if (Source == INDEX_NONE) Missing = TEXT("The app can listen to the computer, the microphone, the test beat or nothing");
		}
		if (!Missing.IsEmpty()) return Missing;

		using Stage::Press;
		double Number = 0;
		bool bIt = false;
		ToStage();
		Overlay->GoOn();
		if (Source != INDEX_NONE) Show->Listen(Stage::SoundFrom(Source));
		if (Ask.TryGetBoolField(TEXT("link"), bIt)) Show->UseLink(bIt);
		if (Ask.TryGetBoolField(TEXT("debug"), bIt)) Show->bDebugs = bIt;
		if (Ask.TryGetNumberField(TEXT("tempo"), Number)) Show->Press(Press::Bpm, Number);
		if (Ask.TryGetNumberField(TEXT("times"), Number)) Show->Press(Press::Times, Number);
		if (Ask.TryGetBoolField(TEXT("tap"), bIt) && bIt) Show->Press(Press::Tap);
		if (Ask.TryGetBoolField(TEXT("changeLooks"), bIt)) Show->Press(Press::Auto, bIt);
		if (Level != INDEX_NONE) Show->Press(Press::Level, Level);
		if (Look != INDEX_NONE) Show->Press(Press::Look, Look);
		if (Mood != INDEX_NONE) Show->Press(Press::Mood, Mood);
		if (Moment != INDEX_NONE) Show->Press(Press::Moment, Moment);
		if (Ask.TryGetBoolField(TEXT("safe"), bIt)) Show->Press(Press::Safe, bIt);
		if (Ask.TryGetBoolField(TEXT("build"), bIt)) Show->Press(Press::Build, bIt);
		if (Ask.TryGetBoolField(TEXT("drop"), bIt) && bIt) Show->Press(Press::Drop);
		if (Accent != INDEX_NONE) Show->Press(Press::Accent, Accent);
		if (Ask.TryGetBoolField(TEXT("blackout"), bIt)) 
		{
			Show->Press(Press::Blackout, bIt);
			DarkBy = bIt ? WhoAsks(Ask) : std::string(); // Tick ends it when the agent is gone
		}
		if (Ask.TryGetBoolField(TEXT("follow"), bIt)) Show->Press(Press::Follow, bIt);
		if (Ask.TryGetBoolField(TEXT("play"), bIt))
		{
			if (!bIt) Show->Run(Stage::Runner::Demo);
			else if (!Show->IsPlayedLive()) Show->Run(Stage::Runner::Live);
		}
		if (Show->IsPlayedLive() && Flight.IsValid()) Flight->Stop(); // it would end by itself, but only after this answer
		LiveStatus(Out);
		return FString();
	});
	On(TEXT("runs"), TEXT("Changing who runs the lights"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Show.IsValid()) return FString(TEXT("The stage could not be loaded. The window says why"));
		FString Wanted;
		int32 Who = INDEX_NONE;
		bool bIt = false;
		if (Ask.TryGetStringField(TEXT("runner"), Wanted) && !NumberOf(Wanted, Stage::RunnerNames, Who)) return FString(TEXT("Live, Autopilot, Demo or MadMapper can run the lights"));
		if (!Show->HasLive() && (Who == int32(Stage::Runner::Live) || Who == int32(Stage::Runner::Autopilot))) return FString(NoLiveHere);
		ToStage();
		Overlay->GoOn();
		if (Ask.TryGetBoolField(TEXT("letDataTake"), bIt)) Show->LetTake(bIt);
		if (Ask.TryGetBoolField(TEXT("takeBack"), bIt) && bIt) Show->TakeBack();
		if (Who != INDEX_NONE && Stage::Runner(Who) != Show->Runs().Now()) Show->Run(Stage::Runner(Who));
		if (Show->Runs().Now() != Stage::Runner::Demo && Flight.IsValid()) Flight->Stop(); // it would end by itself, but only after this answer
		RunsStatus(Out);
		return FString();
	});
	On(TEXT("mode"), TEXT("Going to another mode"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		FString Wanted;
		int32 Mode = INDEX_NONE, Tab = INDEX_NONE;
		bool bPanel = true, bIncoming = true, bAll = true;
		if (Ask.TryGetStringField(TEXT("mode"), Wanted) && !NumberOf(Wanted, Stage::ModeNames, Mode)) return FString(TEXT("The modes are Stage, Planning and DMX"));
		if (Ask.TryGetStringField(TEXT("tab"), Wanted) && !NumberOf(Wanted, Stage::TabNames, Tab)) return FString(TEXT("The tabs of the stage are Lights and Scene. The list of views opens with \"views\""));
		if (Tab != INDEX_NONE && Mode > 0) return FString(TEXT("Only the mode Stage has tabs"));
		if (Ask.TryGetBoolField(TEXT("incoming"), bIncoming)) Overlay->ShowIncoming(bIncoming);
		if (Mode == int32(Stage::Mode::Planning))
		{
			if (!Plan || !Plan->Drawing()) return NotHere(TEXT("has no measured drawing"));
			Plan->SetOpen(true);
			Plan->SetBare(false); // also when it was open: a mode that is asked for shows everything
		}
		else if (Mode != INDEX_NONE || Tab != INDEX_NONE || Ask.HasField(TEXT("panel"))) // the rest leaves the window in its mode
		{
			ToStage();
			if (Mode != INDEX_NONE) Overlay->SetMode(Stage::Mode(Mode));
			if (Tab != INDEX_NONE) Overlay->ShowTab(Stage::Tab(Tab));
			if (Ask.TryGetBoolField(TEXT("panel"), bPanel))
			{
				if (!bPanel) Overlay->ClosePanel();
				else if (Tab == INDEX_NONE && Overlay->ModeNow() == Stage::Mode::Stage) Overlay->ShowTab(Overlay->TabNow());
			}
		}
		if (bool bViews = false, bHelp = false; Ask.TryGetBoolField(TEXT("views"), bViews) || Ask.HasField(TEXT("help")))
		{
			if (Plan && Plan->IsWanted()) return FString(TEXT("Planning has neither the list of views nor this help. Go to Stage or DMX first"));
			if (Ask.HasField(TEXT("views"))) Overlay->ShowViews(bViews);
			if (Ask.TryGetBoolField(TEXT("help"), bHelp)) Overlay->ShowHelp(bHelp);
		}
		if (Ask.TryGetBoolField(TEXT("interface"), bAll)) // last, because a tab brings it back
		{
			if (Plan && Plan->IsWanted()) Plan->SetBare(!bAll);
			else Overlay->SetBare(!bAll);
		}
		ModeStatus(Out);
		return FString();
	});
	On(TEXT("people"), TEXT("Changing how many people are out"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Crowd.IsValid() || !Crowd->IsThere()) return NotHere(TEXT("has no people"));
		double Share = 0;
		if (!Ask.TryGetNumberField(TEXT("share"), Share)) return FString(TEXT("Say how many people are to be out"));
		Crowd->SetShare(float(Share));
		ToStage();
		Overlay->GoOn();
		CrowdStatus(Out);
		return FString();
	});
	On(TEXT("animals"), TEXT("Changing how many animals are out"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Animals.IsValid() || !Animals->IsThere()) return NotHere(TEXT("has no animals"));
		double Share = 0;
		if (!Ask.TryGetNumberField(TEXT("share"), Share)) return FString(TEXT("Say how many animals are to be out"));
		Animals->SetShare(float(Share));
		ToStage();
		Overlay->GoOn();
		AnimalsStatus(Out);
		return FString();
	});
	On(TEXT("flight"), TEXT("Running the demo flight"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Flight.IsValid() || !Flight->IsThere()) return NotHere(TEXT("has no demo flight"));
		bool bIt = false;
		int32 Part = 0;
		double Second = 0;
		const bool bPart = Ask.TryGetNumberField(TEXT("part"), Part);
		if (bPart && (Part < 1 || Part > Flight->Parts())) return FString::Printf(TEXT("The demo flight has the parts 1 to %d"), Flight->Parts());
		ToStage();
		Overlay->ClearView();
		if (Ask.TryGetBoolField(TEXT("play"), bIt)) bIt ? Flight->Play() : Flight->Stop();
		if (bPart) Flight->GoToPart(Part - 1);
		if (Ask.TryGetNumberField(TEXT("second"), Second)) Flight->Seek(Second);
		if (Ask.TryGetBoolField(TEXT("still"), bIt)) Flight->Pause(bIt);
		if (Ask.TryGetBoolField(TEXT("follow"), bIt)) Flight->Follow(bIt);
		FlightStatus(Out);
		return FString();
	});
	On(TEXT("dune"), TEXT("Playing Dune"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Worms.IsValid() || !Worms->IsThere()) return NotHere(TEXT("has no sandworms"));
		bool bPlay = false;
		double Second = 0;
		const bool bTo = Ask.TryGetNumberField(TEXT("second"), Second), bSays = Ask.TryGetBoolField(TEXT("play"), bPlay);
		if (bTo && !(bSays ? bPlay : Worms->IsOn())) return FString(TEXT("The sandworms are not there. Say play as well"));
		ToStage();
		Overlay->ClearView();
		if (bSays) bPlay ? Worms->Play() : Worms->Stop();
		if (bTo) Worms->Seek(Second);
		DuneStatus(Out);
		return FString();
	});
	On(TEXT("place"), TEXT("Going to another stage"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		FString Wanted;
		if (!Ask.TryGetStringField(TEXT("name"), Wanted)) return FString(TEXT("Name a stage"));
		const FStagePlace* To = FStagePlace::Find(Wanted);
		if (!To && !Wanted.Equals(TEXT("Why Not"), ESearchCase::IgnoreCase)) return FString::Printf(TEXT("There is no stage \"%s\". The status lists them"), *Wanted);
		ToStage();
		Overlay->GoOn();
		FStagePlace::Go(To);
		PlaceStatus(Out);
		return FString();
	});
	On(TEXT("drum"), TEXT("Playing the drums"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Drums.IsValid() || Drums->Num() == 0) return FString(TEXT("This stage has no drums. The prayer grove has, see go_to_stage"));
		int32 Number = 0;
		if (!Ask.TryGetNumberField(TEXT("number"), Number) || Number < 1 || Number > Drums->Num()) return FString::Printf(TEXT("The drums have the numbers 1 to %d"), Drums->Num());
		ToStage();
		Overlay->GoOn();
		Drums->Hit(Number - 1);
		PlaceStatus(Out);
		return FString();
	});
	On(TEXT("opening"), TEXT("Playing the opening"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		if (!Opening.IsValid() || !FStagePlace::IsHome()) return NotHere(TEXT("has no opening"));
		bool bPlay = true, bFirst = true;
		Ask.TryGetBoolField(TEXT("play"), bPlay);
		Ask.TryGetBoolField(TEXT("arrive"), bFirst);
		if (!bPlay)
		{
			Opening->End();
			return FString();
		}
		ToStage();
		Overlay->ClearView();
		return Opening->Play(bFirst);
	});
	On(TEXT("developer"), TEXT("Changing developer mode"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		bool bIt = false;
		if (Ask.TryGetBoolField(TEXT("startOver"), bIt) && bIt)
		{
			ToStage();
			Overlay->StartOver();
		}
		if (Ask.TryGetBoolField(TEXT("on"), bIt)) Overlay->BeDeveloper(bIt);
		Out.SetBoolField(TEXT("developerMode"), SDevBar::IsOn());
		Out.SetStringField(TEXT("build"), SDevBar::ThisBuild());
		return FString();
	});
	On(TEXT("guide"), TEXT("Showing the guide"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		bool bIt = true;
		int32 Step = 1;
		Ask.TryGetBoolField(TEXT("show"), bIt);
		if (Ask.TryGetNumberField(TEXT("step"), Step) && (Step < 1 || Step > Stage::GuideCount)) return FString::Printf(TEXT("The guide has the steps 1 to %d"), Stage::GuideCount);
		if (bIt && !FStagePlace::IsHome()) return NotHere(TEXT("has no guide"));
		if (bIt)
		{
			ToStage();
			Overlay->ShowGuide(Step - 1);
		}
		else
		{
			Overlay->Guiding().End(false); // the person has not seen it
			SStageGuide::Rest(true);
		}
		GuideStatus(Out);
		return FString();
	});
	On(TEXT("fire"), TEXT("Lighting or putting out a fire"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Fire.IsValid() || !Fire->IsThere()) return NotHere(TEXT("has no fire"));
		bool bIt = false;
		if (Ask.TryGetBoolField(TEXT("symbols"), bIt)) Fire->ShowSky(bIt);
		if (Ask.TryGetBoolField(TEXT("heart"), bIt)) Fire->ShowHeart(bIt);
		ToStage();
		Overlay->GoOn();
		FireStatus(Out);
		return FString();
	});
	On(TEXT("lyrics"), TEXT("Writing with fire in the sky"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Lyrics.IsValid() || !AStageLyrics::IsHere()) return TEXT("There are no lyrics here. ") + AStageLyrics::WhyNotHere();
		if (!Fire.IsValid() || !Fire->IsThere()) return NotHere(TEXT("has no fire"));
		bool bIt = false;
		double Seconds = 0;
		FString Words;
		if (Ask.TryGetBoolField(TEXT("on"), bIt)) Lyrics->Turn(bIt);
		if (Ask.TryGetNumberField(TEXT("later"), Seconds))
		{
			if (!Lyrics->Song().HasSong()) return FString(TEXT("There is no song whose words could come later. Turn the lyrics on while Spotify plays, and try again after two seconds"));
			Lyrics->MakeLater(Seconds);
		}
		if (Ask.TryGetStringField(TEXT("say"), Words))
		{
			Seconds = 8;
			Ask.TryGetNumberField(TEXT("seconds"), Seconds);
			ToStage();
			Overlay->GoOn();
			Lyrics->Say(Words, Seconds);
		}
		LyricsStatus(Out);
		return FString();
	});
	On(TEXT("saved"), TEXT("Chapters from rekordbox"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Show.IsValid()) return FString(TEXT("The stage could not be loaded. The window says why"));
		if (!AStageLyrics::IsHere()) return TEXT("There are no chapters from rekordbox for Spotify here. ") + AStageLyrics::WhyNotHere();
		bool bIt = false;
		if (Ask.TryGetBoolField(TEXT("on"), bIt)) Show->UseSaved(bIt);
		SavedStatus(Out);
		return FString();
	});
	On(TEXT("fixture"), TEXT("Checking a light"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Show.IsValid()) return FString(TEXT("The stage could not be loaded. The window says why"));
		using Stage::LightCheck;
		LightCheck& Check = Show->Check();
		int32 Light = Check.Light(), Only = INDEX_NONE;
		FString Wanted;
		bool bIt = false;
		double Pace = 0;
		if (Ask.TryGetStringField(TEXT("light"), Wanted))
		{
			const std::string Id = TCHAR_TO_UTF8(*Wanted);
			Light = -1;
			for (size_t I = 0; I < Data.Fixtures.size(); I++)
				if (Data.Fixtures[I].Id == Id) Light = int32(I);
			if (Light < 0 && !Wanted.IsEmpty()) return FString::Printf(TEXT("This app has no light \"%s\". It may be older than the light list: build it again"), *Wanted);
		}
		if (Ask.TryGetStringField(TEXT("alone"), Wanted))
		{
			for (int32 I = 0; I < UE_ARRAY_COUNT(AloneWords); I++)
				if (Wanted == AloneWords[I]) Only = I;
			if (Only == INDEX_NONE) return FString(TEXT("The light, its group or nothing can show alone"));
		}
		const bool bChase = Ask.TryGetBoolField(TEXT("chase"), bIt);
		if (Light < 0 && (Only > 0 || (bChase && bIt) || Ask.HasField(TEXT("look")))) return FString(TEXT("Name a light first"));
		if (bChase && bIt && !Data.Fixtures[size_t(Light)].CanChase()) return FString(TEXT("It has no pixels"));
		ToStage();
		if (Only > 0 || (bChase && bIt)) Overlay->SetMode(Stage::Mode::Dmx); // the only place where a check shows
		Overlay->ChooseLight(Light);
		if (Only != INDEX_NONE) Check.ShowAlone(LightCheck::Alone(Only));
		if (bChase) Check.Chase(bIt);
		if (Ask.TryGetNumberField(TEXT("pace"), Pace)) Check.SetPace(Pace);
		if (Ask.TryGetBoolField(TEXT("look"), bIt) && bIt) Overlay->LookAtLight();
		FixtureStatus(Out);
		return FString();
	});
	On(TEXT("favourite"), TEXT("Marking a favourite"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		FString View, Demo;
		bool bIt = true;
		Ask.TryGetBoolField(TEXT("on"), bIt);
		if (Ask.TryGetStringField(TEXT("view"), View))
		{
			const auto IsIt = [&View](const FStageView& One) { return One.Name.Equals(View, ESearchCase::IgnoreCase); };
			const FStageView* Found = Data.Views.FindByPredicate(IsIt);
			if (!Found) Found = Data.MoreViews.FindByPredicate(IsIt);
			if (!Found) return FString::Printf(TEXT("There is no view \"%s\". The status lists them"), *View);
			View = Found->Name;
		}
		if (Ask.TryGetStringField(TEXT("demo"), Demo))
		{
			const FText* Found = Show.IsValid() ? Show->Demos().FindByPredicate([&Demo](const FText& One) { return One.ToString().Equals(Demo, ESearchCase::IgnoreCase); }) : nullptr;
			if (!Found) return FString::Printf(TEXT("There is no light demo \"%s\". The status lists them"), *Demo);
			Demo = Found->ToString();
		}
		if (View.IsEmpty() && Demo.IsEmpty()) return FString(TEXT("Name a view or a light demo"));
		if (!View.IsEmpty()) Overlay->Star(SStageOverlay::EShelf::Views, View, bIt);
		if (!Demo.IsEmpty()) Overlay->Star(SStageOverlay::EShelf::Demos, Demo, bIt);
		StarStatus(Out);
		return FString();
	});
	On(TEXT("parts"), TEXT("Showing and hiding parts"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Show.IsValid()) return FString(TEXT("The stage could not be loaded. The window says why"));
		FStageParts& Parts = Show->Parts();
		TMap<int32, bool> Hides;
		for (const TCHAR* Field : {TEXT("show"), TEXT("hide")})
		{
			const bool bHide = FCString::Strcmp(Field, TEXT("hide")) == 0;
			TArray<FString> Names;
			Ask.TryGetStringArrayField(Field, Names);
			for (const FString& Name : Names)
			{
				if (Name.Equals(TEXT("all"), ESearchCase::IgnoreCase))
				{
					for (int32 I = 0; I < Parts.Num(); I++) Hides.Add(I, bHide);
					continue;
				}
				bool bGroup = false;
				for (int32 I = 0; I < Parts.Num(); I++)
				{
					if (!Parts.Group(I).Equals(Name, ESearchCase::IgnoreCase)) continue;
					Hides.Add(I, bHide);
					bGroup = true;
				}
				if (bGroup) continue;
				const int32 Found = Parts.Find(Name);
				if (Found < 0) return FString::Printf(TEXT("The stage has no part \"%s\". The status lists them"), *Name);
				Hides.Add(Found, bHide);
			}
		}
		ToStage();
		Overlay->GoOn();
		for (const TPair<int32, bool>& One : Hides) Parts.Hide(One.Key, One.Value);
		PartsStatus(Out);
		return FString();
	});
	On(TEXT("update"), TEXT("Looking for a new version"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		bool bHide = false, bGo = false;
		if (Ask.TryGetBoolField(TEXT("go"), bGo) && bGo)
		{
			const FString Wrong = Update->Go();
			if (!Wrong.IsEmpty()) return Wrong;
		}
		else if (Ask.TryGetBoolField(TEXT("hide"), bHide) && bHide) Update->PutOff();
		else Update->Check();
		UpdateStatus(Out);
		return FString();
	});
	On(TEXT("usage"), TEXT("Turning usage numbers off"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Usage->IsThere()) return FString(TEXT("This app does not count anything"));
		bool bOn = false;
		if (Ask.TryGetBoolField(TEXT("on"), bOn) && bOn) return FString(TEXT("Only a person can say yes to that, with the switch in the help (H)"));
		Usage->Say(false);
		UsageStatus(Out);
		return FString();
	});
	On(TEXT("pause"), TEXT("Pausing or going on"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		bool bPause = true;
		if (!Ask.TryGetBoolField(TEXT("on"), bPause)) return FString(TEXT("Say whether to pause or to go on"));
		if (IsPlanOpen()) return FString(TEXT("Plan mode is open, and the scene stands still behind it. Close it first"));
		if (bPause != Overlay->IsPaused()) Overlay->TogglePause();
		return FString();
	});
	On(TEXT("log"), TEXT("Logging slow frames"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		bool bLog = true;
		if (!Ask.TryGetBoolField(TEXT("on"), bLog)) return FString(TEXT("Say whether to start or to end the log"));
		if (bLog != Overlay->DropLogNow().IsOn()) Overlay->ToggleLog();
		Out.SetStringField(TEXT("file"), Overlay->DropLogNow().File());
		Out.SetNumberField(TEXT("slowFrames"), Overlay->DropLogNow().Drops());
		return FString();
	});
	On(TEXT("setting"), TEXT("Changing an engine setting"), [](const FJsonObject& Ask, FJsonObject& Out)
	{
		FString Name, Value;
		Ask.TryGetStringField(TEXT("name"), Name);
		IConsoleVariable* Setting = IConsoleManager::Get().FindConsoleVariable(*Name);
		if (!Setting) return FString::Printf(TEXT("This engine has no setting \"%s\""), *Name);
		Out.SetStringField(TEXT("before"), Setting->GetString());
		if (Ask.TryGetStringField(TEXT("value"), Value)) Setting->Set(*Value, ECVF_SetByCode);
		Out.SetStringField(TEXT("value"), Setting->GetString()); // the engine can refuse one
		return FString();
	});

	AddTurn();
	AddInput();
	AddPlan();
	AddHand();

	Overlay->OnControl = [this] { Toggle(); };
	Overlay->HasAgents = [this] { return IsOn(); };
	Overlay->AgentsHigh = [this] { return Box ? Box->High() : 0; };
	Box = SNew(SControlBox).Visibility(EVisibility::Collapsed).Lift_Lambda([this] { return Overlay->Lifts(); }).OnStop_Lambda([this]
	{
		if (Door) Toggle();
		Listen(true); // the button is not part of what has the keys
	});
	if (GEngine->GameViewport) GEngine->GameViewport->AddViewportWidgetContent(Box.ToSharedRef(), OverAll);
	const bool bCarried = Carried.bIs; // otherwise the app has just started
	if (bCarried ? Carried.bIn : FParse::Param(FCommandLine::Get(), TEXT("StageControl"))) Toggle();

	Began = FPlatformTime::Seconds();
	LastTouch = FSlateApplication::Get().GetLastUserInteractionTime();
	LastHand = Door ? Began - Stage::RestartAsk::Untouched : Began; // started for agents, so nobody has to be there
	RestartBox = SNew(SRestartBox).Visibility(EVisibility::Collapsed)
		.OnGo_Lambda([this] { if (!bAgentsHand) Restart.Go(); Listen(true); })
		.OnLater_Lambda([this] { Restart.PutOff(FPlatformTime::Seconds()); Listen(true); });
	if (GEngine->GameViewport) GEngine->GameViewport->AddViewportWidgetContent(RestartBox.ToSharedRef(), OverAll + 1);
	bool bTest = false;
	for (const TCHAR* Test : {TEXT("StageTest"), TEXT("StageDay"), TEXT("StagePlanTest")}) bTest |= FParse::Param(FCommandLine::Get(), Test);
	if (!bTest) RestartDoor = MakeUnique<Stage::ControlDoor>(TCHAR_TO_UTF8(*ControlFolder()), "restart.json"); // without it nobody can ask, and all else works
	if (bCarried)
	{
		LastHand = Carried.LastHand;
		Turn = Carried.Turn;
		Restart = Carried.Restart;
		Recalled = MoveTemp(Carried.Recalled);
		bRecallLate = Carried.bRecallLate;
		Carried = FCarried();
		return;
	}
	if (!FParse::Param(FCommandLine::Get(), TEXT("StageResume"))) return;
	const FString File = ControlFolder() / TEXT("resume.json");
	FString Text;
	FFileHelper::LoadFileToString(Text, *File);
	IFileManager::Get().Delete(*File); // once only, whatever it does to the app
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Recalled)) Recalled.Reset();
}

FStageControl::~FStageControl()
{
	UGameViewportClient::OnScreenshotCaptured().Remove(Capturing);
	if (FStagePlace::IsLeaving())
	{
		Carried.bIs = true;
		Carried.bIn = IsOn();
		Carried.bRecallLate = bRecallLate;
		Carried.LastHand = LastHand;
		Carried.Turn = Turn;
		Carried.Restart = Restart;
		Carried.Recalled = MoveTemp(Recalled);
	}
	Overlay->OnControl = nullptr;
	Overlay->HasAgents = nullptr;
	Overlay->AgentsHigh = nullptr;
	if (!GEngine || !GEngine->GameViewport) return;
	GEngine->GameViewport->RemoveViewportWidgetContent(Box.ToSharedRef());
	GEngine->GameViewport->RemoveViewportWidgetContent(RestartBox.ToSharedRef());
}

void FStageControl::Toggle()
{
	if (Door)
	{
		if (PictureFor) EndPicture(TEXT("The control was turned off"), MakeShared<FJsonObject>());
		Door.Reset();
		Turn.Clear();
		Box->SetVisibility(EVisibility::Collapsed);
		return;
	}
	Door = MakeUnique<Stage::ControlDoor>(TCHAR_TO_UTF8(*ControlFolder()));
	Box->SetVisibility(EVisibility::SelfHitTestInvisible); // the hand goes through it, but not through its button
	if (Door->Problem().empty())
	{
		SayTurn();
		return;
	}
	Box->Say({FText(), FText(), FText::Format(NSLOCTEXT("StageControl", "Problem", "Agents cannot control the app. {0}"), FText::FromString(UTF8_TO_TCHAR(Door->Problem().c_str()))), FText(), false});
	Door.Reset();
}

/** What the box says, in every frame. */
void FStageControl::SayTurn()
{
	const double Now = FPlatformTime::Seconds();
	Box->SetInPlan(IsPlanOpen());
	if (!Turn.IsTaken(Now))
	{
		Box->Say({FText(), FText(), NSLOCTEXT("StageControl", "On", "Agents on this computer can control the app. Control and K ends it."), FText(), true});
		return;
	}
	const auto Words = [](const std::string& Text) { return FText::FromString(UTF8_TO_TCHAR(Text.c_str())); };
	Box->Say({Words(Turn.Head()), Words(Turn.Goal()), Words(Turn.Aim()), Words(Turn.Doing(Now)), true});
}

void FStageControl::Tick()
{
	TickRestart();
	Recall();
	Box->SetQuiet((IsPlanOpen() ? Plan->IsBare() : Overlay->IsBare()) && !Turn.IsTaken(FPlatformTime::Seconds())); // while an agent is at work, a person must see that and be able to stop it
	Box->SetInPlan(IsPlanOpen()); // also when it says why agents cannot get in
	Stage::ControlDoor::Question Q;
	while (Door && Door->Next(Q)) Answer(Q); // a question can close the door, with Control and K
	if (!DarkBy.empty() && !Turn.IsHeard(DarkBy, FPlatformTime::Seconds(), Stage::ControlTurn::Holds)) // it is done, was stopped or has crashed. Nobody at the screen would know why the stage is dark
	{
		DarkBy.clear();
		if (Show.IsValid()) Show->Press(Stage::Press::Blackout, 0);
	}
	if (!Door) return;
	SayTurn();
	if (!PictureFor) return;
	const double Now = FPlatformTime::Seconds();
	if (Now > PictureEnds)
	{
		EndPicture(TEXT("The app drew no picture. Its window may be minimised"), MakeShared<FJsonObject>());
		return;
	}
	if (bButtons) Overlay->Awake(); // they are to be in the picture
	if (Now < PictureAt || Capturing.IsValid()) return;
	const bool bAll = bButtons || IsPlanOpen();
	if (Overlay->IsPaused() && !bAll)
	{
		EndPicture(TEXT("Somebody paused the scene"), MakeShared<FJsonObject>());
		return;
	}
	Capturing = UGameViewportClient::OnScreenshotCaptured().AddRaw(this, &FStageControl::Captured);
	FScreenshotRequest::RequestScreenshot(bAll);
}

void FStageControl::Answer(const Stage::ControlDoor::Question& Q)
{
	const TSharedRef<FJsonObject> Out = MakeShared<FJsonObject>();
	TSharedPtr<FJsonObject> Ask;
	FString Name;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FString(UTF8_TO_TCHAR(Q.Line.c_str()))), Ask) || !Ask || !Ask->TryGetStringField(TEXT("do"), Name))
	{
		Send(Q.From, TEXT("This is not a question"), Out);
		return;
	}
	const bool bPicture = Name == TEXT("picture");
	const FKnown* Its = Known.Find(Name);
	if (!Its && !bPicture)
	{
		Send(Q.From, FString::Printf(TEXT("This app does not know \"%s\". It may be older than the MCP server: build it again"), *Name), Out);
		return;
	}
	const std::string Who = WhoAsks(*Ask);
	FString Says = bPicture ? FString(TEXT("Taking a picture")) : Its->Says;
	const bool bOnlyLooks = Says.IsEmpty() || (bPicture && !MovesCamera(*Ask)) || (Name == TEXT("setting") && !Ask->HasField(TEXT("value")));
	if (!bOnlyLooks)
	{
		const std::string No = Turn.Ask(Who, FPlatformTime::Seconds());
		if (!No.empty())
		{
			Send(Q.From, UTF8_TO_TCHAR(No.c_str()), Out);
			return;
		}
	}
	if (!Says.IsEmpty())
	{
		for (const TCHAR* Field : {TEXT("view"), TEXT("name"), TEXT("key"), TEXT("code"), TEXT("light")}) // "Moving the camera: Crowd"
		{
			FString More;
			if (Ask->TryGetStringField(Field, More) && !More.IsEmpty()) Says += TEXT(": ") + More.Left(LongestWords);
		}
		Turn.Does(Who, TCHAR_TO_UTF8(*Says), FPlatformTime::Seconds());
	}
	Quiet(); // a person may have touched the app just before
	bAgentsHand = true;
	Usage->AgentsHand(true);
	const FString Problem = bPicture ? BeginPicture(*Ask, Q.From) : Its->Do(*Ask, *Out);
	bAgentsHand = false;
	Usage->AgentsHand(false);
	LastTouch = FSlateApplication::Get().GetLastUserInteractionTime(); // that was the agent
	if (bPicture && Problem.IsEmpty())
	{
		PictureBy = Who; // the answer comes later
		return;
	}
	if (!Says.IsEmpty()) Turn.Did(Who, FPlatformTime::Seconds());
	Send(Q.From, Problem, Out);
}

void FStageControl::Send(int32 To, const FString& Problem, const TSharedRef<FJsonObject>& Out)
{
	if (Door) SendTo(*Door, To, Problem, Out);
}

void FStageControl::SendTo(Stage::ControlDoor& Through, int32 To, const FString& Problem, const TSharedRef<FJsonObject>& Out)
{
	const TSharedRef<FJsonObject> All = Problem.IsEmpty() ? Out : MakeShared<FJsonObject>();
	if (Problem.IsEmpty()) All->SetBoolField(TEXT("ok"), true);
	else All->SetStringField(TEXT("error"), Problem);
	FString Text;
	FJsonSerializer::Serialize(All, TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Text));
	Through.Answer(To, TCHAR_TO_UTF8(*Text));
}

// ---- Whose turn it is ----
std::string FStageControl::WhoAsks(const FJsonObject& Ask)
{
	FString Who;
	Ask.TryGetStringField(TEXT("who"), Who);
	return TCHAR_TO_UTF8(*Who.Left(LongestWords));
}

void FStageControl::AddTurn()
{
	On(TEXT("begin"), nullptr, [this](const FJsonObject& Ask, FJsonObject&)
	{
		const auto Short = [](const FString& Text) { return std::string(TCHAR_TO_UTF8(*Text.Left(LongestWords))); };
		FString Name, Goal;
		TArray<FString> Given;
		Ask.TryGetStringField(TEXT("name"), Name);
		Ask.TryGetStringField(TEXT("goal"), Goal);
		Ask.TryGetStringArrayField(TEXT("steps"), Given);
		std::vector<std::string> Steps;
		for (const FString& One : Given) Steps.push_back(Short(One));
		return FString(UTF8_TO_TCHAR(Turn.Begin(WhoAsks(Ask), Short(Name), Short(Goal), Steps, FPlatformTime::Seconds()).c_str()));
	});
	On(TEXT("step"), nullptr, [this](const FJsonObject& Ask, FJsonObject&)
	{
		int32 Step = 0;
		Ask.TryGetNumberField(TEXT("step"), Step);
		return FString(UTF8_TO_TCHAR(Turn.GoTo(WhoAsks(Ask), Step, FPlatformTime::Seconds()).c_str()));
	});
	On(TEXT("end"), nullptr, [this](const FJsonObject& Ask, FJsonObject&) { return FString(UTF8_TO_TCHAR(Turn.End(WhoAsks(Ask)).c_str())); });
}

void FStageControl::TurnStatus(const FJsonObject& Ask, FJsonObject& Out) const
{
	const double Now = FPlatformTime::Seconds();
	if (!Turn.IsTaken(Now)) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetBoolField(TEXT("isYou"), Turn.Is(WhoAsks(Ask)));
	Its->SetStringField(TEXT("who"), UTF8_TO_TCHAR(Turn.Head().c_str()));
	if (!Turn.Goal().empty()) Its->SetStringField(TEXT("goal"), UTF8_TO_TCHAR(Turn.Goal().c_str()));
	Its->SetStringField(TEXT("step"), UTF8_TO_TCHAR(Turn.Aim().c_str()));
	Its->SetStringField(TEXT("now"), UTF8_TO_TCHAR(Turn.Doing(Now).c_str()));
	Out.SetObjectField(TEXT("controlledBy"), Its);
}

static TArray<TSharedPtr<FJsonValue>> WarningWords(const std::vector<Stage::Warning>& Warnings)
{
	TArray<TSharedPtr<FJsonValue>> Out;
	for (const Stage::Warning& One : Warnings) Out.Add(MakeShared<FJsonValueString>(UTF8_TO_TCHAR(One.Says.c_str())));
	return Out;
}

// ---- The light data as it arrives ----
void FStageControl::AddInput()
{
	const auto Rounded = [](double Value, double Parts) { return MakeShared<FJsonValueNumber>(FMath::RoundToDouble(Value * Parts) / Parts); };
	On(TEXT("input"), nullptr, [this, Rounded](const FJsonObject& Ask, FJsonObject& Out)
	{
		if (!Show.IsValid() || !Show->Input()) return FString(TEXT("The stage could not be loaded. The window says why"));
		TSet<int32> Wanted; // the universes whose light is asked for too
		const TArray<TSharedPtr<FJsonValue>>* Numbers = nullptr;
		if (Ask.TryGetArrayField(TEXT("light"), Numbers))
			for (const TSharedPtr<FJsonValue>& One : *Numbers) Wanted.Add(int32(One->AsNumber()));
		const std::vector<Stage::UniverseNow> Now = Show->Input()->Look();
		TArray<TSharedPtr<FJsonValue>> Universes;
		for (const Stage::UniverseNow& U : Now)
		{
			const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
			Its->SetNumberField(TEXT("universe"), U.Number);
			Its->SetNumberField(TEXT("channels"), U.Size);
			Its->SetField(TEXT("quiet"), Rounded(U.Quiet, 1000));
			TArray<TSharedPtr<FJsonValue>> Senders;
			for (const Stage::SenderNow& S : U.Senders)
			{
				const TSharedRef<FJsonObject> One = MakeShared<FJsonObject>();
				One->SetStringField(TEXT("who"), UTF8_TO_TCHAR(S.Who(U.Senders).c_str()));
				if (S.Priority >= 0) One->SetNumberField(TEXT("priority"), S.Priority);
				One->SetField(TEXT("quiet"), Rounded(S.Quiet, 1000));
				if (S.Rate >= 0) One->SetField(TEXT("rate"), Rounded(S.Rate, 10));
				One->SetNumberField(TEXT("packets"), S.Packets);
				One->SetNumberField(TEXT("missing"), S.Missing);
				One->SetNumberField(TEXT("twice"), S.Twice);
				One->SetNumberField(TEXT("late"), S.Late);
				One->SetField(TEXT("behind"), Rounded(S.Behind, 1000));
				One->SetNumberField(TEXT("steps"), S.Steps);
				One->SetField(TEXT("gap"), Rounded(S.Gap, 1000));
				Senders.Add(MakeShared<FJsonValueObject>(One));
			}
			Its->SetArrayField(TEXT("senders"), Senders);
			if (Wanted.Contains(U.Number))
			{
				Its->SetStringField(TEXT("light"), FBase64::Encode(U.Data.data(), uint32(U.Data.size())));
				TArray<TSharedPtr<FJsonValue>> Still;
				for (const float Seconds : U.Still) Still.Add(Rounded(Seconds, 10));
				Its->SetArrayField(TEXT("still"), Still);
			}
			Universes.Add(MakeShared<FJsonValueObject>(Its));
		}
		Out.SetArrayField(TEXT("universes"), Universes);
		Out.SetNumberField(TEXT("used"), Show->Incoming().Used);
		Out.SetArrayField(TEXT("warnings"), WarningWords(Stage::WarningsOf(Now, Data.Fixtures)));
		return FString();
	});
	On(TEXT("record"), nullptr, [this](const FJsonObject& Ask, FJsonObject& Out) // with seconds it begins, without it ends up in a file
	{
		if (!Show.IsValid() || !Show->Input()) return FString(TEXT("The stage could not be loaded. The window says why"));
		const double Left = Show->Input()->RecordsFor();
		if (Left > 0) return FString::Printf(TEXT("A recording is still running, for %.1f seconds"), Left);
		double Seconds = 0;
		if (Ask.TryGetNumberField(TEXT("seconds"), Seconds))
		{
			std::vector<int> WithLight;
			const TArray<TSharedPtr<FJsonValue>>* Numbers = nullptr;
			if (Ask.TryGetArrayField(TEXT("light"), Numbers))
				for (const TSharedPtr<FJsonValue>& One : *Numbers) WithLight.push_back(int(One->AsNumber()));
			if (Seconds <= 0 || Seconds > 30 || WithLight.size() > 8) return FString(TEXT("At most 30 seconds, and the light of 8 universes"));
			return Show->Input()->Record(Seconds, WithLight) ? FString() : FString(TEXT("Another recording has just begun"));
		}
		const std::vector<Stage::Noted> Tape = Show->Input()->Recorded();
		if (Tape.empty()) return FString(TEXT("Nothing arrived in that time, or somebody else has taken the recording"));
		const FString File = ControlFolder() / TEXT("light data.csv"); // always the same one, so that they don't pile up
		if (!FFileHelper::SaveStringToFile(FString(UTF8_TO_TCHAR(Stage::RecordingText(Tape).c_str())), *File, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM)) return FString::Printf(TEXT("%s cannot be written"), *File);
		Out.SetStringField(TEXT("file"), File);
		Out.SetNumberField(TEXT("packets"), double(Tape.size()));
		return FString();
	});
}

FString FStageControl::Status(FJsonObject& Out) const
{
	if (!Show.IsValid() || !Camera.IsValid()) return TEXT("The stage could not be loaded. The window says why");
	Out.SetStringField(TEXT("version"), FStageData::Version());
	PlaceStatus(Out);
	Out.SetStringField(TEXT("light"), Show->StateLine(Overlay->FlightWords()));
	ModeStatus(Out);
	RunsStatus(Out);
	Out.SetStringField(TEXT("showing"), Show->LightName());
	const Stage::Status S = Show->Incoming();
	const TSharedRef<FJsonObject> In = MakeShared<FJsonObject>();
	In->SetBoolField(TEXT("arriving"), Show->IsDataArriving());
	if (!S.Sender.empty()) In->SetStringField(TEXT("lastSender"), UTF8_TO_TCHAR(S.Sender.c_str()));
	In->SetNumberField(TEXT("artNetPacketsPerSecond"), S.ArtNet);
	In->SetNumberField(TEXT("sacnPacketsPerSecond"), S.Sacn);
	In->SetNumberField(TEXT("universesArriving"), S.Arriving);
	In->SetNumberField(TEXT("universesUsed"), S.Used);
	if (S.Quiet >= 0) In->SetNumberField(TEXT("secondsSinceLast"), FMath::RoundToDouble(S.Quiet * 10) / 10);
	if (S.Dark >= 0) In->SetNumberField(TEXT("secondsAllZero"), FMath::RoundToDouble(S.Dark * 10) / 10);
	In->SetBoolField(TEXT("maybeMadMapperDemoBlackout"), S.IsLikeDemo() && Show->IsDataArriving());
	if (Show->Input()) In->SetArrayField(TEXT("warnings"), WarningWords(Stage::WarningsOf(Show->Input()->Look(), Data.Fixtures)));
	Out.SetObjectField(TEXT("lightData"), In);

	Out.SetStringField(TEXT("speed"), Overlay->SpeedNow().ToString());
	Out.SetStringField(TEXT("shader"), Show->Shader());
	Out.SetBoolField(TEXT("developerMode"), SDevBar::IsOn());
	Out.SetBoolField(TEXT("paused"), Overlay->IsPaused());
	if (Stage::WantsLessMotion()) Out.SetBoolField(TEXT("lessMotion"), true);
	Out.SetBoolField(TEXT("windowCanBeSeen"), Stage::IsWindowInSight());
	FVector2D Window = FVector2D::ZeroVector;
	if (GEngine->GameViewport) GEngine->GameViewport->GetViewportSize(Window);
	Out.SetStringField(TEXT("window"), FString::Printf(TEXT("%.0f x %.0f"), Window.X, Window.Y));
	const FFrameLog& Log = Overlay->DropLogNow();
	if (Log.IsOn()) Out.SetNumberField(TEXT("slowFramesLogged"), Log.Drops());

	const FStageView Now = Camera->Now();
	const TSharedRef<FJsonObject> From = MakeShared<FJsonObject>();
	From->SetStringField(TEXT("lastView"), Overlay->ViewNow());
	From->SetArrayField(TEXT("at"), Metres(Now.At));
	From->SetArrayField(TEXT("look"), Metres(Now.Look));
	From->SetNumberField(TEXT("fov"), Now.Fov);
	From->SetBoolField(TEXT("moving"), Camera->IsMoving());
	if (Sky.IsValid() && !Sky->Moments().IsEmpty()) // as the compass in the window shows it
	{
		static const TCHAR* const Ways[] = {TEXT("north"), TEXT("north-east"), TEXT("east"), TEXT("south-east"), TEXT("south"), TEXT("south-west"), TEXT("west"), TEXT("north-west")};
		const int32 Degrees = (FMath::RoundToInt(FMath::RadiansToDegrees(Sky->Compass(Camera->GetActorRightVector()))) + 270) % 360;
		From->SetNumberField(TEXT("compassDegrees"), Degrees);
		From->SetStringField(TEXT("looksTowards"), Ways[(Degrees + 22) / 45 % 8]);
	}
	Out.SetObjectField(TEXT("camera"), From);

	SkyStatus(Out);
	LaserStatus(Out);
	TentStatus(Out);
	LooksStatus(Out);
	ThemeStatus(Out);
	LiveStatus(Out);
	CrowdStatus(Out);
	AnimalsStatus(Out);
	if (FStagePlace::IsFirstLevel() && Overlay->ThereAfter() >= 0) Out.SetNumberField(TEXT("secondsToStart"), FMath::RoundToDouble(Overlay->ThereAfter() * 100) / 100);
	GuideStatus(Out);
	Out.SetBoolField(TEXT("opening"), Opening.IsValid() && Opening->IsOn());
	FlightStatus(Out);
	DuneStatus(Out);
	FireStatus(Out);
	LyricsStatus(Out);
	SavedStatus(Out);
	FixtureStatus(Out);
	PartsStatus(Out);
	UpdateStatus(Out);
	UsageStatus(Out);
	RestartStatus(Out);
	PlanStatus(Out);

	TArray<TSharedPtr<FJsonValue>> Views, Demos;
	for (const TArray<FStageView>* Some : {&Data.Views, &Data.MoreViews})
		for (const FStageView& View : *Some) Views.Add(MakeShared<FJsonValueString>(View.Name));
	for (const FText& Name : Show->Demos()) Demos.Add(MakeShared<FJsonValueString>(Name.ToString()));
	Out.SetArrayField(TEXT("views"), Views);
	Out.SetArrayField(TEXT("demos"), Demos);
	StarStatus(Out);
	return FString();
}

void FStageControl::PlaceStatus(FJsonObject& Out) const
{
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetStringField(TEXT("now"), FStagePlace::NameNow());
	if (FStagePlace::IsLeaving()) Its->SetStringField(TEXT("goingTo"), FStagePlace::NameNext());
	Its->SetBoolField(TEXT("underFun"), FStagePlace::AreOpen());
	TArray<TSharedPtr<FJsonValue>> All;
	for (const FStagePlace& One : FStagePlace::All())
	{
		const TSharedRef<FJsonObject> Entry = MakeShared<FJsonObject>();
		Entry->SetStringField(TEXT("name"), One.Name);
		Entry->SetStringField(TEXT("about"), One.About);
		All.Add(MakeShared<FJsonValueObject>(Entry));
	}
	Its->SetArrayField(TEXT("others"), All);
	if (Drums.IsValid() && Drums->Num() > 0)
	{
		Its->SetNumberField(TEXT("drums"), Drums->Num());
		Its->SetNumberField(TEXT("drumBeats"), Drums->Hits());
	}
	Out.SetObjectField(TEXT("stage"), Its);
}

void FStageControl::ModeStatus(FJsonObject& Out) const
{
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	const Stage::Mode Mode = Plan && Plan->IsWanted() ? Stage::Mode::Planning : Overlay->ModeNow(); // it opens and closes with the next frame
	Its->SetStringField(TEXT("mode"), Stage::ModeNames[int32(Mode)]);
	if (Mode == Stage::Mode::Stage)
	{
		Its->SetStringField(TEXT("tab"), Stage::TabNames[int32(Overlay->TabNow())]);
		Its->SetBoolField(TEXT("panel"), Overlay->HasPanel());
	}
	else if (Mode == Stage::Mode::Dmx) Its->SetBoolField(TEXT("incoming"), Overlay->HasIncoming());
	if (Mode != Stage::Mode::Planning)
	{
		Its->SetBoolField(TEXT("views"), Overlay->HasViews());
		Its->SetBoolField(TEXT("help"), Overlay->HasHelp());
	}
	Its->SetBoolField(TEXT("interface"), !(Mode == Stage::Mode::Planning ? Plan->IsBare() : Overlay->IsBare()));
	Out.SetObjectField(TEXT("windowMode"), Its);
}

void FStageControl::RunsStatus(FJsonObject& Out) const
{
	if (!Show.IsValid()) return;
	const Stage::WhoRuns& Who = Show->Runs();
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetStringField(TEXT("who"), Stage::RunnerNames[int32(Who.Now())]);
	Its->SetBoolField(TEXT("dataTookThem"), Who.HasTaken());
	if (Who.HasTaken()) Its->SetStringField(TEXT("before"), Stage::RunnerNames[int32(Who.Before())]);
	Its->SetBoolField(TEXT("dataMayTakeThem"), Who.MayTake());
	Its->SetStringField(TEXT("data"), Show->DataWords().ToString());
	Out.SetObjectField(TEXT("lightsRunBy"), Its);
}

void FStageControl::SkyStatus(FJsonObject& Out) const
{
	if (!Sky.IsValid() || Sky->Moments().IsEmpty()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetStringField(TEXT("clock"), Sky->ClockText().ToString());
	Its->SetStringField(TEXT("partOfDay"), Sky->PartOfDay().ToString());
	Its->SetNumberField(TEXT("cloudsPercent"), FMath::RoundToInt(Sky->Clouds() * 100));
	Its->SetNumberField(TEXT("hazePercent"), FMath::RoundToInt(Sky->Haze() * 100));
	TArray<TSharedPtr<FJsonValue>> Moments;
	for (const AStageSky::FMoment& M : Sky->Moments()) Moments.Add(MakeShared<FJsonValueString>(M.Name.ToString()));
	Its->SetArrayField(TEXT("moments"), Moments);
	Out.SetObjectField(TEXT("sky"), Its);
}

void FStageControl::LaserStatus(FJsonObject& Out) const
{
	if (!Laser.IsValid() || !Laser->IsThere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetBoolField(TEXT("on"), Laser->IsOn());
	Its->SetBoolField(TEXT("followsTheShow"), Laser->Follows());
	if (Laser->IsAway()) Its->SetStringField(TEXT("note"), TEXT("Hidden, see show_parts"));
	else if (Laser->IsHeldBack()) Its->SetStringField(TEXT("note"), Show->Check().HidesLaser() ? TEXT("Dark while other lights show alone, see check_light") : Show->IsBlackout() ? TEXT("Dark during the blackout, see play_live") : Show->IsSafeLight() ? TEXT("Dark while the safe light shows") : TEXT("Dark while live light data arrives, which has nothing for the laser"));
	else if (Laser->IsPlayed()) Its->SetStringField(TEXT("note"), TEXT("The live show picks pattern, colour, beams, spread, tilt, speed and rotation now, and the laser is dark in calm parts. Those here come back when it ends, or when somebody changes one"));
	else if (Laser->IsLed()) Its->SetStringField(TEXT("note"), TEXT("The demo flight picks pattern, colour, beams, spread, tilt and rotation now. Those here come back when it ends, or when somebody changes one"));
	const int32 Shown = Laser->PatternNow();
	Its->SetStringField(TEXT("shows"), Shown < 0 ? FString(TEXT("nothing")) : Laser->Patterns()[Shown].ToString());
	if (Shown >= 0 && Laser->IsPlayed())
	{
		const Stage::LiveNow Now = Show->PlayNow();
		const FColor Beam = FLinearColor(Now.LaserColour[0], Now.LaserColour[1], Now.LaserColour[2]).ToFColor(true);
		Its->SetStringField(TEXT("showsColour"), FString::Printf(TEXT("#%02X%02X%02X"), int32(Beam.R), int32(Beam.G), int32(Beam.B)));
	}
	Its->SetStringField(TEXT("pattern"), Laser->Patterns()[Laser->Pattern()].ToString());
	Its->SetStringField(TEXT("colour"), Laser->Colours()[Laser->Colour()].Name.ToString());
	for (int32 I = Laser->HasBeams() ? 0 : 1; I < AStageLaser::Parts; I++) Its->SetNumberField(LaserWords[I], FMath::RoundToDouble(Laser->Get(ELaserPart(I)) * 100) / 100); // a sheet of light has no beams
	TArray<TSharedPtr<FJsonValue>> Patterns, Colours;
	for (const FText& Name : Laser->Patterns()) Patterns.Add(MakeShared<FJsonValueString>(Name.ToString()));
	for (const AStageLaser::FColour& One : Laser->Colours()) Colours.Add(MakeShared<FJsonValueString>(One.Name.ToString()));
	Its->SetArrayField(TEXT("patterns"), Patterns);
	Its->SetArrayField(TEXT("colours"), Colours);
	Out.SetObjectField(TEXT("laser"), Its);
}

void FStageControl::StarStatus(FJsonObject& Out) const
{
	TArray<TSharedPtr<FJsonValue>> Views, Demos;
	for (const TArray<FStageView>* Some : {&Data.Views, &Data.MoreViews})
		for (const FStageView& View : *Some)
			if (Overlay->IsStarred(SStageOverlay::EShelf::Views, View.Name)) Views.Add(MakeShared<FJsonValueString>(View.Name));
	if (Show.IsValid())
		for (const FText& Name : Show->Demos())
			if (Overlay->IsStarred(SStageOverlay::EShelf::Demos, Name.ToString())) Demos.Add(MakeShared<FJsonValueString>(Name.ToString()));
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetArrayField(TEXT("views"), Views);
	Its->SetArrayField(TEXT("demos"), Demos);
	Out.SetObjectField(TEXT("favourites"), Its);
}

void FStageControl::PartsStatus(FJsonObject& Out) const
{
	if (!Show.IsValid()) return;
	TArray<TSharedPtr<FJsonValue>> There, Gone;
	TArray<TSharedPtr<FJsonValue>> Off;
	for (int32 I = 0; I < Show->Parts().Num(); I++) (Show->Parts().IsGone(I) ? Off : Show->Parts().IsHidden(I) ? Gone : There).Add(MakeShared<FJsonValueString>(Show->Parts().Name(I)));
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetArrayField(TEXT("shown"), There);
	Its->SetArrayField(TEXT("hidden"), Gone);
	Its->SetArrayField(TEXT("notInThisTheme"), Off);
	const TSharedRef<FJsonObject> Groups = MakeShared<FJsonObject>();
	for (int32 I = 0; I < Show->Parts().Num(); I++)
	{
		const FString& Group = Show->Parts().Group(I);
		TArray<TSharedPtr<FJsonValue>> Members = Groups->HasField(Group) ? Groups->GetArrayField(Group) : TArray<TSharedPtr<FJsonValue>>();
		Members.Add(MakeShared<FJsonValueString>(Show->Parts().Name(I)));
		Groups->SetArrayField(Group, Members);
	}
	Its->SetObjectField(TEXT("groups"), Groups);
	Out.SetObjectField(TEXT("parts"), Its);
}

/** Only while a light is chosen. */
void FStageControl::FixtureStatus(FJsonObject& Out) const
{
	const Stage::Fixture* Light = Show.IsValid() ? Show->Check().Its() : nullptr;
	if (!Light) return;
	const Stage::LightCheck& Check = Show->Check();
	const auto Text = [](const std::string& Words) { return FString(UTF8_TO_TCHAR(Words.c_str())); };
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetStringField(TEXT("id"), Text(Light->Id));
	Its->SetStringField(TEXT("name"), Text(Light->Name));
	Its->SetStringField(TEXT("group"), Text(Light->Group));
	Its->SetStringField(TEXT("about"), Text(Light->About));
	Its->SetStringField(TEXT("channels"), Text(Light->Channels));
	Its->SetStringField(TEXT("address"), Text(Light->Address));
	if (!Light->Uses.empty()) Its->SetStringField(TEXT("channelUse"), Text(Light->Uses));
	Its->SetStringField(TEXT("lightData"), Show->DataSays().ToString());
	Its->SetStringField(TEXT("showsAlone"), AloneWords[Check.IsOn() ? int32(Check.ShownAlone()) : 0]);
	if (Check.HasCheck() && !Check.IsOn()) Its->SetStringField(TEXT("waitsForDmx"), Check.IsChasing() ? TEXT("pixel chase") : AloneWords[int32(Check.ShownAlone())]);
	if (Check.IsOn() && Check.IsChasing())
	{
		Its->SetNumberField(TEXT("pixelsPerSecond"), Check.Pace());
		Its->SetStringField(TEXT("chase"), Show->ChaseSays().ToString());
	}
	Out.SetObjectField(TEXT("fixture"), Its);
}

void FStageControl::TentStatus(FJsonObject& Out) const
{
	if (!Tent.IsValid() || !Tent->IsThere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetNumberField(TEXT("brightness"), FMath::RoundToDouble(Tent->Bright() * 100) / 100);
	const FText Dark = Tent->Dark();
	Its->SetBoolField(TEXT("shows"), Dark.IsEmpty() && Tent->Bright() > 0);
	if (!Dark.IsEmpty()) Its->SetStringField(TEXT("note"), Dark.ToString());
	Out.SetObjectField(TEXT("tentVideo"), Its);
}

void FStageControl::LooksStatus(FJsonObject& Out) const
{
	if (!Show.IsValid() || !Show->Look().IsThere()) return;
	const FLightLook& Look = Show->Look();
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	const FText Note = Show->LookNote();
	if (!Note.IsEmpty()) Its->SetStringField(TEXT("note"), Note.ToString());
	for (int32 I = 0; I < FLightLook::Parts; I++) Its->SetNumberField(LookWords[I], FMath::RoundToDouble(Look.Get(ELightPart(I)) * 100) / 100);
	for (int32 I = 0; I < FLightLook::Places; I++)
	{
		if (!Look.Has(ELightPlace(I))) continue;
		Its->SetStringField(LookPlaces[I], Look.Patterns(ELightPlace(I))[Look.Pattern(ELightPlace(I))].ToString());
		if (LookWays[I]) Its->SetBoolField(LookWays[I], Look.IsClockwise(ELightPlace(I)));
	}
	const auto List = [&Its, &Look](const TCHAR* Name, ELightPlace Place)
	{
		TArray<TSharedPtr<FJsonValue>> Names;
		for (const FText& One : Look.Patterns(Place)) Names.Add(MakeShared<FJsonValueString>(One.ToString()));
		Its->SetArrayField(Name, Names);
	};
	Its->SetNumberField(TEXT("flashesASecondAtMost"), Look.Flashes());
	Its->SetNumberField(TEXT("flashLimitHoldsBackPercent"), FMath::RoundToInt(Show->PlayNow().Held * 100));
	if (Look.Has(ELightPlace::Spirals) || Look.Has(ELightPlace::Poles)) List(TEXT("wirePatterns"), ELightPlace::Spirals);
	if (Look.Has(ELightPlace::Logo)) List(TEXT("signPatterns"), ELightPlace::Logo);
	Out.SetObjectField(TEXT("lightSettings"), Its);
}

void FStageControl::ThemeStatus(FJsonObject& Out) const
{
	if (!Show.IsValid() || Show->Look().Themes().IsEmpty()) return;
	const FLightLook& Look = Show->Look();
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetStringField(TEXT("wears"), Look.Themes()[Look.Theme()].Name.ToString());
	TArray<TSharedPtr<FJsonValue>> All;
	for (const FStageTheme& One : Look.Themes())
	{
		const TSharedRef<FJsonObject> Entry = MakeShared<FJsonObject>();
		Entry->SetStringField(TEXT("name"), One.Name.ToString());
		Entry->SetStringField(TEXT("about"), One.About.ToString());
		All.Add(MakeShared<FJsonValueObject>(Entry));
	}
	Its->SetArrayField(TEXT("all"), All);
	Its->SetBoolField(TEXT("island"), Look.Worn() && !Look.Worn()->Isles.IsEmpty());
	Its->SetNumberField(TEXT("dancers"), Crowd.IsValid() ? Crowd->Dancers() : 0);
	Out.SetObjectField(TEXT("theme"), Its);
}

void FStageControl::LiveStatus(FJsonObject& Out) const
{
	if (!Show.IsValid() || !Show->HasLive()) return;
	const FLivePlan& Buttons = Show->Look().Live();
	const Stage::LiveNow& Now = Show->PlayNow();
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	const bool bPlayed = Show->IsPlayedLive() && Now.On > 0;
	Its->SetBoolField(TEXT("playing"), Show->IsPlayedLive());
	Its->SetBoolField(TEXT("blackout"), Show->IsBlackout());
	Its->SetNumberField(TEXT("tempo"), FMath::RoundToDouble(Now.Bpm * 10) / 10);
	Its->SetBoolField(TEXT("tempoIsKnown"), Now.Known > 0);
	Its->SetBoolField(TEXT("changesLooks"), Now.Auto > 0);
	if (const int32 Level = int32(Now.Level), Look = int32(Now.Look), Moment = int32(Now.Moment); bPlayed && Buttons.Levels.IsValidIndex(Level))
	{
		Its->SetNumberField(TEXT("beatOfTheBar"), int32(Now.Beat) + 1);
		Its->SetStringField(TEXT("level"), Buttons.Levels[Level].Name.ToString());
		if (Now.Safe > 0) Its->SetStringField(TEXT("shows"), TEXT("the safe light"));
		else if (Buttons.Moments.IsValidIndex(Moment)) Its->SetStringField(TEXT("shows"), Buttons.Moments[Moment].Name.ToString());
		else if (Buttons.Levels[Level].Looks.IsValidIndex(Look)) Its->SetStringField(TEXT("shows"), Buttons.Levels[Level].Looks[Look].ToString());
		if (const int32 Mood = int32(Now.Mood); Buttons.Moods.IsValidIndex(Mood)) Its->SetStringField(TEXT("colours"), Buttons.Moods[Mood].Name.ToString());
		Its->SetNumberField(TEXT("barsOfThis"), int32(Now.Since / 4));
		TArray<TSharedPtr<FJsonValue>> Chapters;
		const TArray<AStageShow::FChapter>& Story = Show->Chapters();
		for (int32 I = FMath::Max(0, Story.Num() - 12); I < Story.Num(); I++) Chapters.Add(MakeShared<FJsonValueString>(FString::Printf(TEXT("%s%s, %d seconds"), *Story[I].Name, Story[I].Shows.IsEmpty() ? TEXT("") : *(TEXT(" with ") + Story[I].Shows), int32(FMath::RoundToInt((I + 1 < Story.Num() ? Story[I + 1].At : FPlatformTime::Seconds()) - Story[I].At)))));
		Its->SetArrayField(TEXT("chaptersSoFar"), Chapters);
		Its->SetBoolField(TEXT("building"), Now.Building > 0);
		Its->SetNumberField(TEXT("buildPercent"), FMath::RoundToInt(Now.Build * 100));
	}
	const auto List = [&Its](const TCHAR* Name, const TArray<FLivePlan::FEntry>& All)
	{
		TArray<TSharedPtr<FJsonValue>> Entries;
		for (const FLivePlan::FEntry& One : All)
		{
			const TSharedRef<FJsonObject> Entry = MakeShared<FJsonObject>();
			Entry->SetStringField(TEXT("name"), One.Name.ToString());
			Entry->SetStringField(TEXT("about"), One.About.ToString());
			TArray<TSharedPtr<FJsonValue>> Looks;
			for (const FText& Look : One.Looks) Looks.Add(MakeShared<FJsonValueString>(Look.ToString()));
			if (!Looks.IsEmpty()) Entry->SetArrayField(TEXT("looks"), Looks);
			Entries.Add(MakeShared<FJsonValueObject>(Entry));
		}
		Its->SetArrayField(Name, Entries);
	};
	const Stage::Heard& Hears = Show->HeardNow();
	const TSharedRef<FJsonObject> Sound = MakeShared<FJsonObject>();
	const auto Percent = [&Sound](const TCHAR* Name, float Share) { Sound->SetNumberField(Name, FMath::RoundToInt(Share * 100)); };
	static const TCHAR* const From[] = {TEXT("nothing"), TEXT("computer"), TEXT("microphone"), TEXT("test beat")};
	bool bWrong = false;
	Sound->SetStringField(TEXT("to"), From[int32(Show->ListensTo())]);
	Sound->SetStringField(TEXT("says"), Show->SoundSays(bWrong).ToString());
	Sound->SetBoolField(TEXT("somethingIsWrong"), bWrong);
	Sound->SetBoolField(TEXT("musicPicksTheLevel"), Hears.Follows > 0);
	Sound->SetBoolField(TEXT("movesTheLights"), Hears.Moves > 0);
	Sound->SetBoolField(TEXT("debugViewIsOpen"), Show->bDebugs);
	if (Hears.Arrives > 0)
	{
		Sound->SetNumberField(TEXT("decibels"), FMath::RoundToInt(Hears.Loud));
		Sound->SetNumberField(TEXT("tempoHeard"), FMath::RoundToDouble(Hears.Bpm * 10) / 10);
		Percent(TEXT("surePercent"), Hears.Sure);
		Percent(TEXT("strengthPercent"), Hears.Strength);
		Percent(TEXT("bassPercent"), Hears.Bass);
		Percent(TEXT("middlePercent"), Hears.Middle);
		Percent(TEXT("treblePercent"), Hears.Treble);
		Sound->SetNumberField(TEXT("bassHitsSoFar"), int32(Hears.Kicks));
		Sound->SetNumberField(TEXT("ofThemBetweenTwoBeats"), int32(Hears.Between));
		Sound->SetNumberField(TEXT("secondsWithoutBass"), FMath::RoundToDouble(Hears.Gap * 10) / 10);
	}
	TArray<TSharedPtr<FJsonValue>> Last;
	for (const AStageShow::FHappened& One : Show->LastEvents()) Last.Add(MakeShared<FJsonValueString>(FString::Printf(TEXT("%s %s: %s"), *One.Clock, One.bByHand ? TEXT("hand") : TEXT("music"), *One.What)));
	Sound->SetArrayField(TEXT("lastEvents"), Last);
	Its->SetObjectField(TEXT("listening"), Sound);
	const TSharedRef<FJsonObject> Link = MakeShared<FJsonObject>();
	Link->SetBoolField(TEXT("on"), Show->UsesLink());
	Link->SetBoolField(TEXT("setsTheTempo"), Show->IsLinked());
	Link->SetStringField(TEXT("says"), Show->LinkSays(bWrong).ToString());
	Link->SetBoolField(TEXT("somethingIsWrong"), bWrong);
	Its->SetObjectField(TEXT("abletonLink"), Link);
	List(TEXT("levels"), Buttons.Levels);
	List(TEXT("moments"), Buttons.Moments);
	List(TEXT("accents"), Buttons.Accents);
	TArray<FLivePlan::FEntry> Moods = Buttons.Moods;
	const FStageTheme& Theme = Show->Look().Themes()[Show->Look().Theme()];
	for (int32 I = 0; I < Moods.Num(); I++) Moods[I].About = Theme.Moods[I]; // the names are the same in all of them
	List(TEXT("setsOfColours"), Moods);
	Out.SetObjectField(TEXT("playLive"), Its);
}

void FStageControl::CrowdStatus(FJsonObject& Out) const
{
	if (!Crowd.IsValid() || !Crowd->IsThere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetNumberField(TEXT("percent"), FMath::RoundToInt(Crowd->Share() * 100));
	Its->SetNumberField(TEXT("there"), Crowd->Number());
	Out.SetObjectField(TEXT("people"), Its);
}

void FStageControl::AnimalsStatus(FJsonObject& Out) const
{
	if (!Animals.IsValid() || !Animals->IsThere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetNumberField(TEXT("percent"), FMath::RoundToInt(Animals->Share() * 100));
	for (const FStageAnimals& Kind : Animals->Kinds())
	{
		TArray<TSharedPtr<FJsonValue>> All;
		for (const FVector& Place : Kind.Places) All.Add(MakeShared<FJsonValueArray>(Metres(Place * 100)));
		Its->SetArrayField(Kind.Name, All);
	}
	Out.SetObjectField(TEXT("animals"), Its);
}

void FStageControl::FlightStatus(FJsonObject& Out) const
{
	if (!Flight.IsValid() || !Flight->IsThere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	const Stage::FlightClock& Clock = Flight->Clock();
	Its->SetBoolField(TEXT("on"), Clock.IsOn());
	Its->SetBoolField(TEXT("still"), Clock.IsPaused());
	Its->SetBoolField(TEXT("cameraFollows"), Clock.IsFollowing());
	Its->SetNumberField(TEXT("second"), FMath::RoundToDouble(Clock.Now() * 10) / 10);
	Its->SetNumberField(TEXT("seconds"), FMath::RoundToDouble(Flight->Long() * 10) / 10);
	Its->SetNumberField(TEXT("part"), Flight->Part() + 1);
	TArray<TSharedPtr<FJsonValue>> Parts;
	for (int32 I = 0; I < Flight->Parts(); I++) Parts.Add(MakeShared<FJsonValueString>(FString::Printf(TEXT("%d, from second %.0f: %s"), I + 1, Flight->Begins(I), *Flight->Shows(I).ToString())));
	Its->SetArrayField(TEXT("parts"), Parts);
	Out.SetObjectField(TEXT("demoFlight"), Its);
}

void FStageControl::DuneStatus(FJsonObject& Out) const
{
	if (!Worms.IsValid() || !Worms->IsThere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetBoolField(TEXT("on"), Worms->IsOn());
	Its->SetBoolField(TEXT("cameraFollows"), Worms->Leads());
	Its->SetNumberField(TEXT("second"), FMath::RoundToDouble(Worms->Seconds() * 10) / 10);
	Out.SetObjectField(TEXT("dune"), Its);
}

void FStageControl::FireStatus(FJsonObject& Out) const
{
	if (!Fire.IsValid() || !Fire->IsThere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetBoolField(TEXT("symbols"), Fire->HasSky());
	Its->SetBoolField(TEXT("heart"), Fire->HasHeart());
	Its->SetArrayField(TEXT("heartAt"), Metres(Fire->Place()));
	Out.SetObjectField(TEXT("fire"), Its);
}

void FStageControl::SavedStatus(FJsonObject& Out) const
{
	if (!Show.IsValid() || !AStageLyrics::IsHere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetBoolField(TEXT("on"), Show->UsesSaved());
	Its->SetStringField(TEXT("state"), Show->SavedState());
	Its->SetBoolField(TEXT("leads"), Show->IsSavedLeading());
	Its->SetNumberField(TEXT("chapters"), Show->SavedCount());
	if (const Stage::Heard& Hears = Show->HeardNow(); Show->IsSavedLeading() && Hears.Next[0])
	{
		Its->SetStringField(TEXT("next"), UTF8_TO_TCHAR(Hears.Next));
		Its->SetNumberField(TEXT("nextInBars"), int32(Hears.NextIn));
	}
	Out.SetObjectField(TEXT("savedChapters"), Its);
}

void FStageControl::LyricsStatus(FJsonObject& Out) const
{
	if (!Lyrics.IsValid() || !AStageLyrics::IsHere()) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetBoolField(TEXT("on"), Lyrics->IsOn());
	Its->SetStringField(TEXT("state"), Lyrics->State());
	if (!Lyrics->Burns().IsEmpty()) Its->SetStringField(TEXT("burns"), Lyrics->Burns());
	const Stage::Song Song = Lyrics->Song();
	if (Song.HasSong())
	{
		Its->SetStringField(TEXT("title"), UTF8_TO_TCHAR(Song.Title.c_str()));
		Its->SetStringField(TEXT("artist"), UTF8_TO_TCHAR(Song.Artist.c_str()));
		Its->SetBoolField(TEXT("playing"), Song.Is == Stage::Song::State::Playing);
		Its->SetNumberField(TEXT("second"), FMath::RoundToDouble(Song.Where(Stage::SecondsNow()) * 100) / 100);
		Its->SetNumberField(TEXT("length"), Song.Length);
		Its->SetNumberField(TEXT("lines"), Lyrics->Lines());
		Its->SetBoolField(TEXT("wordsHaveTimes"), Lyrics->KnowsWords());
		Its->SetNumberField(TEXT("later"), Lyrics->Later());
	}
	Out.SetObjectField(TEXT("lyrics"), Its);
}

void FStageControl::UsageStatus(FJsonObject& Out) const
{
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetStringField(TEXT("state"), Usage->State());
	Its->SetBoolField(TEXT("asks"), Overlay->AsksUsage());
	TArray<TSharedPtr<FJsonValue>> Sent;
	for (const FString& Event : Usage->Sent()) Sent.Add(MakeShared<FJsonValueString>(Event));
	Its->SetArrayField(TEXT("sent"), Sent);
	Out.SetObjectField(TEXT("usageNumbers"), Its);
}

void FStageControl::UpdateStatus(FJsonObject& Out) const
{
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetStringField(TEXT("state"), Update->State());
	if (!Update->Newer().IsEmpty())
	{
		Its->SetStringField(TEXT("version"), Update->Newer());
		Its->SetStringField(TEXT("download"), FStageUpdate::File());
		Its->SetStringField(TEXT("whatIsNew"), FStageUpdate::Page());
		Its->SetBoolField(TEXT("canReplaceItself"), Update->CanReplace());
		Its->SetBoolField(TEXT("shown"), Update->IsToSay());
	}
	Out.SetObjectField(TEXT("newVersion"), Its);
}

bool FStageControl::ViewOf(const FJsonObject& Ask, FStageView& Out, FString& Problem) const
{
	FString Name;
	if (Ask.TryGetStringField(TEXT("view"), Name))
	{
		const auto IsIt = [&Name](const FStageView& View) { return View.Name.Equals(Name, ESearchCase::IgnoreCase); };
		const FStageView* Found = Data.Views.FindByPredicate(IsIt);
		if (!Found) Found = Data.MoreViews.FindByPredicate(IsIt);
		if (Found) Out = *Found;
		else Problem = FString::Printf(TEXT("There is no view \"%s\". The status lists them"), *Name);
		return Found != nullptr;
	}
	if (!Ask.HasField(TEXT("at")) && !Ask.HasField(TEXT("look"))) return false;
	if (!ReadPlace(Ask, TEXT("at"), Out.At) || !ReadPlace(Ask, TEXT("look"), Out.Look) || Out.At.Equals(Out.Look, 1)) Problem = TEXT("The camera needs a place to stand and another one to look at, three numbers each");
	double Fov = Out.Fov;
	Ask.TryGetNumberField(TEXT("fov"), Fov);
	Out.Fov = FMath::Clamp(Fov, 10., 100.);
	Out.bHigh = Out.At.Z > HighUp;
	if (Fire.IsValid() && Fire->IsThere() && FVector::Dist2D(Out.Look, Fire->Place()) < Out.Look.Size2D()) Out.Home = Fire->Place(); // closer to the heart than to the stage
	Out.Name = TEXT("chosen by an agent");
	return Problem.IsEmpty();
}

/** Whether a picture needs the camera somewhere else. */
bool FStageControl::MovesCamera(const FJsonObject& Ask) { return Ask.HasField(TEXT("view")) || Ask.HasField(TEXT("at")) || Ask.HasField(TEXT("look")); }

// ---- A hand ----
static bool Said(const FJsonObject& Ask, const TCHAR* Name)
{
	bool bIs = false;
	return Ask.TryGetBoolField(Name, bIs) && bIs;
}

static FModifierKeysState HeldKeys(const FJsonObject& Ask)
{
	return FModifierKeysState(Said(Ask, TEXT("shift")), false, Said(Ask, TEXT("control")), false, Said(Ask, TEXT("alt")), false, false, false, false);
}

bool FStageControl::OnScreen(const FJsonObject& Ask, const TCHAR* Name, FVector2D& Out) const
{
	const TArray<TSharedPtr<FJsonValue>>* P = nullptr;
	double X = 0, Y = 0;
	const TSharedPtr<SViewport> Window = GEngine->GameViewport ? GEngine->GameViewport->GetGameViewportWidget() : nullptr;
	if (!Window || LastPicture.X <= 0 || !Ask.TryGetArrayField(Name, P) || P->Num() != 2 || !(*P)[0]->TryGetNumber(X) || !(*P)[1]->TryGetNumber(Y)) return false;
	if (X < 0 || Y < 0 || X >= LastPicture.X || Y >= LastPicture.Y) return false;
	const FGeometry& Its = Window->GetTickSpaceGeometry();
	const FVector2D Size(Its.GetLocalSize());
	Out = FVector2D(Its.LocalToAbsolute(FVector2D((X + .5) / LastPicture.X * Size.X, (Y + .5) / LastPicture.Y * Size.Y)));
	return true;
}

/** The keys go nowhere after another program had them. */
void FStageControl::Listen(bool bAgain)
{
	if (!bAgain && FSlateApplication::Get().GetKeyboardFocusedWidget()) return;
	if (IsPlanOpen()) Plan->TakeFocus();
	else FSlateApplication::Get().SetAllUserFocus(Overlay, EFocusCause::SetDirectly);
}

void FStageControl::AddHand()
{
	On(TEXT("key"), TEXT("Pressing a key"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		FString Name;
		Ask.TryGetStringField(TEXT("key"), Name);
		const FKey Key(*Name);
		if (!Key.IsValid() || Key.IsMouseButton()) return FString::Printf(TEXT("There is no key \"%s\". Unreal calls them G, One, Comma, Escape, Enter, Delete or Up"), *Name);
		Listen();
		FSlateApplication& App = FSlateApplication::Get();
		const FKeyEvent Event(Key, HeldKeys(Ask), 0, false, 0, 0);
		App.ProcessKeyDownEvent(Event);
		App.ProcessKeyUpEvent(Event);
		return FString();
	});
	On(TEXT("type"), TEXT("Typing"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		FString Text;
		if (!Ask.TryGetStringField(TEXT("text"), Text)) return FString(TEXT("There is nothing to type"));
		Listen();
		bool bTaken = true;
		for (const TCHAR Letter : Text) bTaken = FSlateApplication::Get().ProcessKeyCharEvent(FCharacterEvent(Letter, FModifierKeysState(), 0, false)) && bTaken;
		return bTaken ? FString() : FString(TEXT("Nothing took these letters. Click into a field first"));
	});
	On(TEXT("click"), TEXT("Using the mouse"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		FVector2D From, To;
		if (!OnScreen(Ask, TEXT("at"), From)) return FString(TEXT("Take a picture with the buttons first, and name a pixel in it"));
		const bool bDrag = Ask.HasField(TEXT("to"));
		if (bDrag && !OnScreen(Ask, TEXT("to"), To)) return FString(TEXT("The end of the drag is outside the picture"));
		FSlateApplication& App = FSlateApplication::Get();
		const FModifierKeysState With = HeldKeys(Ask);
		const FKey Button = Said(Ask, TEXT("right")) ? EKeys::RightMouseButton : EKeys::LeftMouseButton;
		const TSet<FKey> None;
		const TSet<FKey> Down = {Button};
		const uint32 Pointer = FSlateApplication::CursorPointerIndex;
		App.ProcessMouseMoveEvent(FPointerEvent(Pointer, From, From, None, EKeys::Invalid, 0, With));
		if (Said(Ask, TEXT("onlyPoint"))) return FString();
		App.ProcessMouseButtonDownEvent(nullptr, FPointerEvent(Pointer, From, From, Down, Button, 0, With));
		if (bDrag)
			for (int32 I = 1; I <= 10; I++) // in steps, as a hand
				App.ProcessMouseMoveEvent(FPointerEvent(Pointer, FMath::Lerp(From, To, I / 10.), FMath::Lerp(From, To, (I - 1) / 10.), Down, EKeys::Invalid, 0, With));
		const FVector2D End = bDrag ? To : From;
		App.ProcessMouseButtonUpEvent(FPointerEvent(Pointer, End, End, None, Button, 0, With));
		return FString();
	});
}

// ---- Plan mode ----
/** Plan mode has metres with y up already. */
static bool ReadPoint(const FJsonObject& Ask, const TCHAR* Name, Stage::Plan::Vec& Out)
{
	FVector P;
	if (!ReadPlace(Ask, Name, P)) return false;
	Out = {P.X / 100, P.Z / 100, P.Y / 100};
	return true;
}

static bool ReadSheet(const FJsonObject& Ask, Stage::Plan::Sheet& Out, FString& Problem)
{
	FString Name;
	if (!Ask.TryGetStringField(TEXT("sheet"), Name)) return false;
	if (Stage::Plan::SheetOf(TCHAR_TO_UTF8(*Name), Out)) return true;
	Problem = FString::Printf(TEXT("There is no sheet \"%s\". There are plan, front, side and 3d"), *Name);
	return false;
}

bool FStageControl::IsPlanOpen() const { return Plan && Plan->IsOpen(); }

void FStageControl::ToStage()
{
	if (Plan) Plan->SetOpen(false);
}

void FStageControl::AddPlan()
{
	static const TCHAR* const Missing = TEXT("The drawing could not be loaded");
	On(TEXT("plan"), TEXT("Opening or closing plan mode"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		Stage::Plan::Board* Board = Plan ? Plan->Drawing() : nullptr;
		if (!Board) return FString(Missing);
		bool bOpen = true;
		Ask.TryGetBoolField(TEXT("open"), bOpen);
		FString Code, Problem;
		Stage::Plan::Sheet To = Stage::Plan::Sheet::Plan;
		const bool bSheet = ReadSheet(Ask, To, Problem);
		if (!Problem.IsEmpty()) return Problem;
		const bool bCode = Ask.TryGetStringField(TEXT("code"), Code);
		if (bCode && !Code.IsEmpty() && !Board->Get().Find(TCHAR_TO_UTF8(*Code))) return FString::Printf(TEXT("There is no size with the code \"%s\""), *Code);
		bool bWhole = false;
		Ask.TryGetBoolField(TEXT("whole"), bWhole);
		Plan->SetOpen(bOpen); // first, because it opens in 3D
		if (bool bAll = true; bOpen && Ask.TryGetBoolField(TEXT("interface"), bAll)) Plan->SetBare(!bAll); // after a restart. Agents have set_mode for it
		if (bSheet) Board->Go(To);
		if (bCode) Board->Pick(TCHAR_TO_UTF8(*Code));
		if (bWhole) Board->Fit();
		return FString();
	});
	On(TEXT("measure"), TEXT("Drawing a measurement"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		Stage::Plan::Board* Board = Plan ? Plan->Drawing() : nullptr;
		if (!Board) return FString(Missing);
		int32 Id = 0;
		if (Ask.TryGetNumberField(TEXT("remove"), Id)) return Board->Remove(Id) ? FString() : FString::Printf(TEXT("There is no measurement with the number %d"), Id);
		Stage::Plan::Vec A, B;
		if (!ReadPoint(Ask, TEXT("from"), A) || !ReadPoint(Ask, TEXT("to"), B)) return FString(TEXT("A measurement needs two places, three numbers each"));
		Stage::Plan::Sheet Where = Stage::Plan::Sheet::Solid;
		FString Problem;
		ReadSheet(Ask, Where, Problem);
		if (!Problem.IsEmpty()) return Problem;
		Id = Board->Measure(Where, A, B);
		const Stage::Plan::Measured& Made = Board->Tool().Made().back();
		Board->Go(Where);
		Out.SetNumberField(TEXT("number"), Id);
		Out.SetNumberField(TEXT("metres"), FMath::RoundToDouble(Stage::Plan::Distance(Made.A, Made.B) * 1000) / 1000);
		return FString();
	});
	On(TEXT("correct"), TEXT("Writing down a real size"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		Stage::Plan::Board* Board = Plan ? Plan->Drawing() : nullptr;
		if (!Board) return FString(Missing);
		FString Code;
		double Size = 0; // nothing takes a correction away
		Ask.TryGetStringField(TEXT("code"), Code);
		Ask.TryGetNumberField(TEXT("metres"), Size);
		const std::string Its = TCHAR_TO_UTF8(*Code);
		if (!Board->Get().Find(Its)) return FString::Printf(TEXT("There is no size with the code \"%s\""), *Code);
		Out.SetNumberField(TEXT("before"), Board->Fixed(Its));
		Board->Fix(Its, TCHAR_TO_UTF8(*FString::SanitizeFloat(Size)));
		Out.SetNumberField(TEXT("metres"), Board->Fixed(Its));
		if (Board->Fixes()) Out.SetStringField(TEXT("message"), UTF8_TO_TCHAR(Board->Letter().c_str()));
		return FString();
	});
}

void FStageControl::PlanStatus(FJsonObject& Out) const
{
	const Stage::Plan::Board* Board = Plan ? Plan->Drawing() : nullptr;
	if (!Board) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	Its->SetBoolField(TEXT("open"), Plan->IsOpen());
	Its->SetStringField(TEXT("sheet"), UTF8_TO_TCHAR(Stage::Plan::NameOf(Board->On())));
	if (const std::optional<Stage::Plan::Stand> Standing = Board->Standing(); Standing && Board->On() == Stage::Plan::Sheet::Solid)
	{
		const auto Place = [](const Stage::Plan::Vec& P) { return Metres({P.X * 100, P.Z * 100, P.Y * 100}); };
		const TSharedRef<FJsonObject> From = MakeShared<FJsonObject>();
		From->SetArrayField(TEXT("at"), Place(Standing->At));
		From->SetArrayField(TEXT("look"), Place(Standing->Target));
		From->SetNumberField(TEXT("fov"), Standing->Fov);
		Its->SetObjectField(TEXT("seenFrom"), From);
	}
	if (const Stage::Plan::Reading* Picked = Board->Picked()) Its->SetStringField(TEXT("card"), UTF8_TO_TCHAR(Picked->Code.c_str()));
	TArray<TSharedPtr<FJsonValue>> Made;
	for (const Stage::Plan::Measured& M : Board->Tool().Made())
	{
		const TSharedRef<FJsonObject> One = MakeShared<FJsonObject>();
		One->SetNumberField(TEXT("number"), M.Id);
		One->SetStringField(TEXT("sheet"), UTF8_TO_TCHAR(Stage::Plan::NameOf(M.On)));
		One->SetNumberField(TEXT("metres"), FMath::RoundToDouble(Stage::Plan::Distance(M.A, M.B) * 1000) / 1000);
		Made.Add(MakeShared<FJsonValueObject>(One));
	}
	Its->SetArrayField(TEXT("measuredByHand"), Made);
	if (Board->Fixes()) Its->SetStringField(TEXT("corrections"), UTF8_TO_TCHAR(Board->Letter().c_str()));
	Out.SetObjectField(TEXT("plan"), Its);
}

// ---- A restart that an agent asks for ----
double FStageControl::Quiet()
{
	const double Last = FSlateApplication::Get().GetLastUserInteractionTime();
	if (Last != LastTouch && FPlatformTime::Seconds() - Began > Opens) LastHand = FPlatformTime::Seconds();
	LastTouch = Last;
	return FPlatformTime::Seconds() - LastHand;
}

void FStageControl::TickRestart()
{
	const double Now = FPlatformTime::Seconds(), Untouched = Quiet();
	if (CloseAt > 0 && Now > CloseAt)
	{
		CloseAt = 0;
		FPlatformMisc::RequestExit(false);
	}
	if (!RestartDoor) return;
	if (Now - Reminded > 2)
	{
		Reminded = Now;
		RestartDoor->Remind();
	}
	Stage::ControlDoor::Question Q;
	while (RestartDoor->Next(Q)) AnswerRestart(Q);
	const std::string Busy = Overlay->IsShowRunning() ? "Waits for you, because the lights are being played" : Turn.IsTaken(Now) && !Turn.Is(Restart.Who()) ? "Waits until another agent is done: " + Turn.Head() : std::string();
	Restart.Tick(Now, Busy, Untouched);
	const bool bShown = Restart.IsShown();
	RestartBox->SetVisibility(bShown ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed);
	if (!bShown) return;
	const auto Words = [](const std::string& Text) { return FText::FromString(UTF8_TO_TCHAR(Text.c_str())); };
	RestartBox->Say(Words(Restart.Head()), Words(Restart.Reason()), Words(Restart.Next(Now)));
}

void FStageControl::AnswerRestart(const Stage::ControlDoor::Question& Q)
{
	using EStep = Stage::RestartAsk::Step;
	const TSharedRef<FJsonObject> Out = MakeShared<FJsonObject>();
	const double Now = FPlatformTime::Seconds();
	TSharedPtr<FJsonObject> Ask;
	FString Name, Called, Why, Problem;
	bool bCancel = false;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FString(UTF8_TO_TCHAR(Q.Line.c_str()))), Ask) || !Ask || !Ask->TryGetStringField(TEXT("do"), Name)) Problem = TEXT("This is not a question");
	else if (Name == TEXT("restart"))
	{
		const std::string Who = WhoAsks(*Ask);
		Ask->TryGetStringField(TEXT("name"), Called);
		Ask->TryGetStringField(TEXT("why"), Why);
		if (Ask->TryGetBoolField(TEXT("cancel"), bCancel) && bCancel) Restart.Cancel(Who);
		else if (Ask->HasField(TEXT("why"))) Problem = UTF8_TO_TCHAR(Restart.Ask(Who, TCHAR_TO_UTF8(*Called.Left(LongestWords)), TCHAR_TO_UTF8(*Why.Left(LongestWords)), Now).c_str()); // without it, it only wants to know
		if (Problem.IsEmpty() && Restart.Now(Now) == EStep::Agreed && Restart.Who() == Who && CloseAt == 0)
		{
			TArray<TSharedPtr<FJsonValue>> Words;
			for (const FString& Word : FStageUpdate::Words())
				if (Word != TEXT("-StageControl") && Word != TEXT("-StageResume")) Words.Add(MakeShared<FJsonValueString>(Word));
			if (Door) Words.Add(MakeShared<FJsonValueString>(TEXT("-StageControl"))); // agents get in afterwards if they do now
			if (Remember()) Words.Add(MakeShared<FJsonValueString>(TEXT("-StageResume")));
			Out->SetArrayField(TEXT("words"), Words);
#if WITH_EDITOR
			Out->SetStringField(TEXT("project"), FPaths::ConvertRelativePathToFull(FPaths::GetProjectFilePath()));
#endif
			CloseAt = Now + 1; // when the answer has arrived
		}
	}
	else Problem = TEXT("This door knows only one question, restart. Control and K in the app opens the other one");
	static const TCHAR* const Steps[] = {TEXT("nobody"), TEXT("waits"), TEXT("counts"), TEXT("later"), TEXT("agreed")}; // in the order of EStep
	Out->SetStringField(TEXT("step"), CloseAt > 0 ? TEXT("closes") : Steps[int32(Restart.Now(Now))]);
	Out->SetStringField(TEXT("next"), UTF8_TO_TCHAR(Restart.Next(Now).c_str()));
	Out->SetNumberField(TEXT("pid"), FPlatformProcess::GetCurrentProcessId());
	Out->SetStringField(TEXT("program"), FPaths::ConvertRelativePathToFull(FPlatformProcess::ExecutablePath()));
	Out->SetStringField(TEXT("version"), FStageData::Version());
	SendTo(*RestartDoor, Q.From, Problem, Out);
}

void FStageControl::RestartStatus(FJsonObject& Out) const
{
	const double Now = FPlatformTime::Seconds();
	if (Restart.Now(Now) == Stage::RestartAsk::Step::Nobody) return;
	const TSharedRef<FJsonObject> Its = MakeShared<FJsonObject>();
	if (Restart.IsShown())
	{
		Its->SetStringField(TEXT("who"), UTF8_TO_TCHAR(Restart.Head().c_str()));
		Its->SetStringField(TEXT("why"), UTF8_TO_TCHAR(Restart.Reason().c_str()));
	}
	Its->SetStringField(TEXT("next"), UTF8_TO_TCHAR(Restart.Next(Now).c_str()));
	Out.SetObjectField(TEXT("restart"), Its);
}

bool FStageControl::Remember() const
{
	TArray<TSharedPtr<FJsonValue>> All;
	const auto Again = [&All](const TCHAR* Name)
	{
		const TSharedRef<FJsonObject> One = MakeShared<FJsonObject>();
		One->SetStringField(TEXT("do"), Name);
		All.Add(MakeShared<FJsonValueObject>(One));
		return One;
	};
	if (!FStagePlace::IsHome()) Again(TEXT("place"))->SetStringField(TEXT("name"), FStagePlace::NameNow()); // first, because all else belongs to that stage
	if (Sky.IsValid() && !Sky->Moments().IsEmpty())
	{
		const auto One = Again(TEXT("sky"));
		One->SetNumberField(TEXT("hour"), Sky->Hour());
		One->SetNumberField(TEXT("clouds"), Sky->Clouds());
		One->SetNumberField(TEXT("haze"), Sky->Haze());
	}
	if (Laser.IsValid() && Laser->IsThere())
	{
		const auto One = Again(TEXT("laser"));
		One->SetBoolField(TEXT("on"), Laser->IsOn());
		One->SetStringField(TEXT("pattern"), Laser->Patterns()[Laser->Pattern()].ToString());
		One->SetStringField(TEXT("colour"), Laser->Colours()[Laser->Colour()].Name.ToString());
		for (int32 I = 0; I < AStageLaser::Parts; I++) One->SetNumberField(LaserWords[I], Laser->Get(ELaserPart(I)));
	}
	if (Tent.IsValid() && Tent->IsThere()) Again(TEXT("tent"))->SetNumberField(TEXT("brightness"), Tent->Bright());
	if (Show.IsValid() && Show->Look().IsThere())
	{
		const FLightLook& Look = Show->Look();
		const auto One = Again(TEXT("looks"));
		for (int32 I = 0; I < FLightLook::Parts; I++) One->SetNumberField(LookWords[I], Look.Get(ELightPart(I)));
		One->SetNumberField(TEXT("flashes"), Look.Flashes());
		for (int32 I = 0; I < FLightLook::Places; I++)
		{
			if (!Look.Has(ELightPlace(I))) continue;
			One->SetStringField(LookPlaces[I], Look.Patterns(ELightPlace(I))[Look.Pattern(ELightPlace(I))].ToString());
			if (LookWays[I]) One->SetBoolField(LookWays[I], Look.IsClockwise(ELightPlace(I)));
		}
	}
	if (Show.IsValid() && !Show->Look().Themes().IsEmpty()) Again(TEXT("theme"))->SetStringField(TEXT("name"), Show->Look().Themes()[Show->Look().Theme()].Name.ToString());
	if (Crowd.IsValid() && Crowd->IsThere()) Again(TEXT("people"))->SetNumberField(TEXT("share"), Crowd->Share());
	if (Animals.IsValid() && Animals->IsThere()) Again(TEXT("animals"))->SetNumberField(TEXT("share"), Animals->Share());
	if (Fire.IsValid() && Fire->IsThere())
	{
		const auto One = Again(TEXT("fire"));
		One->SetBoolField(TEXT("symbols"), Fire->HasSky());
		One->SetBoolField(TEXT("heart"), Fire->HasHeart());
	}
	if (Lyrics.IsValid() && Lyrics->IsOn()) Again(TEXT("lyrics"))->SetBoolField(TEXT("on"), true);
	if (Show.IsValid() && Show->UsesSaved()) Again(TEXT("saved"))->SetBoolField(TEXT("on"), true);
	if (Show.IsValid())
	{
		const int32 Demo = Show->Picked();
		if (Demo < 0 || Show->Demos().IsValidIndex(Demo)) Again(TEXT("demo"))->SetStringField(TEXT("name"), Demo < 0 ? FString(TEXT("off")) : Show->Demos()[Demo].ToString());
	}
	if (Show.IsValid())
	{
		TArray<TSharedPtr<FJsonValue>> Gone;
		for (int32 I = 0; I < Show->Parts().Num(); I++)
			if (Show->Parts().IsHiddenByHand(I)) Gone.Add(MakeShared<FJsonValueString>(Show->Parts().Name(I)));
		if (!Gone.IsEmpty()) Again(TEXT("parts"))->SetArrayField(TEXT("hide"), Gone);
		const Stage::LightCheck& Check = Show->Check();
		if (const Stage::Fixture* Light = Check.Its())
		{
			const auto One = Again(TEXT("fixture"));
			One->SetStringField(TEXT("light"), UTF8_TO_TCHAR(Light->Id.c_str()));
			One->SetStringField(TEXT("alone"), AloneWords[int32(Check.ShownAlone())]);
			One->SetBoolField(TEXT("chase"), Check.IsChasing());
			One->SetNumberField(TEXT("pace"), Check.Pace());
		}
	}
	bool bFollowed = false;
	if (Flight.IsValid() && Flight->IsThere() && Flight->Clock().IsOn())
	{
		const Stage::FlightClock& Clock = Flight->Clock();
		const auto One = Again(TEXT("flight"));
		One->SetBoolField(TEXT("play"), true);
		One->SetNumberField(TEXT("second"), Clock.Now());
		One->SetBoolField(TEXT("still"), Clock.IsPaused());
		One->SetBoolField(TEXT("follow"), Clock.IsFollowing());
		bFollowed = Clock.IsFollowing();
	}
	if (Show.IsValid())
	{
		if (Show->Runs().Now() == Stage::Runner::Autopilot)
		{
			const auto One = Again(TEXT("live"));
			One->SetStringField(TEXT("listen"), SoundWords[int32(Show->ListensTo())]);
			One->SetBoolField(TEXT("link"), Show->UsesLink());
		}
		const auto One = Again(TEXT("runs")); // after the demo and the flight, which take the lights
		One->SetStringField(TEXT("runner"), Stage::RunnerNames[int32(Show->Runs().Now())]);
		One->SetBoolField(TEXT("letDataTake"), Show->Runs().MayTake());
	}
	if (Laser.IsValid() && Laser->CanFollow() && !Laser->Follows()) Again(TEXT("laser"))->SetBoolField(TEXT("follow"), false); // somebody has taken it from the flight or the live show
	{
		const auto One = Again(TEXT("mode"));
		if (Overlay->ModeNow() == Stage::Mode::Stage) One->SetStringField(TEXT("tab"), Stage::TabNames[int32(Overlay->TabNow())]);
		else One->SetStringField(TEXT("mode"), Stage::ModeNames[int32(Overlay->ModeNow())]);
		One->SetBoolField(TEXT("panel"), Overlay->HasPanel());
		One->SetBoolField(TEXT("incoming"), Overlay->HasIncoming());
		One->SetBoolField(TEXT("interface"), !Overlay->IsBare());
	}
	if (Worms.IsValid() && Worms->IsThere() && Worms->IsOn())
	{
		const auto One = Again(TEXT("dune"));
		One->SetBoolField(TEXT("play"), true);
		One->SetNumberField(TEXT("second"), Worms->Seconds());
		bFollowed |= Worms->Leads();
	}
	if (Camera.IsValid() && !bFollowed)
	{
		const FStageView Now = Camera->Now();
		const auto One = Again(TEXT("camera"));
		One->SetArrayField(TEXT("at"), Metres(Now.At));
		One->SetArrayField(TEXT("look"), Metres(Now.Look));
		One->SetNumberField(TEXT("fov"), Now.Fov);
		One->SetBoolField(TEXT("atOnce"), true);
	}
	if (IsPlanOpen())
	{
		const auto One = Again(TEXT("plan"));
		One->SetBoolField(TEXT("open"), true);
		One->SetBoolField(TEXT("interface"), !Plan->IsBare());
		if (const Stage::Plan::Board* Board = Plan->Drawing())
		{
			One->SetStringField(TEXT("sheet"), UTF8_TO_TCHAR(Stage::Plan::NameOf(Board->On())));
			if (const Stage::Plan::Reading* Picked = Board->Picked()) One->SetStringField(TEXT("code"), UTF8_TO_TCHAR(Picked->Code.c_str()));
		}
	}
	else if (Overlay->IsPaused()) Again(TEXT("pause"))->SetBoolField(TEXT("on"), true);
	FString Text;
	FJsonSerializer::Serialize(All, TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Text));
	return FFileHelper::SaveStringToFile(Text, *(ControlFolder() / TEXT("resume.json")), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

void FStageControl::Recall()
{
	if (Recalled.IsEmpty() || FStagePlace::IsLeaving()) return;
	const double Since = FPlatformTime::Seconds() - Began;
	if (Since < (bRecallLate ? RecallAtLast : RecallAfter) || (Show.IsValid() && Show->Demos().IsEmpty() && Since < GiveUp)) return; // the light demos have no names yet
	const TSharedPtr<FJsonObject>* First = nullptr;
	if (FString Wanted; Recalled[0]->TryGetObject(First) && (*First)->GetStringField(TEXT("do")) == TEXT("place") && (*First)->TryGetStringField(TEXT("name"), Wanted))
	{
		Recalled.RemoveAt(0);
		FStagePlace::Go(FStagePlace::Find(Wanted)); // the rest is asked there, by the one that comes after this
		if (FStagePlace::IsLeaving()) return;
	}
	if (!bRecallLate) Overlay->ClearView(); // the help shows at every other start
	TArray<TSharedPtr<FJsonValue>> Rest;
	for (const TSharedPtr<FJsonValue>& One : Recalled)
	{
		const TSharedPtr<FJsonObject>* Ask = nullptr;
		FString Name;
		if (!One->TryGetObject(Ask) || !(*Ask)->TryGetStringField(TEXT("do"), Name)) continue;
		if (!bRecallLate && (Name == TEXT("plan") || Name == TEXT("pause")))
		{
			Rest.Add(One); // they stop the picture, which first has to show the rest
			continue;
		}
		const TSharedRef<FJsonObject> Ignored = MakeShared<FJsonObject>();
		if (const FKnown* Its = Known.Find(Name)) Its->Do(**Ask, *Ignored); // a setting that the new version no longer has is left out
	}
	Recalled = MoveTemp(Rest);
	bRecallLate = true;
}

// ---- Pictures ----
FString FStageControl::BeginPicture(const FJsonObject& Ask, int32 For)
{
	if (PictureFor) return TEXT("Another picture is being taken. Try again in a moment");
	FStageView View;
	FString Wrong;
	bButtons = false;
	Ask.TryGetBoolField(TEXT("buttons"), bButtons);
	if (ViewOf(Ask, View, Wrong))
	{
		ToStage();
		Overlay->LookFrom(View, true);
	}
	else if (!Wrong.IsEmpty()) return Wrong;
	else if (Overlay->IsPaused() && !bButtons && !IsPlanOpen()) return TEXT("The scene is paused. Let it go on first, or name a view");
	double Wait = Settle;
	Ask.TryGetNumberField(TEXT("wait"), Wait);
	PictureFor = For;
	PictureAt = FPlatformTime::Seconds() + FMath::Clamp(Wait, .1, LongestSettle);
	PictureEnds = PictureAt + GiveUp;
	return FString();
}

void FStageControl::Captured(int32 Width, int32 Height, const TArray<FColor>& Pixels)
{
	if (!PictureFor) return;
	const TSharedRef<FJsonObject> Out = MakeShared<FJsonObject>();
	if (Width <= 0 || Height <= 0 || Pixels.Num() != Width * Height)
	{
		EndPicture(TEXT("The picture is empty"), Out);
		return;
	}
	TArray<FColor> Small;
	const bool bShrink = Width > WidestPicture;
	const int32 Wide = bShrink ? WidestPicture : Width, High = bShrink ? FMath::Max(1, Height * WidestPicture / Width) : Height;
	if (bShrink)
	{
		Small.SetNumUninitialized(Wide * High);
		FImageUtils::ImageResize(Width, Height, Pixels, Wide, High, Small, false);
	}
	TArray64<uint8> Jpeg;
	if (!FImageUtils::CompressImage(Jpeg, TEXT("jpg"), FImageView((bShrink ? Small : Pixels).GetData(), Wide, High), PictureQuality) || Jpeg.IsEmpty())
	{
		EndPicture(TEXT("The picture could not be packed"), Out);
		return;
	}
	LastPicture = FIntPoint(Wide, High);
	Out->SetNumberField(TEXT("wide"), Wide);
	Out->SetNumberField(TEXT("high"), High);
	Out->SetStringField(TEXT("jpeg"), FBase64::Encode(Jpeg.GetData(), uint32(Jpeg.Num())));
	EndPicture(FString(), Out);
}

void FStageControl::EndPicture(const FString& Problem, const TSharedRef<FJsonObject>& Out)
{
	UGameViewportClient::OnScreenshotCaptured().Remove(Capturing);
	Capturing.Reset();
	Turn.Did(PictureBy, FPlatformTime::Seconds());
	if (Door) Send(PictureFor, Problem, Out);
	PictureFor = 0;
}
