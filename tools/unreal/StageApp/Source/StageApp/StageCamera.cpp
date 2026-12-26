#include "StageCamera.h"

#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "StageData.h"

static constexpr double Floor = 30, Nearest = 60, Furthest = 6000;
// High above the city: how close and how far, how far to the side, and it keeps looking down, because the sky and the mountains only look right from the ground
static constexpr double HighNearest = 6000, HighFurthest = 260000, HighAside = 300000, HighFlattest = -43;
static constexpr double ShortFlight = 1.1, LongFlight = 2.6, FarAway = 20000; // seconds, and how far it is to a view that takes longer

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
	const double Aside = bHigh ? HighAside : 6000;
	Target.X = FMath::Clamp(Target.X, Home.X - Aside, Home.X + Aside);
	Target.Y = FMath::Clamp(Target.Y, Home.Y - Aside, Home.Y + Aside);
	Target.Z = FMath::Clamp(Target.Z, Floor + 10, 2000.);
	Distance = FMath::Clamp(Distance, bHigh ? HighNearest : Nearest, bHigh ? HighFurthest : Furthest);
	if (bHigh)
	{
		Pitch = FMath::Clamp(Pitch, -89., HighFlattest);
		return;
	}
	const double Highest = FMath::RadiansToDegrees(FMath::Asin(FMath::Min(1., (Target.Z - Floor) / Distance))); // looking up from the ground
	Pitch = FMath::Clamp(Pitch, -89., FMath::Min(77., Highest));
}

/** Somebody takes the camera: a flight ends where it is. */
void AStageCamera::Take()
{
	bLed = false;
	if (Flight < 1)
	{
		Goal = Shown;
		Flight = 1;
	}
}

void AStageCamera::Lead(bool bIt)
{
	if (bIt)
	{
		Take();
		Hide({});
	}
	bLed = bIt;
}

void AStageCamera::Put(const FStageView& View)
{
	if (!bLed) return;
	const FVector Way = View.Look - View.At;
	const FRotator Facing = Way.Rotation();
	FPose Next;
	Next.Target = View.Look;
	Next.Distance = Way.Size();
	Next.Pitch = Facing.Pitch;
	Next.Yaw = Facing.Yaw;
	Next.Fov = View.Fov;
	bShifts = !Next.Eye().Equals(Shown.Eye(), .01) || !Next.Ahead().Equals(Shown.Ahead(), 1e-5);
	Goal = Shown = Next;
}

void AStageCamera::GoTo(const FStageView& View, bool bAtOnce)
{
	bLed = false;
	const FVector Way = View.Look - View.At;
	const FRotator Facing = Way.Rotation();
	Goal.Target = View.Look;
	Goal.Distance = Way.Size();
	Goal.Pitch = Facing.Pitch;
	Goal.Yaw = Shown.Yaw + FMath::FindDeltaAngleDegrees(Shown.Yaw, Facing.Yaw); // the short way round
	Goal.Fov = View.Fov;
	Goal.bHigh = View.bHigh;
	Goal.Home = View.Home;
	Goal.Hold();
	Hide(View.Hide);
	From = Shown;
	Shown.bHigh = Goal.bHigh;
	Shown.Home = Goal.Home;
	FlightSeconds = FVector::Dist(From.Eye(), Goal.Eye()) > FarAway ? LongFlight : ShortFlight;
	Flight = bAtOnce ? 1 : 0;
	if (bAtOnce) Shown = Goal;
}

void AStageCamera::Join(const FStageView& Place)
{
	FStageView View = Place;
	View.Hide = Away;
	GoTo(View, true);
}

void AStageCamera::LookAt(const FVector& Place, double Closest)
{
	FStageView View = Now();
	const FVector Way = View.At - Place;
	if (Way.Size() < Closest) View.At = Place + Way.GetSafeNormal(UE_SMALL_NUMBER, FVector(0, 1, 0)) * Closest;
	View.Look = Place;
	View.Hide = Away;
	GoTo(View);
}

/** Takes away what would be in the way, such as the tent from above, until the next view. */
void AStageCamera::Hide(const TArray<FString>& Names)
{
	if (Names == Away) return;
	Away = Names;
	for (const TWeakObjectPtr<AActor>& Part : Gone)
		if (Part.IsValid()) Part->SetActorHiddenInGame(false);
	Gone.Reset();
	if (Names.IsEmpty()) return;
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
	{
		const UStaticMesh* Mesh = It->GetStaticMeshComponent()->GetStaticMesh();
		if (!Mesh || It->IsHidden() || !Names.ContainsByPredicate([Mesh](const FString& Name) { return Mesh->GetName().StartsWith(Name + TEXT("_")); })) continue;
		It->SetActorHiddenInGame(true);
		Gone.Add(*It);
	}
}

bool AStageCamera::Sees(const FVector& Place, FVector2D& Out) const
{
	const FVector There = GetActorRotation().UnrotateVector(Place - GetActorLocation()); // ahead, to the right, up
	if (There.X <= 1) return false;
	Out = FVector2D(There.Y, -There.Z) / (There.X * 2 * FMath::Tan(FMath::DegreesToRadians(Shown.Fov / 2)));
	return true;
}

FStageView AStageCamera::Now() const
{
	FStageView View;
	View.At = Shown.Eye();
	View.Look = Shown.Target;
	View.Fov = Shown.Fov;
	View.bHigh = Shown.bHigh;
	View.Home = Shown.Home;
	return View;
}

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
	if (Wanted < Nearest && !Goal.bHigh) Goal.Target += Goal.Ahead() * FMath::Min(15 * Steps, 100.); // close to the point: go on past it, so that it never feels stuck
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
		const double Speed = FMath::Clamp(Goal.Distance * .6, 150., Goal.bHigh ? HighFurthest : 1500.); // centimetres a second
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
	const FRotator Facing(Shown.Pitch, Shown.Yaw, 0);
	SetActorLocationAndRotation(Eye, Tremble.IsZero() ? Facing : (Facing.Quaternion() * Tremble.Quaternion()).Rotator());

	FVector2D Window(16, 9);
	if (const UGameViewportClient* View = GetWorld()->GetGameViewport()) View->GetViewportSize(Window);
	if (Window.X > 0 && Window.Y > 0)
	{
		// Unreal wants the angle from left to right, and the shape it is meant for: it works out the height with that, and would take 16 : 9 for every window
		Camera->SetAspectRatio(float(Window.X / Window.Y));
		Camera->SetFieldOfView(float(FMath::RadiansToDegrees(2 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(Shown.Fov / 2)) * Window.X / Window.Y))));
	}
}
