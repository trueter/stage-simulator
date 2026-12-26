// What agents can do with the running app, through tools/mcp. Off until somebody turns it on with Control and K, or starts the app with -StageControl.
// Each question is one line of JSON such as {"do":"pause","on":true}. The answer is one line too: {"ok":true, ...} or {"error":"why not"}.
// A new feature of the app gets its own On(...) here, and its tool in tools/mcp/tools.ts. tools/mcp/mcp.test.ts checks that the two fit.
#pragma once

#include "ControlDoor.h"
#include "ControlTurn.h"
#include "CoreMinimal.h"
#include "UObject/WeakObjectPtr.h"

class AStageCamera;
class AStageAnimals;
class AStageCrowd;
class AStageFire;
class AStageFlight;
class AStageLaser;
class AStageTent;
class AStageShow;
class AStageSky;
class AStageWorms;
class FJsonObject;
class FPlanMode;
class SControlBox;
class SStageOverlay;
class FStageUpdate;
struct FStageData;
struct FStageView;

class FStageControl
{
public:
	FStageControl(const FStageData& InData, AStageCamera* InCamera, AStageShow* InShow, AStageSky* InSky, AStageLaser* InLaser, AStageTent* InTent, AStageCrowd* InCrowd, AStageAnimals* InAnimals, AStageFlight* InFlight, AStageWorms* InWorms, AStageFire* InFire, const TSharedRef<SStageOverlay>& InOverlay, const TSharedPtr<FPlanMode>& InPlan, const TSharedRef<FStageUpdate>& InUpdate);
	~FStageControl();

	bool IsOn() const { return Door.IsValid(); }
	void Toggle();
	/** Once in every frame. */
	void Tick();

private:
	/** Fills Out and gives back nothing, or gives back what went wrong. */
	using FDo = TFunction<FString(const FJsonObject& Ask, FJsonObject& Out)>;
	struct FKnown
	{
		FString Says;
		FDo Do;
	};
	/** Says: what the box shows meanwhile, and only the agent that has the turn may ask it. Nothing: everybody may, because it changes nothing. */
	void On(const TCHAR* Name, const TCHAR* Says, FDo Do) { Known.Add(Name, FKnown{FString(Says ? Says : TEXT("")), MoveTemp(Do)}); }

	void Answer(const Stage::ControlDoor::Question& Q);
	void Send(int32 To, const FString& Problem, const TSharedRef<FJsonObject>& Out);
	/** Who has the turn, and saying so. */
	void AddTurn();
	void SayTurn();
	void TurnStatus(const FJsonObject& Ask, FJsonObject& Out) const;
	static std::string WhoAsks(const FJsonObject& Ask);
	static bool MovesCamera(const FJsonObject& Ask);
	FString Status(FJsonObject& Out) const;
	void SkyStatus(FJsonObject& Out) const;
	void LaserStatus(FJsonObject& Out) const;
	void TentStatus(FJsonObject& Out) const;
	void LooksStatus(FJsonObject& Out) const;
	void LiveStatus(FJsonObject& Out) const;
	void CrowdStatus(FJsonObject& Out) const;
	void AnimalsStatus(FJsonObject& Out) const;
	void FlightStatus(FJsonObject& Out) const;
	void DuneStatus(FJsonObject& Out) const;
	void FireStatus(FJsonObject& Out) const;
	void FixtureStatus(FJsonObject& Out) const;
	void PartsStatus(FJsonObject& Out) const;
	void StarStatus(FJsonObject& Out) const;
	void UpdateStatus(FJsonObject& Out) const;
	void PlanStatus(FJsonObject& Out) const;
	bool IsPlanOpen() const;
	/** Closes plan mode, for whatever only shows on the stage. */
	void ToStage();
	/** Keys, mouse and letters, through the same events as from a hand. */
	void AddHand();
	void Listen(bool bAgain = false);
	/** Where a place in the last picture is on the screen. */
	bool OnScreen(const FJsonObject& Ask, const TCHAR* Name, FVector2D& Out) const;
	/** What plan mode can do: open and close, a measurement, a correction. */
	void AddPlan();
	/** The camera that a question names: a view, or a place to stand and one to look at, in metres. False with an empty Problem: it names none. */
	bool ViewOf(const FJsonObject& Ask, FStageView& Out, FString& Problem) const;

	/** A picture takes some frames, so its answer comes later than the others. */
	FString BeginPicture(const FJsonObject& Ask, int32 For);
	void Captured(int32 Width, int32 Height, const TArray<FColor>& Pixels);
	void EndPicture(const FString& Problem, const TSharedRef<FJsonObject>& Out);

	const FStageData& Data;
	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageShow> Show;
	TWeakObjectPtr<AStageSky> Sky;
	TWeakObjectPtr<AStageLaser> Laser;
	TWeakObjectPtr<AStageTent> Tent;
	TWeakObjectPtr<AStageCrowd> Crowd;
	TWeakObjectPtr<AStageAnimals> Animals;
	TWeakObjectPtr<AStageFlight> Flight;
	TWeakObjectPtr<AStageWorms> Worms;
	TWeakObjectPtr<AStageFire> Fire;
	TSharedRef<SStageOverlay> Overlay;
	TSharedPtr<FPlanMode> Plan;
	TSharedRef<FStageUpdate> Update;
	TMap<FString, FKnown> Known;
	TUniquePtr<Stage::ControlDoor> Door;
	Stage::ControlTurn Turn;
	TSharedPtr<SControlBox> Box;

	int32 PictureFor = 0;                 // who waits for one, or 0
	std::string PictureBy;
	bool bButtons = false;                // they are to be in it
	double PictureAt = 0, PictureEnds = 0; // seconds: when it is taken, and when to give up
	FIntPoint LastPicture = FIntPoint::ZeroValue; // its size
	FDelegateHandle Capturing;
};
