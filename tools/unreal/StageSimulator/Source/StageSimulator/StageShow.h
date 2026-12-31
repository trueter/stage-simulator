// Shows light data on the stage: on the LEDs, and as light around them.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "DemoPlayer.h"
#include "LightLook.h"
#include "LinkIn.h"
#include "Modes.h"
#include "NowPlaying.h"
#include "SavedSongs.h"
#include "SoundIn.h"
#include "StageData.h"
#include "StageShow.generated.h"

class FLedLight;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class UTexture2D;

UCLASS()
class AStageShow : public AActor
{
	GENERATED_BODY()

public:
	AStageShow();

	/** Makes the lights and starts to listen. The planned colours show until the first light data arrives. */
	void Begin(const FStageData& InData);
	virtual void Tick(float Seconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

	/** Who runs the lights now. */
	const Stage::WhoRuns& Runs() const { return Who; }
	/** Somebody chooses who does. A hand always wins, also over light data that arrives. Without any data yet, MadMapper leaves the light as it was. */
	void Run(Stage::Runner To);
	/** Whether this stage can be played live. A stage under Fun has only its programs. */
	bool HasLive() const;
	/** Gives the lights back to who had them before the data came. */
	void TakeBack();
	/** Whether light data takes the lights by itself when it arrives. */
	void LetTake(bool bMay) { Who.LetTake(bMay); }
	/** What the window always says about that, as the page does. */
	struct FState
	{
		FText Text, More;
		bool bWaits = false; // something waits for a person, or explains why it may be dark
		bool bTook = false;  // light data has just taken the lights, and they can go back
	};
	/** Flight: what the demo flight shows now, or empty. */
	FState State(const FText& Flight);
	/** The same in one line, for agents and tests. */
	FString StateLine(const FText& Flight = FText());
	/** What light data arrives, for people. */
	FText DataWords() const;

	/** The light programs that can play without light data, the first one being all in turn. Empty for a moment at the start. */
	const TArray<FText>& Demos();
	/** Plays a program from Demos, or shows the planned colours for -1. The demo has the lights then. */
	void Pick(int32 Demo);
	/** The lights come on one after the other while the stage opens: the second of that, or -1 when all are on. Light data does not wait for it. */
	void Open(double Second);
	/** A light demo plays, and its first frame is there. */
	bool IsDrawn() const { return Player && Player->Showing() >= 0; }
	/** Shows one frame for good, colours that somebody chose. */
	void Paint(const std::vector<uint8_t>& Frame);
	/** The frame that shows now, with what somebody checks on top. */
	const std::vector<uint8_t>& Shown() const { return bChecked ? Checked : Newest; }
	/** The same without the check. */
	const std::vector<uint8_t>& Unchecked() const { return Newest; }
	/** What the light demo projects on the tent, or null if none plays. Light data has nothing for it. */
	const Stage::Tent* OnTent() const { return !DrawsPlayer() || Checks.HidesTent() ? nullptr : &Video; }
	/** What was picked last, or -1. */
	int32 Picked() const { return Choice; }
	/** How often something was picked: whoever picked something can see that somebody else did since. */
	uint32 Picks() const { return Picking + Looks.Picks(); }
	/** Brightness, speed and patterns that people have chosen for all light demos. */
	FLightLook& Look() { return Looks; }
	/** Live or Autopilot: the lights go with the beat. A light demo, a pattern or the flight end that. */
	bool IsPlayedLive() const { return bPlayed; }
	/** Passes on what is pressed. What changes the light begins Live if nobody plays yet, what is about the tempo does not. The light answers a few frames later. */
	void Press(Stage::Press What, double Value = 1);
	/** Somebody hits a drum, counted from 0. The light demos of such a stage answer it with light, all but "Lights off". Without a demo it only sounds. */
	void Hit(int32 Drum);
	const Stage::LiveNow& PlayNow() const { return Playing; }
	/** Lets the lights follow the music that comes from there: that is the autopilot. Nothing: they go on with the beat as it was. */
	void Listen(Stage::SoundFrom From);
	Stage::SoundFrom ListensTo() const { return Source; }
	/** Takes tempo and beat from the music programs that share them over Ableton Link, beside any sound. That is the autopilot too. */
	void UseLink(bool bOn);
	bool UsesLink() const { return Link.IsValid(); }
	/** The tempo comes from there just now. */
	bool IsLinked() const { return Link.IsValid() && Hears.Linked > 0; }
	/** What people should know about Link, and whether something is wrong with it. */
	FText LinkSays(bool& bWrong) const;
	/** While Spotify plays a song that rekordbox has analysed, its saved beat and chapters lead the lights, as long as the autopilot listens to the computer or the microphone. For building and testing at home: not in a released version, see AStageLyrics::IsHere. In developer mode it stays as somebody left it.
	 *  Only while it is on does the app ask Spotify for the song, and look into rekordbox's folder. It changes nothing in either. */
	void UseSaved(bool bOn);
	bool UsesSaved() const { return Ears != nullptr; }
	/** They lead just now. */
	bool IsSavedLeading() const { return bPlayed && UsesSaved() && Hears.Known > 0; }
	/** What it does, for people. */
	FString SavedState() const;
	/** How many chapters the song that plays now has, or 0. */
	int32 SavedCount() const { return Player && Asked > 0 ? FMath::Max(0, Player->ChaptersOf(Asked)) : 0; }
	/** What people should know about the sound, and whether something is wrong with it. */
	FText SoundSays(bool& bWrong) const;
	const Stage::Heard& HeardNow() const { return Hears; }
	/** Something that happened while somebody played live, for the debug view. Sign: a short word for it, or empty. */
	struct FHappened
	{
		FString Clock, What, Sign;
		bool bByHand = false;
	};
	/** The last few, the newest at the end. */
	const TArray<FHappened>& LastEvents() const { return Happened; }
	/** How many there have been. */
	uint32 EventCount() const { return Events; }
	/** Something that held for a while when somebody played live: a level, a moment or the safe light. */
	struct FChapter
	{
		double At = 0; // when it began, in seconds of FPlatformTime
		FString Name;
		FString Shows; // the look of this level. Another part of the song has another one, and a refrain the same as before
		int32 Mood = 0;
		float Beats = 0; // for so many it has lasted. When the count begins anew, so does a chapter
		FLinearColor Colours[3];
		bool bBuild = false; // something built up in it
	};
	/** The chapters since playing live began, the newest at the end. */
	const TArray<FChapter>& Chapters() const { return Story; }
	/** The debug view of HearsView.h is open. It shows only what the autopilot hears and does. */
	bool bDebugs = false;
	/** The steady light to walk and work by shows. The laser is dark meanwhile, as on the stage page. */
	bool IsSafeLight() const { return bPlayed && Playing.Safe > 0; }
	/** Somebody holds the blackout: everything is dark, also the laser, and the show goes on unseen. */
	bool IsBlackout() const { return bPlayed && Playing.Dark > 0; }
	/** The light that somebody checks, and what of it shows, on top of everything else. */
	Stage::LightCheck& Check() { return Checks; }
	const Stage::LightCheck& Check() const { return Checks; }
	/** The parts of the stage that somebody or a view hides. */
	FStageParts& Parts() { return AllParts; }
	const FStageParts& Parts() const { return AllParts; }
	/** Whether light data arrives for that light, for people. Empty if none is chosen. */
	FText DataSays() const;
	/** Where the pixel is that runs along it, for people. */
	FText ChaseSays() const;
	/** What is dark or runs because of it, for people, or empty. */
	FText CheckSays() const;
	/** Why some of that has nothing to do now, for people, or empty. */
	FText LookNote() const;
	/** Leaves the light as it is until it is called with false. */
	void Pause(bool bOn);
	/** The light demo stands still, but another one can be picked and shows at once. Light data goes on. */
	void Hold(bool bOn);

	/** The light data that comes in, in numbers. */
	Stage::Status Incoming() const { return Receiver ? Receiver->Now() : Stage::Status(); }
	bool IsDataArriving() const;
	/** Light data from outside is what shows, also while the sender is quiet. */
	bool IsFromOutside() const { return bLive; }
	/** Whoever receives it, for the view and the tools that look closer. Null before the stage is there. */
	Stage::Receiver* Input() const { return Receiver.Get(); }

	/** For the log: the milliseconds that new light took since the call before, and where it comes from. */
	double TakeLightMs();
	FString LightName();

	/** What the shader for all LEDs does, see StageLight/LedLight.h. */
	FString Shader() const;

private:
	void Show(const std::vector<uint8_t>& Plain);
	/** Does what goes with another one who runs the lights. */
	void Change();
	/** Somebody or something begins to play with the beat, by hand or as the autopilot. */
	void BeginPlaying(bool bByItself);
	void StopPlaying();
	/** The demos or somebody who plays draw the light, not light data and not a still picture. */
	bool DrawsPlayer() const { return !bLive && (bPlayed || Choice >= 0); }
	/** What the Player is to play now, or -1. */
	int32 Plays() const { return bPaused || !DrawsPlayer() ? -1 : FMath::Max(0, Choice); }
	void Remember();
	/** Looks which song Spotify plays, and tells the Player where in it. */
	void FollowSaved();

	const FStageData* Data = nullptr;
	TUniquePtr<Stage::Receiver> Receiver;
	TUniquePtr<Stage::DemoPlayer> Player;
	TUniquePtr<Stage::SoundIn> Sound; // hands what it hears to the Player, so it ends first
	TUniquePtr<Stage::LinkIn> Link;   // the same
	std::vector<uint8_t> Newest, Checked; // what plays or arrives, and the same as it shows, with the check on top and without the lights that the theme takes off
	std::vector<uint8_t> Arrived, Painted; // the last light data, whoever runs the lights, and the colours of an agent
	Stage::WhoRuns Who;
	Stage::LightCheck Checks;
	FStageParts AllParts;
	struct FRun
	{
		int32 From = 0, Num = 0;
	};
	TArray<FRun> Dark; // the bytes of a frame that belong to lights which the theme does without
	int32 Wears = 0;   // the theme that this is for
	/** The theme takes parts of the stage off, or brings them back. */
	void Dress();
	Stage::Tent Video;
	Stage::LiveNow Playing;
	Stage::Heard Hears;
	Stage::SoundFrom Source = Stage::SoundFrom::Nothing, Kept = Stage::SoundFrom::Nothing; // Kept: what the autopilot goes on with after MadMapper
	bool bKeptLink = false;
	std::shared_ptr<Stage::NowPlaying> Ears; // knows the song, while the saved chapters are on
	TUniquePtr<Stage::SavedSongs> Library;
	Stage::SavedSong::State Has = Stage::SavedSong::State::Looking; // for that song
	std::string SongId;
	int32 Song = 0, Asked = 0; // a number for each song, and the one whose files the Player has, or 0
	FText SoundTrouble;
	TArray<FHappened> Happened;
	TArray<FChapter> Story;
	uint32 Events = 0;
	FLightLook Looks;
	TArray<FText> DemoNames;
	int32 Choice = 0;
	uint32 Picking = 0;
	double LightMs = 0, DarkUntil = 0, TookAt = -100; // the last two in seconds of FPlatformTime
	bool bLive = false, bPaused = false, bPainted = false; // bLive: light data from outside shows
	bool bPlayed = false, bChecked = false, bHasData = false; // bChecked: Checked is what shows, not Newest. bHasData: some light data has arrived since the start
	uint32 PatternPicks = 0;
	TSharedPtr<FLedLight, ESPMode::ThreadSafe> OneShader; // for all lights that throw no shadow

	UPROPERTY() TObjectPtr<UTexture2D> Leds;
	UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> Lights;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Materials;
};
