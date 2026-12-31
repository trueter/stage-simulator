#include "StageDrums.h"

#include "Components/AudioComponent.h"
#include "HAL/PlatformTime.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundWaveProcedural.h"
#include "StageData.h"
#include "StageShow.h"

static constexpr int32 DrumRate = 48000;     // samples a second
static constexpr double DrumAttack = .006;   // seconds until it is loudest
static constexpr double DrumQuiet = .0006;   // a tone ends there, as on the page
static constexpr int32 DrumsAtOnce = 12;     // the oldest one ends when more sound

AStageDrums::AStageDrums() { PrimaryActorTick.bCanEverTick = true; }

void AStageDrums::Begin(const FStageData& InData, AStageShow* InShow)
{
	Data = &InData;
	Show = InShow;
}

int32 AStageDrums::Num() const { return Data ? Data->Pads.Num() : 0; }

TArray<uint8> AStageDrums::ToneOf(int32 Which) const
{
	const FStagePad& Pad = Data->Pads[Which];
	double Long = 0;
	for (const FVector& Ring : Pad.Rings) Long = FMath::Max(Long, Ring.Z);
	const int32 Count = int32(Long * DrumRate);
	TArray<uint8> Out;
	Out.SetNumUninitialized(Count * int32(sizeof(int16)));
	int16* const Samples = reinterpret_cast<int16*>(Out.GetData());
	for (int32 I = 0; I < Count; I++)
	{
		const double At = double(I) / DrumRate;
		double Sum = 0;
		for (const FVector& Ring : Pad.Rings) // how many times the note, how loud, how many seconds
		{
			if (At >= Ring.Z) continue;
			const double Loud = At < DrumAttack ? Ring.Y * At / DrumAttack : Ring.Y * FMath::Pow(DrumQuiet / Ring.Y, (At - DrumAttack) / (Ring.Z - DrumAttack));
			Sum += Loud * FMath::Sin(UE_DOUBLE_TWO_PI * Pad.Note * Ring.X * At);
		}
		Samples[I] = int16(FMath::Clamp(Sum, -1., 1.) * 32767);
	}
	return Out;
}

bool AStageDrums::Hit(int32 Which)
{
	if (!Data || !Data->Pads.IsValidIndex(Which)) return false;
	Beats++;
	if (Show.IsValid()) Show->Hit(Which);
	const TArray<uint8>& Tone = Tones.Contains(Which) ? Tones[Which] : Tones.Add(Which, ToneOf(Which));
	USoundWaveProcedural* Sound = NewObject<USoundWaveProcedural>(this);
	Sound->SetSampleRate(DrumRate);
	Sound->NumChannels = 1;
	Sound->Duration = float(Tone.Num()) / (DrumRate * sizeof(int16));
	Sound->SoundGroup = SOUNDGROUP_Default;
	Sound->bLooping = false;
	Sound->QueueAudio(Tone.GetData(), Tone.Num());
	if (Ringing.Num() >= DrumsAtOnce)
	{
		if (Ringing[0].Part.IsValid()) Ringing[0].Part->Stop();
		Ringing.RemoveAt(0);
	}
	if (UAudioComponent* Part = UGameplayStatics::SpawnSound2D(this, Sound)) Ringing.Add({Part, FPlatformTime::Seconds() + Sound->Duration}); // none on a computer without sound: the light still runs
	return true;
}

void AStageDrums::Tick(float Seconds)
{
	Super::Tick(Seconds);
	while (!Ringing.IsEmpty() && FPlatformTime::Seconds() > Ringing[0].Ends) // such a sound does not end by itself
	{
		if (Ringing[0].Part.IsValid()) Ringing[0].Part->Stop();
		Ringing.RemoveAt(0);
	}
}
