// Shows light data on the stage: on the LEDs, and as light around them.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "DemoPlayer.h"
#include "LightLook.h"
#include "LinkIn.h"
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

	/** One line about the light data, for people. bGood: it is arriving. */
	FText Status(bool& bGood);

	/** The light programs that can play without light data, the first one being all in turn. Empty for a moment at the start. */
	const TArray<FText>& Demos();
	/** Plays a program from Demos, or shows the planned colours for -1. Light data that arrives takes over again. */
	void Pick(int32 Demo);
	/** The lights come on one after the other while the stage opens: the second of that, or -1 when all are on. Light data does not wait for it. */
	void Open(double Second);
	/** A light demo plays, and its first frame is there. */
	bool IsDrawn() const { return Player && Player->Showing() >= 0; }
	/** Shows one frame for good, colours that somebody chose. Light data that arrives takes over again. */
	void Paint(const std::vector<uint8_t>& Frame);
	/** The frame that shows now, with what somebody checks on top. */
	const std::vector<uint8_t>& Shown() const { return bChecked ? Checked : Newest; }
	/** The same without the check. */
	const std::vector<uint8_t>& Unchecked() const { return Newest; }
	/** What the light demo projects on the tent, or null if none plays. Light data has nothing for it. */
	const Stage::Tent* OnTent() const { return bLive || Choice < 0 || Checks.HidesTent() ? nullptr : &Video; }
	/** What was picked last, or -1. */
	int32 Picked() const { return Choice; }
	/** How often something was picked: whoever picked something can see that somebody else did since. */
	uint32 Picks() const { return Picking + Looks.Picks(); }
	/** Brightness, speed and patterns that people have chosen for all light demos. */
	FLightLook& Look() { return Looks; }
	/** Somebody plays the lights live, with the buttons of LivePanel.h, or stops that. Ends the demo flight; a light demo, a pattern, the flight or light data from outside end it. */
	void PlayLive(bool bOn);
	/** Why nobody can play live now, for people: light data from outside always goes first. Empty if somebody can. */
	FText WhyNotLive() const;
	bool IsPlayedLive() const { return bPlayed; }
	/** Passes on what is pressed. What changes the light begins to play live, what is about the tempo does not. The light answers a few frames later. */
	void Press(Stage::Press What, double Value = 1);
	const Stage::LiveNow& PlayNow() const { return Playing; }
	/** Lets the lights follow the music that comes from there, and begins to play live. Nothing: they go on with the beat as it was. */
	void Listen(Stage::SoundFrom From);
	Stage::SoundFrom ListensTo() const { return Source; }
	/** Takes tempo and beat from the music programs that share them over Ableton Link, beside any sound, and begins to play live. */
	void UseLink(bool bOn);
	bool UsesLink() const { return Link.IsValid(); }
	/** The tempo comes from there just now. */
	bool IsLinked() const { return Link.IsValid() && Hears.Linked > 0; }
	/** What people should know about Link, and whether something is wrong with it. */
	FText LinkSays(bool& bWrong) const;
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
		int32 Mood = 0;
		FLinearColor Colours[3];
		bool bBuild = false; // something built up in it
	};
	/** The chapters since playing live began, the newest at the end. */
	const TArray<FChapter>& Chapters() const { return Story; }
	/** The debug view of HearsView.h is open. */
	bool bDebugs = false;
	/** The steady light to walk and work by shows. The laser is dark meanwhile, as on the stage page. */
	bool IsSafeLight() const { return bPlayed && Playing.Safe > 0; }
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
	/** Whoever receives it, for the view and the tools that look closer. Null before the stage is there. */
	Stage::Receiver* Input() const { return Receiver.Get(); }

	/** For the log: the milliseconds that new light took since the call before, and where it comes from. */
	double TakeLightMs();
	FString LightName();

	/** What the shader for all LEDs does, see StageLight/LedLight.h. */
	FString Shader() const;

private:
	void Show(const std::vector<uint8_t>& Plain);
	void Remember();

	const FStageData* Data = nullptr;
	TUniquePtr<Stage::Receiver> Receiver;
	TUniquePtr<Stage::DemoPlayer> Player;
	TUniquePtr<Stage::SoundIn> Sound; // hands what it hears to the Player, so it ends first
	TUniquePtr<Stage::LinkIn> Link;   // the same
	std::vector<uint8_t> Newest, Checked; // what plays or arrives, and the same with the check on top
	Stage::LightCheck Checks;
	FStageParts AllParts;
	Stage::Tent Video;
	Stage::LiveNow Playing;
	Stage::Heard Hears;
	Stage::SoundFrom Source = Stage::SoundFrom::Nothing;
	FText SoundTrouble;
	TArray<FHappened> Happened;
	TArray<FChapter> Story;
	uint32 Events = 0;
	FLightLook Looks;
	TArray<FText> DemoNames;
	int32 Choice = 0;
	uint32 Picking = 0;
	double LightMs = 0, DarkUntil = 0; // DarkUntil: in seconds of FPlatformTime
	bool bLive = false, bPaused = false, bPainted = false; // bLive: light data from outside
	bool bPlayed = false, bChecked = false; // bChecked: Checked is what shows
	uint32 PatternPicks = 0;
	TSharedPtr<FLedLight, ESPMode::ThreadSafe> OneShader; // for all lights that throw no shadow

	UPROPERTY() TObjectPtr<UTexture2D> Leds;
	UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> Lights;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Materials;
};
