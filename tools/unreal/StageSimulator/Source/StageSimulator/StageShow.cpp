#include "StageShow.h"

#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/Texture2D.h"
#include "EngineUtils.h"
#include "DevBar.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformProcess.h"
#include "LastPicked.h"
#include "LedLight.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/Parse.h"
#include "RHITypes.h"
#include "StageLyrics.h"
#include "StagePlace.h"

#define LOCTEXT_NAMESPACE "StageShow"

/** As in tuning.py. */
static const TStaticArray<float, 256>& Linear()
{
	static const TStaticArray<float, 256> Table = []
	{
		TStaticArray<float, 256> Out;
		for (int32 I = 0; I < 256; I++) Out[I] = FMath::Pow(I / 255.f, 2.2f);
		return Out;
	}();
	return Table;
}

AStageShow::AStageShow()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void AStageShow::Begin(const FStageData& InData)
{
	Data = &InData;
	Checks.Begin(Data->Fixtures);
	AllParts.Begin(GetWorld(), Data->Parts);

	Leds = UTexture2D::CreateTransient(Data->Wide, Data->Tall, PF_B8G8R8A8, TEXT("LEDs"));
	Leds->SRGB = true;
	Leds->AddressX = Leds->AddressY = TA_Clamp;
	Leds->UpdateResource();

	// StageSimulator/Scripts/level.py gave every shining surface a material whose name starts with Live_
	TMap<UMaterialInterface*, UMaterialInstanceDynamic*> Made;
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
	{
		UStaticMeshComponent* Mesh = It->GetStaticMeshComponent();
		for (int32 I = 0; I < Mesh->GetNumMaterials(); I++)
		{
			UMaterialInterface* Old = Mesh->GetMaterial(I);
			if (!Old || !Old->GetName().StartsWith(TEXT("Live_"))) continue;
			UMaterialInstanceDynamic*& New = Made.FindOrAdd(Old);
			if (!New)
			{
				New = UMaterialInstanceDynamic::Create(Old, this);
				New->SetTextureParameterValue(TEXT("LEDs"), Leds);
				Materials.Add(New);
			}
			Mesh->SetMaterial(I, New);
		}
	}

	TArray<FLedPlace> Places;
	for (const FStageLight& L : Data->Lights)
	{
		UPointLightComponent* Part = NewObject<UPointLightComponent>(this, FName(*L.Name));
		Part->SetMobility(EComponentMobility::Movable);
		Part->SetupAttachment(RootComponent);
		Part->SetRelativeLocation(L.At);
		Part->IntensityUnits = ELightUnits::Candelas;
		Part->Intensity = 0;
		Part->SourceRadius = L.Size;
		Part->AttenuationRadius = L.Reach;
		Part->CastShadows = L.bShadow;
		if (!L.bShadow)
		{
			Part->LightingChannels.bChannel2 = true; // FLedLight::Channel
			Places.Add({L.At, L.Reach, L.Size});
		}
		Part->RegisterComponent();
		Lights.Add(Part);
	}
	UE_LOG(LogTemp, Display, TEXT("STAGE %d lights, %d shining materials"), Lights.Num(), Materials.Num());

	OneShader = FSceneViewExtensions::NewExtension<FLedLight>(GetWorld(), Places);

	Newest = Data->Plan;
	Show(Newest);
	Stage::Options Options;
	FString Interface; // -StageInterface=127.0.0.1 keeps a test on this Mac
	if (FParse::Value(FCommandLine::Get(), TEXT("StageInterface="), Interface)) Options.Interface = TCHAR_TO_UTF8(*Interface);
	Receiver = MakeUnique<Stage::Receiver>(Data->Runs, Data->Size, Options);

	FString Script, Demo;
	FFileHelper::LoadFileToString(Script, *FStagePlace::File(TEXT("demos.js")));
	Player = MakeUnique<Stage::DemoPlayer>(TCHAR_TO_UTF8(*Script), Data->Size);
	const bool bGiven = FParse::Value(FCommandLine::Get(), TEXT("StageDemo="), Demo); // a number, or "off" for the planned colours
	Pick(!bGiven ? 1 : // the first program, as on the page, until the overlay knows what was picked last
		 Demo.IsNumeric() ? FCString::Atoi(*Demo) : -1);
}

void AStageShow::EndPlay(const EEndPlayReason::Type Reason)
{
	Sound.Reset(); // before the Player, which both call
	Link.Reset();
	Ears.reset();
	Library.Reset(); // waits for its thread too
	Receiver.Reset(); // both wait for their threads
	Player.Reset();
	OneShader.Reset();
	Super::EndPlay(Reason);
}

void AStageShow::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (bPaused || !Receiver) return;
	if (bPlayed && Looks.Picks() != PatternPicks) Run(Stage::Runner::Demo); // somebody picked a pattern, which only the demo has
	Looks.Follow(bPlayed ? Playing.Bpm : 0);
	Looks.Send(*Player);
	FollowSaved();
	bool bAgain = Checks.Tick(Seconds);
	if (Looks.Theme() != Wears)
	{
		Dress();
		bAgain = true;
	}
	const bool bNews = Receiver->Newest(Arrived);
	bHasData |= bNews;
	const Stage::Runner Was = Who.Now();
	Who.Data(Incoming().IsSending(), FPlatformTime::Seconds(), false); // never over for good: its last light stays, as with a real lamp
	if (Who.Now() != Was)
	{
		TookAt = FPlatformTime::Seconds();
		Change();
	}
	if (Who.Now() == Stage::Runner::MadMapper && bNews)
	{
		if (!bLive) Change(); // the first light data since somebody has given it the lights
		Newest = Arrived;
		bAgain = true;
	}
	else if (DrawsPlayer() && FPlatformTime::Seconds() >= DarkUntil && Player->Newest(Newest, Video, Playing, Hears))
	{
		bAgain = true;
		Remember();
	}
	if (bAgain) Show(Newest);
	for (const Stage::DemoPlayer::Event& One : Player->Events())
	{
		if (Happened.Num() >= 7) Happened.RemoveAt(0);
		Happened.Add({FDateTime::Now().ToString(TEXT("%H:%M:%S")), UTF8_TO_TCHAR(One.What.c_str()), UTF8_TO_TCHAR(One.Sign.c_str()), One.bByHand});
		Events++;
	}
	if (const FString Trouble = Sound ? FString(UTF8_TO_TCHAR(Sound->Problem().c_str())) : FString(); !Trouble.IsEmpty())
	{
		Listen(Stage::SoundFrom::Nothing);
		SoundTrouble = FText::FromString(Trouble);
	}
}

void AStageShow::Dress()
{
	Wears = Looks.Theme();
	const FStageTheme* Its = Looks.Worn();
	const TArray<FString> Without = Its ? Its->Without : TArray<FString>();
	AllParts.DoWithout(Without);
	Dark.Reset();
	for (const Stage::Fixture& One : Data->Fixtures)
		if (!One.bLaser && Without.Contains(FString(UTF8_TO_TCHAR(One.Group.c_str())))) Dark.Add({One.Out, One.Pixels * 3});
}

void AStageShow::Remember()
{
	if (!bPlayed || Playing.On <= 0) return;
	const FLivePlan& Plan = Looks.Live();
	const int32 Level = int32(Playing.Level), Moment = int32(Playing.Moment), Mood = int32(Playing.Mood);
	const FString Name = Playing.Safe > 0 ? FString(TEXT("Safe light")) : Plan.Moments.IsValidIndex(Moment) ? Plan.Moments[Moment].Name.ToString() : Plan.Levels.IsValidIndex(Level) ? Plan.Levels[Level].Name.ToString() : FString();
	const int32 Which = int32(Playing.Look);
	const FString Shows = Playing.Safe <= 0 && !Plan.Moments.IsValidIndex(Moment) && Plan.Levels.IsValidIndex(Level) && Plan.Levels[Level].Looks.IsValidIndex(Which) ? Plan.Levels[Level].Looks[Which].ToString() : FString();
	if (Story.IsEmpty() || Story.Last().Name != Name || Story.Last().Shows != Shows || Story.Last().Mood != Mood || Playing.Since < Story.Last().Beats)
	{
		if (Story.Num() >= 60) Story.RemoveAt(0);
		FChapter Next;
		Next.At = FPlatformTime::Seconds();
		Next.Name = Name;
		Next.Shows = Shows;
		Next.Mood = Mood;
		Story.Add(MoveTemp(Next));
	}
	Story.Last().Beats = Playing.Since;
	for (int32 I = 0; I < 3; I++) Story.Last().Colours[I] = FLinearColor::FromSRGBColor(FLinearColor(Playing.Colours[I][0], Playing.Colours[I][1], Playing.Colours[I][2]).ToFColor(false)); // the first frame may not have them yet
	if (Playing.Building > 0) Story.Last().bBuild = true;
}

const TArray<FText>& AStageShow::Demos()
{
	if (DemoNames.IsEmpty() && Player)
		for (const std::string& Name : Player->Names()) DemoNames.Add(FText::FromString(UTF8_TO_TCHAR(Name.c_str())));
	return DemoNames;
}

// ---- Who runs the lights ----
static constexpr double TellsFor = 20; // seconds that the window says that light data has just taken the lights

bool AStageShow::HasLive() const { return !Looks.Live().Levels.IsEmpty(); }

void AStageShow::Run(Stage::Runner To)
{
	if (!HasLive() && (To == Stage::Runner::Live || To == Stage::Runner::Autopilot)) return; // a stage under Fun has only its programs
	const Stage::Runner Was = Who.Now();
	Who.Pick(To);
	if (Who.Now() == Was) return;
	if (To != Stage::Runner::Demo) Picking++; // the demo flight sees that and ends
	Change();
}

void AStageShow::TakeBack()
{
	const Stage::Runner Was = Who.Now();
	Who.TakeBack();
	if (Who.Now() != Was) Change();
}

void AStageShow::Change()
{
	const Stage::Runner Now = Who.Now();
	bLive = Now == Stage::Runner::MadMapper && bHasData;
	if (Now == Stage::Runner::Live || Now == Stage::Runner::Autopilot) return BeginPlaying(Now == Stage::Runner::Autopilot);
	Kept = Now == Stage::Runner::MadMapper ? Source : Stage::SoundFrom::Nothing;
	bKeptLink = Now == Stage::Runner::MadMapper && UsesLink();
	StopPlaying();
	if (Player) Player->Play(Plays());
	if (DrawsPlayer()) return;
	Newest = bLive ? Arrived : bPainted ? Painted : Data->Plan;
	Show(Newest);
}

void AStageShow::BeginPlaying(bool bByItself)
{
	if (!Player) return;
	const bool bBegins = !bPlayed;
	bPlayed = true;
	PatternPicks = Looks.Picks();
	if (bBegins)
	{
		Playing.On = 0; // until the first frame of it arrives
		Story.Reset();
		Player->PlayLive(true);
		Player->Play(Plays());
		Player->Give(Stage::Press::Level, FMath::Min(1, Looks.Live().Levels.Num() - 1)); // the second level, as on the page
	}
	if (bByItself && IsBlackout()) Player->Give(Stage::Press::Blackout, 0); // its button is only in Live
	if (!bByItself) // no sound leads any more, and nothing changes that a hand does not change
	{
		Listen(Stage::SoundFrom::Nothing);
		UseLink(false);
	}
	Player->Give(Stage::Press::Auto, bByItself);
	Player->Give(Stage::Press::Follow, bByItself);
	const Stage::SoundFrom Again = Kept;
	const bool bLinkAgain = bKeptLink;
	Kept = Stage::SoundFrom::Nothing;
	bKeptLink = false;
	if (bByItself && Again != Stage::SoundFrom::Nothing) Listen(Again);
	if (bByItself && bLinkAgain) UseLink(true);
}

void AStageShow::StopPlaying()
{
	if (!bPlayed) return;
	Listen(Stage::SoundFrom::Nothing);
	UseLink(false);
	bPlayed = false;
	Playing.On = 0;
	Story.Reset();
	if (Player) Player->PlayLive(false);
}

void AStageShow::Listen(Stage::SoundFrom From)
{
	if (!Player || (From != Stage::SoundFrom::Nothing && !HasLive())) return;
	if (From != Stage::SoundFrom::Nothing) Run(Stage::Runner::Autopilot);
	Sound.Reset();
	SoundTrouble = FText();
	Source = From;
	Player->ListenTo(From);
	if (From == Stage::SoundFrom::Computer || From == Stage::SoundFrom::Microphone)
		Sound = MakeUnique<Stage::SoundIn>(From, [To = Player.Get()](const float* Samples, size_t Count, double Rate) { To->Hear(Samples, Count, Rate); });
}

void AStageShow::UseLink(bool bOn)
{
	if (!Player || bOn == UsesLink() || (bOn && !HasLive())) return;
	Link.Reset();
	if (bOn) Run(Stage::Runner::Autopilot);
	Player->UseLink(bOn);
	if (!bOn) return;
	Link = MakeUnique<Stage::LinkIn>([To = Player.Get()](const Stage::LinkNow& Says) { To->TellLink(Says); });
}

// ---- Songs from Spotify that rekordbox knows ----
/** Whether rekordbox can have it under this number. Windows knows only names. */
static bool IsFromSpotify(const std::string& Id) { return Id.compare(0, 14, "spotify:track:") == 0; }

void AStageShow::UseSaved(bool bOn)
{
	bOn &= AStageLyrics::IsHere();
	FLastPicked::Keep(FLastPicked::SavedChapters, bOn && SDevBar::IsOn() ? TEXT("yes") : FString()); // without developer mode, nobody would find the switch
	if (bOn == UsesSaved()) return;
	SongId.clear();
	Asked = 0;
	Library.Reset();
	Ears.reset();
	if (Player) Player->TellSong(0, 0, std::chrono::steady_clock::now());
	if (!bOn) return;
	Ears = Stage::NowPlaying::Same();
#if PLATFORM_WINDOWS
	const FString Folder = FPlatformMisc::GetEnvironmentVariable(TEXT("APPDATA")) / TEXT("Pioneer/rekordbox");
#else
	const FString Folder = FString(FPlatformProcess::UserHomeDir()) / TEXT("Library/Pioneer/rekordbox");
#endif
	Library = MakeUnique<Stage::SavedSongs>(TCHAR_TO_UTF8(*Folder));
}

void AStageShow::FollowSaved()
{
	if (!Ears || !Library || !Player) return;
	const Stage::Song Now = Ears->Now();
	if (Now.HasSong() && Now.Id != SongId)
	{
		SongId = Now.Id;
		Song++;
		Asked = 0;
		Has = IsFromSpotify(SongId) ? Stage::SavedSong::State::Looking : Stage::SavedSong::State::Missing; // no other can be found, so nobody looks through all files for it
		if (Has == Stage::SavedSong::State::Looking) Library->Want(SongId);
	}
	if (!SongId.empty() && Has == Stage::SavedSong::State::Looking)
	{
		Stage::SavedSong Its = Library->Now();
		Has = Its.Is;
		if (Has == Stage::SavedSong::State::Found)
		{
			Asked = Song;
			Player->Know(Asked, MoveTemp(Its.Dat), MoveTemp(Its.Ext));
		}
	}
	const bool bPlays = Now.Is == Stage::Song::State::Playing && Now.Id == SongId;
	const double Second = Now.Where(Stage::SecondsNow());
	Player->TellSong(bPlays && SavedCount() > 0 && Second < Now.Length + 1 ? Asked : 0, Second, std::chrono::steady_clock::now());
}

FString AStageShow::SavedState() const
{
	if (!UsesSaved()) return TEXT("off");
	const Stage::Song Now = Ears->Now();
	const FString Problem = UTF8_TO_TCHAR(Ears->Problem().c_str());
	if (!Now.HasSong()) return !Problem.IsEmpty() ? Problem : FString(Now.Is == Stage::Song::State::Closed ? TEXT("Spotify is not open on this computer") : TEXT("Spotify plays no song"));
	if (!IsFromSpotify(Now.Id)) return PLATFORM_WINDOWS ? TEXT("Windows does not say which number a song has, so it cannot be found in rekordbox") : TEXT("This is no song from Spotify's own library");
	if (Has == Stage::SavedSong::State::Looking) return TEXT("looking for the song in rekordbox");
	if (Has == Stage::SavedSong::State::NoRekordbox) return TEXT("rekordbox keeps no songs on this computer");
	if (Has == Stage::SavedSong::State::Missing) return TEXT("rekordbox has not analysed this song, so the ear finds the chapters");
	if (!bPlayed || (Source != Stage::SoundFrom::Computer && Source != Stage::SoundFrom::Microphone)) return TEXT("rekordbox knows this song. Turn on Autopilot and let it listen to the computer");
	const int32 Chapters = Player ? Player->ChaptersOf(Asked) : 0;
	if (Chapters < 0) return TEXT("reading the song");
	if (Chapters == 0) return TEXT("rekordbox knows the beat of this song, but no parts. Let it analyse the phrases");
	return FString::Printf(TEXT("%d chapters%s"), Chapters, Now.Is == Stage::Song::State::Paused ? TEXT(", paused") : IsSavedLeading() ? TEXT(", they lead the lights") : TEXT(""));
}

FText AStageShow::LinkSays(bool& bWrong) const
{
	const FString Trouble = Link ? FString(UTF8_TO_TCHAR(Link->Problem().c_str())) : FString();
	bWrong = !Trouble.IsEmpty();
	if (bWrong) return FText::FromString(Trouble);
	if (!Link) return LOCTEXT("NoLink", "Takes the exact beat from rekordbox, Ableton Live and other music programs."); // as in listen.ts, which only speaks while somebody plays
	return Hears.LinkWords[0] ? FText::FromString(UTF8_TO_TCHAR(Hears.LinkWords)) : FText();
}

FText AStageShow::SoundSays(bool& bWrong) const
{
	bWrong = !SoundTrouble.IsEmpty();
	if (bWrong) return SoundTrouble;
	if (Source == Stage::SoundFrom::Nothing) return LOCTEXT("Deaf", "The lights only follow your taps and buttons until you pick what to listen to.");
	bWrong = Hears.Trouble > 0;
	const FText Words = Hears.Words[0] ? FText::FromString(UTF8_TO_TCHAR(Hears.Words)) : LOCTEXT("SoundSoon", "Waiting for the sound.");
#if PLATFORM_MAC
	if (Hears.Trouble > 1) return FText::Format(LOCTEXT("SoundShut", "{0} macOS also has to allow it, in System Settings under Privacy & Security > {1}."), Words, Source == Stage::SoundFrom::Computer ? LOCTEXT("SoundShutAll", "Screen & System Audio Recording") : LOCTEXT("SoundShutMic", "Microphone"));
#endif
	return Words;
}

void AStageShow::Press(Stage::Press What, double Value)
{
	if (!Player || !HasLive()) return;
	const bool bOfTheBeat = What == Stage::Press::Tap || What == Stage::Press::Bpm || What == Stage::Press::Times || What == Stage::Press::Auto || What == Stage::Press::Follow;
	if (!bPlayed && What == Stage::Press::Blackout && Value <= 0) return; // it is over anyway, and must not begin anything
	if (!bPlayed && !bOfTheBeat) Run(Stage::Runner::Live);
	Player->Give(What, Value);
}

void AStageShow::Hit(int32 Drum)
{
	if (Player) Player->Give(Stage::Press::Hit, Drum);
}

void AStageShow::Pick(int32 Demo)
{
	Choice = Demo;
	Picking++;
	bPainted = false;
	Who.Pick(Stage::Runner::Demo);
	Change();
}

void AStageShow::Open(double Second)
{
	Looks.Open(Second);
	if (!Player || Second != 0 || bLive) return;
	Looks.Send(*Player);
	DarkUntil = FPlatformTime::Seconds() + .1; // the frames of before are still as bright as usual
	Video.Strength = 0;
	std::fill(Newest.begin(), Newest.end(), uint8_t(0));
	Show(Newest);
}

void AStageShow::Paint(const std::vector<uint8_t>& Frame)
{
	Pick(-1);
	bPainted = true;
	Painted = Newest = Frame;
	Show(Newest);
}

bool AStageShow::IsDataArriving() const
{
	const double Quiet = Incoming().Quiet;
	return Quiet >= 0 && Quiet < 1;
}

void AStageShow::Hold(bool bOn)
{
	if (Player) Player->Hold(bOn);
}

void AStageShow::Pause(bool bOn)
{
	bPaused = bOn;
	if (Player) Player->Play(Plays());
}

FText AStageShow::DataSays() const
{
	const Stage::Fixture* Its = Checks.Its();
	if (!Its || !Receiver) return FText();
	if (!IsDataArriving()) return LOCTEXT("NoData", "None arrives now.");
	FString Missing;
	int32 Gone = 0;
	for (const Stage::ChannelsOf& One : Its->At)
	{
		if (Receiver->Arrives(One.Universe)) continue;
		Missing += (Gone++ ? TEXT(", ") : TEXT("")) + FString::FromInt(One.Universe);
	}
	if (!Gone) return LOCTEXT("ItsData", "Arrives for this light.");
	return FText::Format(Gone == int32(Its->At.size()) ? LOCTEXT("OthersData", "Arrives, but not for this light. Missing: universe {0}.") : LOCTEXT("PartData", "Arrives for a part of it. Missing: universe {0}."), FText::FromString(Missing));
}

FText AStageShow::ChaseSays() const
{
	const Stage::LightCheck::Place Now = Checks.Now();
	if (Now.Light < 0) return FText();
	const Stage::Fixture& Its = Data->Fixtures[size_t(Now.Light)];
	const FString Where = FString::Printf(TEXT("ixel %d of %d: universe %d, channels %d to %d"), Now.Pixel + 1, Its.Pixels, Now.Universe, Now.Channel, Now.Channel + 2);
	return FText::FromString(Checks.ShownAlone() == Stage::LightCheck::Alone::Group ? FString(UTF8_TO_TCHAR(Its.Name.c_str())) + TEXT(", p") + Where : TEXT("P") + Where);
}

FText AStageShow::CheckSays() const
{
	if (!Checks.IsOn()) return FText();
	const Stage::Fixture* Its = Checks.Its();
	const FText What = FText::FromString(UTF8_TO_TCHAR((Checks.ShownAlone() == Stage::LightCheck::Alone::Group ? Its->Group : Its->Name).c_str()));
	return FText::Format(Checks.IsChasing() ? LOCTEXT("Chases", "Pixel chase: {0}") : LOCTEXT("Alone", "Only: {0}"), What);
}

void AStageShow::Show(const std::vector<uint8_t>& Plain)
{
	const double Began = FPlatformTime::Seconds();
	bChecked = Checks.IsOn() || !Dark.IsEmpty();
	if (bChecked)
	{
		Checked = Plain;
		Checks.Apply(Checked);
		for (const FRun& One : Dark)
			if (size_t(One.From) + size_t(One.Num) <= Checked.size()) FMemory::Memzero(Checked.data() + One.From, One.Num);
	}
	const std::vector<uint8_t>& Frame = bChecked ? Checked : Plain;
	const int32 Pitch = Data->Wide * 4;
	uint8* Picture = static_cast<uint8*>(FMemory::MallocZeroed(Pitch * Data->Tall));
	for (const FStageDots& D : Data->Dots)
	{
		uint8* To = Picture + D.Row * Pitch + D.Column * 4;
		const uint8_t* From = Frame.data() + D.From;
		for (int32 I = 0; I < D.Count; I++, To += 4, From += 3)
		{
			To[0] = From[2];
			To[1] = From[1];
			To[2] = From[0];
			To[3] = 255;
		}
	}
	FUpdateTextureRegion2D* Region = new FUpdateTextureRegion2D(0, 0, 0, 0, Data->Wide, Data->Tall);
	Leds->UpdateTextureRegions(0, 1, Region, Pitch, 4, Picture, [](uint8* Bytes, const FUpdateTextureRegion2D* R)
	{
		FMemory::Free(Bytes);
		delete R;
	});

	const TStaticArray<float, 256>& Value = Linear();
	TArray<FVector3f> Candela;
	for (int32 I = 0; I < Lights.Num(); I++)
	{
		const FStageLight& L = Data->Lights[I];
		float Rgb[3] = {};
		for (const FStageLight::FPart& P : L.Parts)
			for (int32 C = 0; C < 3; C++)
			{
				float Sum = 0;
				for (int32 K = P.From + C; K < P.To; K += 3) Sum += Value[Frame[K]];
				Rgb[C] += Sum * 3 / (P.To - P.From) * P.Share;
			}
		if (!L.bShadow) Candela.Emplace(Rgb[0] * L.Candela, Rgb[1] * L.Candela, Rgb[2] * L.Candela);
		// Unreal's own light too while the shader is on: bounced light and haze come from it
		const float Top = FMath::Max3(Rgb[0], Rgb[1], Rgb[2]);
		Lights[I]->SetIntensity(L.Candela * Top);
		if (Top > 0) Lights[I]->SetLightColor(FLinearColor(Rgb[0] / Top, Rgb[1] / Top, Rgb[2] / Top), true);
	}
	OneShader->Show(Candela);
	LightMs += (FPlatformTime::Seconds() - Began) * 1000;
}

double AStageShow::TakeLightMs()
{
	const double Out = LightMs;
	LightMs = 0;
	return Out;
}

FString AStageShow::LightName()
{
	if (bLive) return TEXT("light data");
	if (bPlayed) return FString(TEXT("played live"));
	const int32 Shows = Player && Choice >= 0 ? Player->Showing() : -1;
	return Demos().IsValidIndex(Shows) ? TEXT("demo ") + Demos()[Shows].ToString() : bPainted ? TEXT("colours of an agent") : TEXT("still");
}

FString AStageShow::Shader() const { return OneShader ? OneShader->About() : FString(); }

FText AStageShow::LookNote() const
{
	if (Who.Now() != Stage::Runner::Demo) return FText::Format(LOCTEXT("LookOther", "{0} runs the lights now. This is for the light demos"), FText::FromString(Stage::RunnerNames[int32(Who.Now())]));
	if (Looks.IsLed()) return LOCTEXT("LookLed", "The demo flight runs the patterns. Pick one to take over");
	return Choice < 0 ? LOCTEXT("LookIdle", "No light demo plays now. N plays one") : FText();
}

FText AStageShow::DataWords() const
{
	const Stage::Status S = Incoming();
	if (S.Quiet < 0) return LOCTEXT("None", "Nothing has arrived yet. Send sACN or Art-Net from MadMapper.");
	if (!S.IsSending()) return FText::Format(LOCTEXT("Quiet", "No light data for {0} seconds. The last light stays on."), FText::AsNumber(int32(S.Quiet)));
	const FText From = S.ArtNet && S.Sacn ? LOCTEXT("Both", "sACN and Art-Net at the same time") : FText::FromString(UTF8_TO_TCHAR(S.Sender.c_str()));
	return FText::Format(LOCTEXT("Arrives", "Light arrives: {0}. {1} of {2} universes."), From, S.Arriving, S.Used);
}

AStageShow::FState AStageShow::State(const FText& Flight)
{
	const auto Waits = [](const FText& Text, const FText& More) { return FState{Text, More, true, false}; };
	if (!Receiver) return FState();
	const Stage::Status S = Incoming();
	if (!S.Problem.empty()) return Waits(LOCTEXT("Problem", "Cannot receive light data"), FText::FromString(UTF8_TO_TCHAR(S.Problem.c_str())));
	if (bPaused) return FState{LOCTEXT("Paused", "Paused")};
	if (const FString Wrong = DrawsPlayer() && Player ? FString(UTF8_TO_TCHAR(Player->Problem().c_str())) : FString(); !Wrong.IsEmpty()) return Waits(LOCTEXT("DemoProblem", "The light demos cannot play"), FText::FromString(Wrong));
	switch (Who.Now())
	{
	case Stage::Runner::Live: return FState{LOCTEXT("ByHand", "You play the lights")};
	case Stage::Runner::Autopilot:
	{
		const FText Links = LOCTEXT("ToLink", "the beat from Ableton Link");
		const FText To = Source == Stage::SoundFrom::Computer ? LOCTEXT("ToComputer", "this computer") : Source == Stage::SoundFrom::Microphone ? LOCTEXT("ToMicrophone", "the microphone") : Source == Stage::SoundFrom::TestBeat ? LOCTEXT("ToTest", "the test beat") : IsLinked() ? Links : FText();
		return FState{To.IsEmpty() ? LOCTEXT("Deafly", "Autopilot: pick what to listen to") : FText::Format(LOCTEXT("Follows", "Autopilot: follows {0}"), To)};
	}
	case Stage::Runner::Demo:
		if (!Flight.IsEmpty()) return FState{FText::Format(LOCTEXT("Flies", "Demo flight: {0}"), Flight)};
		if (bPainted) return FState{LOCTEXT("Painted", "An agent chose these colours"), LOCTEXT("PaintedMore", "N plays a demo.")};
		if (Choice < 0) return FState{LOCTEXT("Planned", "The planned colours"), LOCTEXT("PlannedMore", "N plays a demo.")};
		return FState{Demos().IsValidIndex(Choice) ? FText::Format(LOCTEXT("Demo", "Demo: {0}"), Demos()[Choice]) : LOCTEXT("DemoSoon", "The light demo starts")};
	case Stage::Runner::MadMapper: break;
	}
	if (Who.HasTaken() && FPlatformTime::Seconds() - TookAt < TellsFor)
	{
		static const FText Before[] = {LOCTEXT("WasLive", "You were playing live."), LOCTEXT("WasAuto", "The autopilot had them before."), LOCTEXT("WasDemo", "The demo had them before."), FText()}; // in the order of Runner
		return FState{LOCTEXT("Took", "MadMapper runs the lights now"), FText::Format(LOCTEXT("TookMore", "Its data has just arrived. {0}"), Before[int32(Who.Before())]), true, true};
	}
	if (!S.IsSending()) return Waits(S.Quiet < 0 ? LOCTEXT("Waiting", "Waiting for MadMapper") : LOCTEXT("Stopped", "No new light data"), DataWords());
	if (S.IsLikeDemo()) return Waits(LOCTEXT("DemoDark", "All light data is at zero"), LOCTEXT("DemoDarkMore", "MadMapper's demo does this by itself, for up to 20 seconds at a time. If you have a license, it is your show."));
	return FState{LOCTEXT("Mad", "MadMapper runs the lights")};
}

FString AStageShow::StateLine(const FText& Flight)
{
	const FState Its = State(Flight);
	return Its.More.IsEmpty() ? Its.Text.ToString() : Its.Text.ToString() + TEXT(". ") + Its.More.ToString();
}

#undef LOCTEXT_NAMESPACE
