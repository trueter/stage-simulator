// Between the views of the camera and the poses that Flight.h counts with.
#pragma once

#include "CoreMinimal.h"
#include "Flight.h"
#include "StageData.h"

inline Stage::FlightPose PoseOf(const FStageView& View)
{
	const FVector To = View.Look - View.At;
	return {View.At.X / 100, View.At.Z / 100, View.At.Y / 100, FMath::Atan2(To.X, To.Y), FMath::Atan2(To.Z, FMath::Sqrt(To.X * To.X + To.Y * To.Y)), View.Fov};
}

inline FStageView LookFrom(const Stage::FlightPose& Pose)
{
	constexpr double LooksAhead = 900; // centimetres, to the point that the camera turns round when somebody takes it
	FStageView View;
	View.At = FVector(Pose.X, Pose.Z, Pose.Y) * 100;
	View.Look = View.At + FVector(FMath::Sin(Pose.Pan) * FMath::Cos(Pose.Tilt), FMath::Cos(Pose.Pan) * FMath::Cos(Pose.Tilt), FMath::Sin(Pose.Tilt)) * LooksAhead;
	View.Fov = Pose.Lens;
	return View;
}
