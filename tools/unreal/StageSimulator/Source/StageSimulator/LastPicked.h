// What somebody picked last, kept until the app opens again, as the page keeps it in the browser: the view, the light demo, the most flashes in a second, the theme, the favourites and what is hidden.
#pragma once

#include "CoreMinimal.h"

class FLastPicked
{
public:
	static constexpr const TCHAR* View = TEXT("View");
	static constexpr const TCHAR* Demo = TEXT("Demo");
	static constexpr const TCHAR* Flashes = TEXT("Flashes");
	static constexpr const TCHAR* Theme = TEXT("Theme");
	/** Whether the camera has arrived from the plain once, see StageOpening.h. */
	static constexpr const TCHAR* Arrived = TEXT("Arrived");
	/** Names with a line between them. */
	static constexpr const TCHAR* ViewStars = TEXT("FavouriteViews");
	static constexpr const TCHAR* DemoStars = TEXT("FavouriteDemos");
	static constexpr const TCHAR* HiddenParts = TEXT("HiddenParts");
	static constexpr const TCHAR* FireOut = TEXT("FireOut");
	static constexpr const TCHAR* Developer = TEXT("Developer");
	/** Whether the words of songs burn in the sky, and for each song how much later they come than written, see StageLyrics.h. */
	static constexpr const TCHAR* Lyrics = TEXT("Lyrics");
	static constexpr const TCHAR* LyricsLater = TEXT("LyricsLater");
	/** Whether rekordbox's saved chapters lead for songs from Spotify, see AStageShow::UseSaved. */
	static constexpr const TCHAR* SavedChapters = TEXT("SavedChapters");
	/** Whether somebody has seen the guide, see StageGuide.h. */
	static constexpr const TCHAR* Guided = TEXT("Guided");
	/** Whether usage numbers may be sent: yes, no, or nobody has said, see StageUsage.h. */
	static constexpr const TCHAR* Usage = TEXT("Usage");
	/** Whether errors may be reported: yes, no, or nobody has said, see StageReports.h. And the version that reported last, to know an update. */
	static constexpr const TCHAR* Reports = TEXT("Reports");
	static constexpr const TCHAR* Version = TEXT("Version");

	/** Empty if nobody has picked anything, and in a test, which always begins the same way. */
	static FString Read(const TCHAR* What);
	/** Whether this run makes the pictures of a test. */
	static bool IsATest();
	/** Does nothing in a test. */
	static void Keep(const TCHAR* What, const FString& Value);
	/** All of it, as if nobody had ever opened the app. Not the sizes and corrections of plan mode, which are kept elsewhere. */
	static void Forget();
};
