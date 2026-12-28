#include "StageLyrics.h"

#include "Async/Async.h"
#include "DevBar.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/Texture2D.h"
#include "GenericPlatform/GenericPlatformHttp.h"
#include "HttpModule.h"
#include "Interfaces/IHttpResponse.h"
#include "LastPicked.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageCamera.h"
#include "StageData.h"
#include "StageFire.h"

static const Stage::WordSizes Sizes;
static constexpr double Settles = 1, Retry = 30, LongestShift = 15; // seconds. Settles: whoever only looks for a song asks for no words
static constexpr double RoomFor = 6; // seconds before a line in which the symbols go out
static constexpr float Tallest = 9, Lowest = 17, Highest = 62; // degrees: half the height of the words, and how high their middle hangs
static constexpr float Flames = .15f; // low ones, or the small marks above Thai letters cannot be read
static constexpr int32 MostShifts = 300;

static FString LyricsText(const std::string& From) { return FString(UTF8_TO_TCHAR(From.c_str())); }

AStageLyrics::AStageLyrics() { PrimaryActorTick.bCanEverTick = true; }

bool AStageLyrics::IsHere()
{
	static const bool bIt = []
	{
		const FString& Its = FStageData::Version(); // a release is only numbers, such as 0.2.0. Anything built in between has more, see tools/release
		for (const TCHAR C : Its)
			if (!FChar::IsDigit(C) && C != '.' && C != 'v') return true;
		return false;
	}();
	return bIt;
}

void AStageLyrics::Begin(AStageCamera* InCamera, AStageFire* InFire)
{
	Camera = InCamera;
	Fire = InFire;
	if (!IsHere()) return;
	TArray<FString> Kept;
	FLastPicked::Read(FLastPicked::LyricsLater).ParseIntoArray(Kept, TEXT("|"));
	for (const FString& One : Kept)
	{
		FString Seconds, Id;
		if (One.Split(TEXT(" "), &Seconds, &Id)) Shifts.Add(Id, FCString::Atod(*Seconds));
	}
	if (SDevBar::IsOn() && !FLastPicked::Read(FLastPicked::Lyrics).IsEmpty()) Turn(true);
}

void AStageLyrics::EndPlay(const EEndPlayReason::Type Reason)
{
	if (Asking)
	{
		Asking->OnProcessRequestComplete().Unbind();
		Asking->CancelRequest();
	}
	Ear.Reset();
	Super::EndPlay(Reason);
}

void AStageLyrics::Turn(bool bIt)
{
	bIt &= IsHere();
	if (bIt != IsOn()) Ear = bIt ? MakeUnique<Stage::NowPlaying>() : nullptr;
	Since.Reset();
	FLastPicked::Keep(FLastPicked::Lyrics, bIt && SDevBar::IsOn() ? TEXT("yes") : FString()); // without developer mode, nobody would find the switch
}

double AStageLyrics::Later() const
{
	const double* const Its = Shifts.Find(LyricsText(Song().Id));
	return Its ? *Its : 0;
}

void AStageLyrics::MakeLater(double Seconds)
{
	const FString Id = LyricsText(Song().Id);
	if (Id.IsEmpty() || Id.Contains(TEXT("|"))) return; // that stands between two songs in the settings
	Seconds = FMath::Clamp(Seconds, -LongestShift, LongestShift);
	Shifts.Remove(Id);
	if (FMath::Abs(Seconds) > .001) Shifts.Add(Id, Seconds);
	TArray<FString> Out;
	for (const TPair<FString, double>& One : Shifts) Out.Add(FString::Printf(TEXT("%.2f %s"), One.Value, *One.Key));
	if (Out.Num() > MostShifts) Out.RemoveAt(0, Out.Num() - MostShifts);
	FLastPicked::Keep(FLastPicked::LyricsLater, FString::Join(Out, TEXT("|")));
}

void AStageLyrics::Say(const FString& What, double Seconds)
{
	Said = {{0, std::string(TCHAR_TO_UTF8(*What.TrimStartAndEnd()))}, {FMath::Clamp(Seconds, 1., Stage::LongestLine), std::string()}};
	SaidAt = 0;
	Hung.clear();
}

int32 AStageLyrics::Lines() const
{
	const FKnown* const Its = Known.Find(LyricsText(Song().Id));
	int32 Out = 0;
	if (Its)
		for (const Stage::Line& One : Its->Lines) Out += One.Words.empty() ? 0 : 1;
	return Out;
}

FString AStageLyrics::State() const
{
	if (!IsOn()) return TEXT("off");
	const Stage::Song Its = Song();
	const FString Problem = LyricsText(Ear->Problem());
	if (!Its.HasSong()) return !Problem.IsEmpty() ? Problem : Its.Is == Stage::Song::State::Closed ? TEXT("Spotify is not open on this computer") : TEXT("Spotify plays no song");
	const FString Name = LyricsText(Its.Title) + TEXT(", ") + LyricsText(Its.Artist);
	const FKnown* const Its2 = Known.Find(LyricsText(Its.Id));
	if (!Its2) return Name + TEXT(": looking for the words");
	if (Its2->Lines.empty()) return Name + TEXT(": ") + Its2->Problem;
	const double Shift = Later();
	const FString Moved = Shift == 0 ? FString() : FString::Printf(TEXT(", %.2f s %s"), FMath::Abs(Shift), Shift < 0 ? TEXT("earlier") : TEXT("later"));
	return FString::Printf(TEXT("%s: %d lines%s%s%s"), *Name, Lines(), *Moved, Its.Is == Stage::Song::State::Paused ? TEXT(", paused") : TEXT(""), Problem.IsEmpty() ? TEXT("") : *(TEXT(". ") + Problem));
}

/** Only the names of the song are sent. bByArtist: first the songs of this artist, then all of that name, because an artist may be written in other letters there. */
void AStageLyrics::Ask(const Stage::Song& Its, bool bByArtist)
{
	const FString Title = FGenericPlatformHttp::UrlEncode(LyricsText(Stage::PlainTitle(Its.Title)));
	Asking = FHttpModule::Get().CreateRequest();
	Asking->SetURL(TEXT("https://lrclib.net/api/search?") + (bByArtist ? TEXT("track_name=") + Title + TEXT("&artist_name=") + FGenericPlatformHttp::UrlEncode(LyricsText(Its.Artist)) : TEXT("q=") + Title));
	Asking->SetVerb(TEXT("GET"));
	Asking->SetHeader(TEXT("User-Agent"), TEXT("Stage-Simulator")); // Unreal's own would name the computer's system
	Asking->SetTimeout(20);
	Asking->OnProcessRequestComplete().BindUObject(this, &AStageLyrics::Answered, Its, bByArtist);
	Asking->ProcessRequest();
}

void AStageLyrics::Answered(FHttpRequestPtr Request, FHttpResponsePtr Response, bool bWorked, Stage::Song Its, bool bByArtist)
{
	Asking.Reset();
	FKnown Out;
	TArray<TSharedPtr<FJsonValue>> All;
	if (!bWorked || !Response || Response->GetResponseCode() != 200 || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Response->GetContentAsString()), All))
	{
		Out.Problem = bWorked && Response ? FString::Printf(TEXT("lrclib.net answered with %d"), Response->GetResponseCode()) : FString(TEXT("lrclib.net cannot be reached"));
		Out.AskAgain = FPlatformTime::Seconds() + Retry;
		Known.Add(LyricsText(Its.Id), MoveTemp(Out));
		return;
	}
	std::vector<Stage::Version> Versions;
	TArray<FString> Texts;
	for (const TSharedPtr<FJsonValue>& One : All)
	{
		const TSharedPtr<FJsonObject>* About = nullptr;
		if (!One || !One->TryGetObject(About)) continue;
		Stage::Version Its2;
		FString Text, Artist;
		(*About)->TryGetStringField(TEXT("syncedLyrics"), Text);
		(*About)->TryGetStringField(TEXT("artistName"), Artist);
		(*About)->TryGetNumberField(TEXT("duration"), Its2.Length);
		Its2.Artist = TCHAR_TO_UTF8(*Artist);
		Its2.bTimes = !Text.IsEmpty();
		Versions.push_back(MoveTemp(Its2));
		Texts.Add(MoveTemp(Text));
	}
	const int32 Best = Stage::BestVersion(Versions, Its.Artist, Its.Length);
	if (Best >= 0) Out.Lines = Stage::ReadLyrics(TCHAR_TO_UTF8(*Texts[Best]));
	if (Out.Lines.empty() && bByArtist) return Ask(Its, false);
	if (Out.Lines.empty()) Out.Problem = TEXT("lrclib.net has no words with times for it");
	Known.Add(LyricsText(Its.Id), MoveTemp(Out));
}

int32 AStageLyrics::Draw(const std::string& What, const std::string& Keep)
{
	for (int32 I = 0; I < 2; I++)
		if (Sheets[I].Words == What) return I;
	for (int32 I = 0; I < 2; I++)
	{
		FSheet& Its = Sheets[I];
		if (Its.Drawing.IsValid() || (!Its.Words.empty() && Its.Words == Keep)) continue;
		Its.Words = What;
		Its.Half = 0;
		Its.Drawing = Async(EAsyncExecution::ThreadPool, [What] { return Stage::PictureOf(What, Sizes); });
		return I;
	}
	return INDEX_NONE;
}

void AStageLyrics::Send(UTexture2D* To, std::vector<uint8>&& Pixels)
{
	std::vector<uint8>* const Bytes = new std::vector<uint8>(MoveTemp(Pixels));
	FUpdateTextureRegion2D* const Region = new FUpdateTextureRegion2D(0, 0, 0, 0, uint32(Sizes.Wide), uint32(Sizes.High));
	To->UpdateTextureRegions(0, 1, Region, uint32(Sizes.Wide), 1, Bytes->data(), [Bytes](uint8*, const FUpdateTextureRegion2D* R)
	{
		delete Bytes;
		delete R;
	});
}

void AStageLyrics::Collect()
{
	for (int32 I = 0; I < 2; I++)
	{
		FSheet& Its = Sheets[I];
		if (!Its.Drawing.IsValid() || !Its.Drawing.IsReady()) continue;
		Stage::WordPicture Picture = Its.Drawing.Get();
		Its.Drawing.Reset();
		if (Picture.Pixels.size() != size_t(Sizes.Wide) * size_t(Sizes.High)) continue; // the system has no letters for it
		if (!Papers[I])
		{
			Papers[I] = UTexture2D::CreateTransient(Sizes.Wide, Sizes.High, PF_G8);
			Papers[I]->SRGB = false;
			Papers[I]->UpdateResource();
		}
		Send(Papers[I], MoveTemp(Picture.Pixels));
		Its.Half = Picture.Half;
	}
}

void AStageLyrics::Hang(float Half)
{
	if (!Camera.IsValid()) return;
	FVector2D Window(16, 9);
	if (GEngine->GameViewport) GEngine->GameViewport->GetViewportSize(Window);
	const double Up = FMath::DegreesToRadians(Camera->Now().Fov / 2), Side = FMath::Tan(Up) * Window.X / FMath::Max(1., Window.Y); // from the middle of the picture to its edges
	const FRotator Looks = Camera->GetActorRotation();
	const double Fov = Camera->Now().Fov, Least = FMath::Min(double(Lowest), FMath::Max(8., Looks.Pitch + Fov * .35)); // through a long lens, 17 degrees could be outside of the picture
	const double High = FMath::Clamp(Looks.Pitch + Fov * .25, Least, double(Highest)); // in the upper half of the picture, where the stage does not hide them
	const FVector Way = FRotator(High, Looks.Yaw, 0).Vector();
	Place = FVector4f(float(Way.X), float(Way.Z), float(Way.Y), float(FMath::Min(FMath::Tan(FMath::DegreesToRadians(FMath::Min(double(Tallest), Fov * .18))), Side * .84 / FMath::Max(Half, .1f))));
}

void AStageLyrics::Tick(float Seconds)
{
	Super::Tick(Seconds);
	if (!Fire.IsValid() || !Fire->IsThere() || (!IsOn() && Said.empty() && !bTold)) return;
	const double Now = FPlatformTime::Seconds();
	Collect();

	const Stage::Song Its = Song();
	const std::vector<Stage::Line>* Text = nullptr;
	double Second = 0;
	if (Its.HasSong())
	{
		const FString Id = LyricsText(Its.Id);
		if (Id != Since)
		{
			Since = Id;
			SinceAt = Now;
		}
		FKnown* const About = Known.Find(Id);
		if (About && About->AskAgain > 0 && Now > About->AskAgain) Known.Remove(Id);
		else if (!About && !Asking && Now > SinceAt + Settles && !Its.Title.empty() && !Id.StartsWith(TEXT("spotify:ad")) && !Id.StartsWith(TEXT("spotify:episode"))) Ask(Its, true);
		else if (About && !About->Lines.empty()) Text = &About->Lines;
		Second = Its.Where(Stage::SecondsNow()) - Later();
	}
	if (!Said.empty()) // goes before the song
	{
		const int32 Sheet = Draw(Said[0].Words, std::string());
		if (SaidAt == 0 && Sheet != INDEX_NONE && Sheets[Sheet].Half > 0) SaidAt = Now + 1.6; // the symbols go out first
		else if (SaidAt == 0 && Sheet != INDEX_NONE && !Sheets[Sheet].Drawing.IsValid()) Said.clear(); // there is nothing to see
		Text = Said.empty() ? nullptr : &Said;
		Second = SaidAt > 0 ? Now - SaidAt : -1;
	}

	FWordsInSky Sky;
	Shown.Reset();
	if (Text)
	{
		const Stage::Burning Burns = Stage::BurnAt(*Text, Second);
		const int32 Next = Stage::NextWords(*Text, FMath::Max(Burns.Which, Stage::LineAt(*Text, Second)));
		if (Burns.Which >= 0)
		{
			const std::string& What = (*Text)[size_t(Burns.Which)].Words;
			const int32 Sheet = Draw(What, std::string());
			if (Sheet != INDEX_NONE && Sheets[Sheet].Half > 0)
			{
				if (Hung != What || !bHangs) Hang(Sheets[Sheet].Half);
				Hung = What;
				Shown = LyricsText(What);
				Sky.Picture = Papers[Sheet];
				Sky.At = Place;
				Sky.About = FVector4f(Sizes.Across(), Sizes.Reach, Sizes.Nearest, Sizes.Far);
				Sky.Wide = Sheets[Sheet].Half;
				Sky.Tall = Flames;
				Sky.Lit = float(Burns.Lit);
			}
			if (Next >= 0) Draw((*Text)[size_t(Next)].Words, What);
		}
		else if (Next >= 0) Draw((*Text)[size_t(Next)].Words, std::string());
		Sky.bRoom = Burns.Which >= 0 || (Next >= 0 && (*Text)[size_t(Next)].At - Second < RoomFor);
	}
	bHangs = !Shown.IsEmpty();
	Fire->Say(Sky);
	bTold = Sky.Picture || Sky.bRoom;
	if (!Said.empty() && SaidAt > 0 && Second > Said.back().At + 1) Said.clear();
}
