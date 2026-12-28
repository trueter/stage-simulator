// The words of the song that Spotify plays on this computer burn in the sky, line by line, while they are sung. For whoever builds and tests the app at home: not in a released version.
// NowPlaying.h knows the song and where in it, lrclib.net has the words with their times, WordPicture.h draws them, and AStageFire sets them on fire.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Interfaces/IHttpRequest.h"
#include "Lyrics.h"
#include "NowPlaying.h"
#include "WordPicture.h"
#include "Async/Future.h"
#include "StageLyrics.generated.h"

class AStageCamera;
class AStageFire;
class UTexture2D;

UCLASS()
class AStageLyrics : public AActor
{
	GENERATED_BODY()

public:
	AStageLyrics();
	void Begin(AStageCamera* InCamera, AStageFire* InFire);
	virtual void Tick(float Seconds) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

	/** False in a released version, which has nothing of this. */
	static bool IsHere();
	bool IsOn() const { return Ear.IsValid(); }
	/** Only while it is on does the app ask Spotify for the song, and lrclib.net for its words. In developer mode it stays as somebody left it. */
	void Turn(bool bIt);
	/** Seconds that the words of this song come later than written. Less than 0: earlier. It stays for this song. */
	double Later() const;
	void MakeLater(double Seconds);
	/** Burns any words for some seconds, without a song. */
	void Say(const FString& Words, double Seconds);

	/** What it does, for people. */
	FString State() const;
	/** The song as Spotify says, and how many of its lines are known. */
	Stage::Song Song() const { return Ear ? Ear->Now() : Stage::Song(); }
	int32 Lines() const;
	/** The line that burns now, or empty. */
	const FString& Burns() const { return Shown; }

private:
	/** What is known of the words of a song. */
	struct FKnown
	{
		std::vector<Stage::Line> Lines;
		FString Problem;    // why there are none
		double AskAgain = 0; // seconds, if it makes sense to ask again
	};
	/** A line on its way to the sky. */
	struct FSheet
	{
		std::string Words;
		TFuture<Stage::WordPicture> Drawing;
		float Half = 0; // 0 until it is there
	};

	void Ask(const Stage::Song& Its, bool bByArtist);
	void Answered(FHttpRequestPtr Request, FHttpResponsePtr Response, bool bWorked, Stage::Song Its, bool bByArtist);
	/** The sheet with these words, which it begins to draw if there is none. */
	int32 Draw(const std::string& Words, const std::string& Keep);
	void Collect();
	/** Puts the words where the camera looks, above the ground. */
	void Hang(float Half);
	static void Send(UTexture2D* To, std::vector<uint8>&& Pixels);

	TWeakObjectPtr<AStageCamera> Camera;
	TWeakObjectPtr<AStageFire> Fire;
	TUniquePtr<Stage::NowPlaying> Ear;
	TMap<FString, FKnown> Known; // by the Id of the song
	TMap<FString, double> Shifts;
	FHttpRequestPtr Asking;
	FString Since; // the song that plays now
	double SinceAt = 0; // seconds: since when

	std::vector<Stage::Line> Said; // what Say was told
	double SaidAt = 0; // seconds. 0: as soon as it is drawn

	FSheet Sheets[2];
	UPROPERTY() TObjectPtr<UTexture2D> Papers[2];
	FString Shown;
	std::string Hung; // the words that hang in the sky, and where
	bool bHangs = false, bTold = false; // bTold: the fire has something from here that has to be taken back
	FVector4f Place = FVector4f(0, 1, 0, 0);
};
