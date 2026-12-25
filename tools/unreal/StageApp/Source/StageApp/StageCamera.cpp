#include "StageCamera.h"

#include "Camera/CameraComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "StageData.h"

static constexpr double Floor = 30, Nearest = 60, Furthest = 6000, FlightSeconds = 1.1;

AStageCamera::AStageCamera()
{
	PrimaryActorTick.bCanEverTick = true;
	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	RootComponent = Camera;
	Camera->bConstrainAspectRatio = false;
	Camera->bUsePawnControlRotation = false;
}

void AStageCamera::FPose::Hold()
{
	Target.X = FMath::Clamp(Target.X, -6000., 6000.);
	Target.Y = FMath::Clamp(Target.Y, -6000., 6000.);
	Target.Z = FMath::Clamp(Target.Z, Floor + 10, 2000.);
	Distance = FMath::Clamp(Distance, Nearest, Furthest);
	const double Highest = FMath::RadiansToDegrees(FMath::Asin(FMath::Min(1., (Target.Z - Floor) / Distance))); // looking up from the ground
	Pitch = FMath::Clamp(Pitch, -89., FMath::Min(77., Highest));
}

/** Somebody takes the camera: a flight ends where it is. */
void AStageCamera::Take()
{
	if (Flight < 1)
	{
		Goal = Shown;
		Flight = 1;
	}
}

void AStageCamera::GoTo(const FStageView& View, bool bAtOnce)
{
	const FVector Way = View.Look - View.At;
	const FRotator Facing = Way.Rotation();
	Goal.Target = View.Look;
	Goal.Distance = Way.Size();
	Goal.Pitch = Facing.Pitch;
	Goal.Yaw = Shown.Yaw + FMath::FindDeltaAngleDegrees(Shown.Yaw, Facing.Yaw); // the short way round
	Goal.Fov = View.Fov;
	Goal.Hold();
	From = Shown;
	Flight = bAtOnce ? 1 : 0;
	if (bAtOnce) Shown = Goal;
}

FStageView AStageCamera::Now() const { return {FString(), Shown.Eye(), Shown.Target, Shown.Fov}; }

void AStageCamera::Turn(const FVector2D& By)
{
	Take();
	Goal.Yaw += By.X * 360;
	Goal.Pitch -= By.Y * 360;
	Goal.Hold();
}

void AStageCamera::Move(const FVector2D& By)
{
	Take();
	const FRotationMatrix Axes(FRotator(Goal.Pitch, Goal.Yaw, 0));
	const double High = 2 * Goal.Distance * FMath::Tan(FMath::DegreesToRadians(Goal.Fov / 2)); // what the window shows at the target
	Goal.Target += (-Axes.GetUnitAxis(EAxis::Y) * By.X + Axes.GetUnitAxis(EAxis::Z) * By.Y) * High;
	Goal.Hold();
}

void AStageCamera::LookAround(const FVector2D& By)
{
	Take();
	const FVector Eye = Goal.Eye();
	Goal.Yaw += By.X * Goal.Fov * 1.5;
	Goal.Pitch = FMath::Clamp(Goal.Pitch - By.Y * Goal.Fov * 1.5, -89., 77.);
	Goal.Target = Eye + Goal.Ahead() * Goal.Distance;
	Goal.Hold();
}

void AStageCamera::Zoom(double Steps)
{
	Take();
	const double Wanted = Goal.Distance * FMath::Pow(.9, Steps);
	if (Wanted < Nearest) Goal.Target += Goal.Ahead() * FMath::Min(15 * Steps, 100.); // close to the point: go on past it, so that it never feels stuck
	Goal.Distance = Wanted;
	Goal.Hold();
}

void AStageCamera::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Walk.IsZero())
	{
		Take();
		const FRotationMatrix Level(FRotator(0, Goal.Yaw, 0));
		const double Speed = FMath::Clamp(Goal.Distance * .6, 150., 1500.); // centimetres a second
		Goal.Target += (Level.GetUnitAxis(EAxis::X) * Walk.X + Level.GetUnitAxis(EAxis::Y) * Walk.Y + FVector::UpVector * Walk.Z) * Speed * Seconds;
		Goal.Hold();
	}
	if (Flight < 1)
	{
		Flight = FMath::Min(1., Flight + Seconds / FlightSeconds);
		const double K = FMath::InterpEaseInOut(0., 1., Flight, 2.5);
		const FVector Eye = FMath::Lerp(From.Eye(), Goal.Eye(), K);
		Shown.Yaw = FMath::Lerp(From.Yaw, Goal.Yaw, K);
		Shown.Pitch = FMath::Lerp(From.Pitch, Goal.Pitch, K);
		Shown.Distance = FMath::Lerp(From.Distance, Goal.Distance, K);
		Shown.Fov = FMath::Lerp(From.Fov, Goal.Fov, K);
		Shown.Target = Eye + Shown.Ahead() * Shown.Distance;
	}
	else
	{
		const double K = 1 - FMath::Exp(-Seconds * 14.);
		Shown.Target = FMath::Lerp(Shown.Target, Goal.Target, K);
		Shown.Yaw = FMath::Lerp(Shown.Yaw, Goal.Yaw, K);
		Shown.Pitch = FMath::Lerp(Shown.Pitch, Goal.Pitch, K);
		Shown.Distance = FMath::Lerp(Shown.Distance, Goal.Distance, K);
		Shown.Fov = FMath::Lerp(Shown.Fov, Goal.Fov, K);
	}
	FVector Eye = Shown.Eye();
	Eye.Z = FMath::Max(Eye.Z, Floor);
	SetActorLocationAndRotation(Eye, FRotator(Shown.Pitch, Shown.Yaw, 0));

	FVector2D Window(16, 9);
	if (const UGameViewportClient* View = GetWorld()->GetGameViewport()) View->GetViewportSize(Window);
	if (Window.X > 0 && Window.Y > 0) // Unreal wants the angle from left to right
		Camera->SetFieldOfView(float(FMath::RadiansToDegrees(2 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(Shown.Fov / 2)) * Window.X / Window.Y))));
}
