// Writes down every frame that took much longer than the ones before, and what was going on. For Control and G.
#pragma once

#include "Async/Future.h"
#include "CoreMinimal.h"

/** What the app knows about a frame, besides the times. */
struct FFrameFacts
{
	FString View;          // the camera's last button
	FString Light;         // the demo, or where the light data comes from
	double LightMs = 0;    // time for new colours on the LEDs and lights
	bool bMoving = false;  // the camera
	bool bInSight = true;
	bool bPaused = false;
};

class FFrameLog
{
public:
	~FFrameLog() { Stop(); }

	void Start();
	void Stop();
	bool IsOn() const { return bOn; }
	const FString& File() const { return Path; }
	int32 Drops() const { return Found; }

	/** Once in every frame. */
	void Frame(const FFrameFacts& Facts);
	/** Plan mode was open: the time since the last frame says nothing. */
	void Skip() { Last = 0; }

private:
	struct FTimes
	{
		double At = 0;
		float Whole = 0, Game = 0, Render = 0, Rhi = 0, Gpu = 0, Clean = 0, Light = 0;
		int32 Shaders = 0;
	};
	void Row(const TCHAR* Kind, const FTimes& T, const FFrameFacts& Facts, const FString& Why);
	void Write();
	static FString Reason(const FTimes& T, float Usual, const FFrameFacts& Facts);

	bool bOn = false, bWasInSight = true, bWasPaused = false;
	FString Path, Waiting, Programs;
	TFuture<FString> Look;
	double Began = 0, Last = 0, Written = 0, Summed = 0, CleanBegan = 0, CleanMs = 0;
	float Usual = 0;                 // the middle one of the last 120 frames, in milliseconds
	int32 Found = 0, FoundInSum = 0, After = 0;
	TArray<float> Recent, Sum;       // milliseconds
	TArray<FTimes> Before;           // the last few frames, for the way into a drop
	uint64_t Busy = 0, Ticks = 0;    // of the whole computer. Not uint64, which is another type on Linux
	float Computer = 0;              // percent of all processors, all programs together
	FDelegateHandle CleanStart, CleanEnd;
};
