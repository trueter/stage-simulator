// A camera that turns round a point, like the one of the stage page. Every movement glides.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "StageCamera.generated.h"

struct FStageView;
class AStageShow;
class UCameraComponent;

UCLASS()
class AStageCamera : public APawn
{
	GENERATED_BODY()

public:
	AStageCamera();
	virtual void Tick(float Seconds) override;

	/** Views can hide parts of the stage, which the show knows. */
	void Begin(AStageShow* InShow);
	/** Flies to a view, or is there at once. */
	void GoTo(const FStageView& View, bool bAtOnce = false);
	/** Where it is now, without a name. */
	FStageView Now() const;
	/** The demo flight takes the camera, or the opening. A hand takes it back, and so does a view. bKeepHidden: what the view hides stays hidden. */
	void Lead(bool bIt, bool bKeepHidden = false);
	bool IsLed() const { return bLed; }
	/** There at once, while it is led. */
	void Put(const FStageView& View);
	/** Is at once where a hand has moved the drawing of plan mode to. What the view hides stays hidden. */
	void Join(const FStageView& Place);
	/** Turns towards a place from where it stands, but no closer to it than that. What the view hides stays hidden. */
	void LookAt(const FVector& Place, double Closest);
	/** All in shares of the height of the window. */
	void Turn(const FVector2D& By);
	void Move(const FVector2D& By);
	void LookAround(const FVector2D& By);
	/** Where a place shows, from the middle of the window to the right and down in shares of its height. False if it is behind the camera. */
	bool Sees(const FVector& Place, FVector2D& Out) const;
	/** True while the picture still glides. */
	bool IsMoving() const { return (bLed && bShifts) || Flight < 1 || !Shown.Eye().Equals(Goal.Eye(), .5) || !Shown.Ahead().Equals(Goal.Ahead(), .001); }
	/** More than 0 goes closer. 1 is one step of a mouse wheel. */
	void Zoom(double Steps);
	/** Ahead, to the right and up, each from -1 to 1. Holds until it is set again. */
	FVector Walk = FVector::ZeroVector;
	/** Shakes the picture, not the place that the camera has. Holds until it is set again. */
	FRotator Tremble = FRotator::ZeroRotator;

private:
	struct FPose
	{
		FVector Target = FVector(0, 0, 200); // the point that the camera turns round
		double Yaw = 0, Pitch = 0, Distance = 800, Fov = 50;
		FVector Home = FVector::ZeroVector; // where it stays near
		bool bHigh = false; // far above the whole city, with limits of its own

		FVector Ahead() const { return FRotator(Pitch, Yaw, 0).Vector(); }
		FVector Eye() const { return Target - Ahead() * Distance; }
		void Hold(); // keeps it above the ground and near the stage
	};
	void Take();
	void Hide(const TArray<FString>& Names);
	void Fly(const FStageView& View, bool bAtOnce);

	FPose Goal, Shown, From;
	double Flight = 1, FlightSeconds = 1; // Flight: 0 to 1; at 1 no flight is on
	bool bLed = false, bShifts = false; // bShifts: the last Put was another place than the one before
	TWeakObjectPtr<AStageShow> Show;

	UPROPERTY() TObjectPtr<UCameraComponent> Camera;
};
