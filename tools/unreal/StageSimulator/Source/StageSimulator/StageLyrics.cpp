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
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StageCamera.h"
#include "StageData.h"
#include "StageFire.h"

#include <algorithm>

static const Stage::WordSizes Sizes;
static constexpr double Settles = 1, Retry = 30, LongestShift = 15; // seconds. Settles: whoever only looks for a song asks for no words
static constexpr double RoomFor = 6; // seconds before a line in which the symbols go out
static constexpr float Tallest = 5.2f, Lowest = 15, Highest = 62; // degrees: half the height of a line, and how high the middle of both hangs
static constexpr float Flames = .15f; // low ones, or the small marks above Thai letters cannot be read
static constexpr int32 MostShifts = 300;

/** The font of the hand, all of its file. In the packaged app it lies inside a .pak, which only Unreal can open, so the system gets the bytes and not the name of the file. */
static const std::string& HandFont()
{
	static const std::string Its = []
	{
		TArray<uint8> Bytes;
		FFileHelper::LoadFileToArray(Bytes, *(FPaths::ProjectContentDir() / TEXT("Data/Sriracha-Regular.ttf")));
		return std::string(reinterpret_cast<const char*>(Bytes.GetData()), size_t(Bytes.Num()));
	}();
	return Its;
}

static FString LyricsText(const std::string& From) { return FString(UTF8_TO_TCHAR(From.c_str())); }

AStageLyrics::AStageLyrics() { PrimaryActorTick.bCanEverTick = true; }

bool AStageLyrics::IsHere()
{
	static const bool bIt = []
	{
		if (PLATFORM_LINUX) return false;
		const FString& Its = FStageData::Version(); // a release is only numbers, such as 0.2.0. Anything built in between has more, see tools/release
		for (const TCHAR C : Its)
			if (!FChar::IsDigit(C) && C != '.' && C != 'v') return true;
		return false;
	}();
	return bIt;
}

FString AStageLyrics::WhyNotHere() { return PLATFORM_LINUX ? TEXT("It is not available on Linux") : TEXT("A released version does not have it. Build the app from the repo"); }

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
	Ear.reset();
	Super::EndPlay(Reason);
}

void AStageLyrics::Turn(bool bIt)
{
	bIt &= IsHere();
	if (bIt != IsOn()) Ear = bIt ? Stage::NowPlaying::Same() : nullptr;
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
	Stage::Line One;
	One.Words = TCHAR_TO_UTF8(*What.TrimStartAndEnd());
	One.Until = FMath::Clamp(Seconds, 1., Stage::LongestLine);
	Said = {One};
	Stage::Read::Finish(Said);
	SaidAt = 0;
	SaidCount++;
}

bool AStageLyrics::KnowsWords() const
{
	const FKnown* const Its = Known.Find(LyricsText(Song().Id));
	if (Its)
		for (const Stage::Line& One : Its->Lines)
			if (One.bKnown) return true;
	return false;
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
	return FString::Printf(TEXT("%s: %d lines, %s%s%s%s"), *Name, Lines(), KnowsWords() ? TEXT("each word has its time") : TEXT("only the lines have times, so the words are a guess"), *Moved, Its.Is == Stage::Song::State::Paused ? TEXT(", paused") : TEXT(""), Problem.IsEmpty() ? TEXT("") : *(TEXT(". ") + Problem));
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
	std::vector<std::vector<Stage::Line>> Texts;
	for (const TSharedPtr<FJsonValue>& One : All)
	{
		const TSharedPtr<FJsonObject>* About = nullptr;
		if (!One || !One->TryGetObject(About)) continue;
		Stage::Version Its2;
		FString Text, File, Artist;
		(*About)->TryGetStringField(TEXT("syncedLyrics"), Text);
		(*About)->TryGetStringField(TEXT("lyricsfile"), File);
		(*About)->TryGetStringField(TEXT("artistName"), Artist);
		(*About)->TryGetNumberField(TEXT("duration"), Its2.Length);
		Its2.Artist = TCHAR_TO_UTF8(*Artist);
		std::vector<Stage::Line> Mine = Stage::ReadLyricsfile(TCHAR_TO_UTF8(*File)), Others = Stage::ReadLyrics(TCHAR_TO_UTF8(*Text));
		const auto HasWords = [](const std::vector<Stage::Line>& In) { return std::any_of(In.begin(), In.end(), [](const Stage::Line& L) { return L.bKnown; }); };
		if (Mine.empty() || (!HasWords(Mine) && HasWords(Others))) Mine = MoveTemp(Others);
		Its2.bTimes = std::any_of(Mine.begin(), Mine.end(), [](const Stage::Line& L) { return !L.Words.empty(); });
		Its2.bWords = HasWords(Mine);
		Versions.push_back(MoveTemp(Its2));
		Texts.push_back(MoveTemp(Mine));
	}
	const int32 Best = Stage::BestVersion(Versions, Its.Artist, Its.Length);
	if (Best >= 0) Out.Lines = MoveTemp(Texts[size_t(Best)]);
	if (Out.Lines.empty() && bByArtist) return Ask(Its, false);
	if (Out.Lines.empty()) Out.Problem = TEXT("lrclib.net has no words with times for it");
	Known.Add(LyricsText(Its.Id), MoveTemp(Out));
}

void AStageLyrics::Draw(FSheet& On, const FString& Which, const Stage::Line& Its)
{
	if (On.Which == Which || On.Drawing.IsValid()) return;
	On.Which = Which;
	On.Half = 0;
	On.bHangs = false;
	On.Drawing = Async(EAsyncExecution::ThreadPool, [Its] { return Stage::PictureOf(Its, Sizes, HandFont()); });
}

void AStageLyrics::Send(UTexture2D* To, std::vector<uint16>&& Pixels)
{
	std::vector<uint16>* const Bytes = new std::vector<uint16>(MoveTemp(Pixels));
	FUpdateTextureRegion2D* const Region = new FUpdateTextureRegion2D(0, 0, 0, 0, uint32(Sizes.Wide), uint32(Sizes.High));
	To->UpdateTextureRegions(0, 1, Region, uint32(Sizes.Wide) * 4, 4, reinterpret_cast<uint8*>(Bytes->data()), [Bytes](uint8*, const FUpdateTextureRegion2D* R)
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
		if (Picture.Pixels.size() != size_t(Sizes.Wide) * size_t(Sizes.High) * 2) continue; // the system has no letters for it
		if (!Papers[I])
		{
			Papers[I] = UTexture2D::CreateTransient(Sizes.Wide, Sizes.High, PF_G16R16);
			Papers[I]->SRGB = false;
			Papers[I]->UpdateResource();
		}
		Send(Papers[I], MoveTemp(Picture.Pixels));
		Its.Half = Picture.Half;
	}
}

void AStageLyrics::Hang(int32 Which)
{
	FSheet& Its = Sheets[Which];
	Its.bHangs = true;
	if (!Camera.IsValid()) return;
	FVector2D Window(16, 9);
	if (GEngine->GameViewport) GEngine->GameViewport->GetViewportSize(Window);
	const FRotator Looks = Camera->GetActorRotation();
	const double Fov = Camera->Now().Fov, Side = FMath::Tan(FMath::DegreesToRadians(Fov / 2)) * Window.X / FMath::Max(1., Window.Y); // from the middle of the picture to its edges
	const double Tall = FMath::Min(double(Tallest), Fov * .104), Least = FMath::Min(double(Lowest), FMath::Max(8., Looks.Pitch + Fov * .3)); // through a long lens, 15 degrees could be outside of the picture
	const double High = FMath::Clamp(Looks.Pitch + Fov * .22, Least, double(Highest)) + (Which == 0 ? 1.15 : -1.15) * Tall; // in the upper half of the picture, where the stage does not hide them
	const FVector Way = FRotator(High, Looks.Yaw, 0).Vector();
	Its.Place = FVector4f(float(Way.X), float(Way.Z), float(Way.Y), float(FMath::Min(FMath::Tan(FMath::DegreesToRadians(Tall)), Side * .84 / FMath::Max(Its.Half, .1f))));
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
	FString Whose;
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
		Whose = Id;
	}
	if (!Said.empty()) // goes before the song
	{
		Whose = FString::Printf(TEXT("said %d"), SaidCount);
		const FSheet& Sheet = Sheets[0];
		if (SaidAt == 0 && Sheet.Which.StartsWith(Whose) && !Sheet.Drawing.IsValid())
		{
			if (Sheet.Half > 0) SaidAt = Now + 1.6; // the symbols go out first
			else Said.clear(); // the system has no letters for it
		}
		Text = Said.empty() ? nullptr : &Said;
		Second = SaidAt > 0 ? Now - SaidAt : -2;
	}

	FWordsInSky Sky;
	Sky.About = FVector4f(Sizes.Across(), Sizes.Reach, Sizes.Nearest, Sizes.Far);
	Sky.Latest = Stage::LatestLetter;
	Shown.Reset();
	if (Text)
	{
		const std::array<Stage::Burning, 2> Burns = Stage::BurnAt(*Text, Second);
		const int32 Next = Stage::NextWords(*Text, Stage::LineAt(*Text, Second)), After = Next < 0 ? -1 : Stage::NextWords(*Text, Next);
		for (int32 I = 0; I < 2; I++)
		{
			const Stage::Burning& One = Burns[size_t(I)];
			const int32 Which = One.Which >= 0 ? One.Which : Next >= 0 && Stage::PlaceOf(*Text, Next) == I ? Next : After;
			if (Which < 0) continue;
			FSheet& Sheet = Sheets[I];
			const FString Name = FString::Printf(TEXT("%s %d"), *Whose, Which);
			Draw(Sheet, Name, (*Text)[size_t(Which)]);
			if (One.Which < 0 || Sheet.Which != Name || Sheet.Half <= 0) continue;
			if (!Sheet.bHangs) Hang(I);
			FFireWords& Out = Sky.Lines[I];
			Out.At = Sheet.Place;
			Out.Wide = Sheet.Half;
			Out.Tall = Flames;
			Out.Sung = float(One.Sung);
			Out.Gone = float(One.Out);
			Sky.Pictures[I] = Papers[I];
			Sky.bRoom = true;
			if (One.Out <= 0 && (Shown.IsEmpty() || One.Sung < Burns[size_t(1 - I)].Sung)) Shown = LyricsText((*Text)[size_t(Which)].Words);
		}
		Sky.bRoom |= Next >= 0 && (*Text)[size_t(Next)].At - Second < RoomFor;
	}
	Fire->Say(Sky);
	bTold = Sky.bRoom;
	if (!Said.empty() && SaidAt > 0 && Second > Said[0].Until + 1) Said.clear();
}
