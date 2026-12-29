// Asks Spotify's app on this Mac, with the questions of its scripting dictionary (Spotify.sdef). Unreal builds this without automatic reference counting.
// macOS lets the person decide once whether the app may do that. Without it, Spotify's own message at every change still says the song and the place, only not before the next change.
#include "../NowPlaying.h"

#define FVector AppleFVector // the name is Unreal's too
#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>
#import <Foundation/Foundation.h>
#undef FVector

#include <mutex>

namespace Stage
{
	static NSString* const Spotify = @"com.spotify.client";
	static constexpr double Often = 1, Patience = 2; // seconds

	/** Everything happens on Line, a queue of its own, because an answer takes about 30 milliseconds. */
	struct NowPlaying::Eye : std::enable_shared_from_this<NowPlaying::Eye>
	{
		Eye() : Line(dispatch_queue_create("stage.playing", DISPATCH_QUEUE_SERIAL)) {}
		~Eye() { dispatch_release(Line); }

		void Begin()
		{
			const std::weak_ptr<Eye> Weak = weak_from_this();
			Hears = [[NSDistributedNotificationCenter.defaultCenter addObserverForName:@"com.spotify.client.PlaybackStateChanged" object:nil queue:nil usingBlock:^(NSNotification* Said) {
				NSDictionary* const About = [Said.userInfo copy];
				const double Moment = SecondsNow();
				if (const std::shared_ptr<Eye> Me = Weak.lock()) dispatch_async(Me->Line, ^{ Me->Told(About, Moment); });
				[About release];
			}] retain];
			Clock = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, Line);
			dispatch_source_set_timer(Clock, DISPATCH_TIME_NOW, uint64_t(Often * NSEC_PER_SEC), NSEC_PER_SEC / 20);
			dispatch_source_set_event_handler(Clock, ^{ if (const std::shared_ptr<Eye> Me = Weak.lock()) Me->Look(); });
			dispatch_resume(Clock);
		}

		/** Returns at once, even while macOS still asks the person. */
		void End()
		{
			[NSDistributedNotificationCenter.defaultCenter removeObserver:Hears];
			[Hears release];
			dispatch_source_cancel(Clock);
			dispatch_release(Clock);
		}

		Song Now() const
		{
			std::lock_guard<std::mutex> Hold(Lock);
			return Its;
		}

		std::string Problem() const
		{
			std::lock_guard<std::mutex> Hold(Lock);
			return Wrong;
		}

	private:
		void Say(const Song& New, const std::string& Why)
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Its = New;
			Wrong = Why;
		}

		static std::string Text(id From) { return [From isKindOfClass:NSString.class] ? std::string([From UTF8String] ?: "") : std::string(); }
		static double Number(id From) { return [From respondsToSelector:@selector(doubleValue)] ? [From doubleValue] : 0; }

		/** Spotify's own message: when a song begins, stops or goes on. */
		void Told(NSDictionary* About, double Moment)
		{
			@autoreleasepool
			{
				Song New;
				const std::string State = Text(About[@"Player State"]);
				New.Is = State == "Playing" ? Song::State::Playing : State == "Paused" ? Song::State::Paused : Song::State::Empty;
				if (New.HasSong())
				{
					New.Id = Text(About[@"Track ID"]);
					New.Title = Text(About[@"Name"]);
					New.Artist = Text(About[@"Artist"]);
					New.Album = Text(About[@"Album"]);
					New.Length = Number(About[@"Duration"]) / 1000;
					New.At = Number(About[@"Playback Position"]);
				}
				New.Read = Moment;
				Say(New, Problem());
			}
		}

		void Look()
		{
			@autoreleasepool
			{
				NSRunningApplication* const App = [NSRunningApplication runningApplicationsWithBundleIdentifier:Spotify].firstObject;
				if (!App || App.terminated) return Say(Song(), std::string());
				// The packaged app says in its Info.plist what for, the editor does not, and then macOS refuses without asking
				if (!MayAsk(App.processIdentifier)) return Refused == 0 ? void() : Say(Now(), "The app may not ask Spotify which song it plays. Switch it on in System Settings, under Privacy & Security > Automation. Without it, the words begin with the next song.");
				Read(App.processIdentifier);
			}
		}

		/** Asks the person the first time, and waits for the answer. */
		bool MayAsk(pid_t Whom)
		{
			if (Whom == Allowed) return true;
			if (Whom == Refused && SecondsNow() < AskAgain) return false;
			NSAppleEventDescriptor* const Target = [NSAppleEventDescriptor descriptorWithProcessIdentifier:Whom];
			const OSStatus Said = AEDeterminePermissionToAutomateTarget(Target.aeDesc, typeWildCard, typeWildCard, true);
			if (Said == noErr)
			{
				Allowed = Whom;
				return true;
			}
			Refused = Said == errAEEventNotPermitted ? Whom : 0; // otherwise Spotify only opens or closes just now
			AskAgain = SecondsNow() + 10; // somebody may switch it on meanwhile
			return false;
		}

		/** What Spotify calls "What of From", such as the name of the current track. From: nil for the app itself. */
		static NSAppleEventDescriptor* Piece(OSType What, NSAppleEventDescriptor* From)
		{
			NSAppleEventDescriptor* const Out = [NSAppleEventDescriptor recordDescriptor];
			[Out setDescriptor:[NSAppleEventDescriptor descriptorWithTypeCode:typeProperty] forKeyword:keyAEDesiredClass];
			[Out setDescriptor:[NSAppleEventDescriptor descriptorWithEnumCode:formPropertyID] forKeyword:keyAEKeyForm];
			[Out setDescriptor:[NSAppleEventDescriptor descriptorWithTypeCode:What] forKeyword:keyAEKeyData];
			[Out setDescriptor:From ?: [NSAppleEventDescriptor nullDescriptor] forKeyword:keyAEContainer];
			return [Out coerceToDescriptorType:typeObjectSpecifier];
		}

		/** nil if there is no answer. */
		NSAppleEventDescriptor* Ask(pid_t Whom, NSAppleEventDescriptor* What)
		{
			if (!What) return nil;
			NSAppleEventDescriptor* const Question = [NSAppleEventDescriptor appleEventWithEventClass:kAECoreSuite eventID:kAEGetData targetDescriptor:[NSAppleEventDescriptor descriptorWithProcessIdentifier:Whom] returnID:kAutoGenerateReturnID transactionID:kAnyTransactionID];
			[Question setParamDescriptor:What forKeyword:keyDirectObject];
			NSError* Failed = nil;
			NSAppleEventDescriptor* const Answer = [Question sendEventWithOptions:NSAppleEventSendWaitForReply | NSAppleEventSendNeverInteract timeout:Patience error:&Failed];
			if (Failed.code == errAEEventNotPermitted) Allowed = 0;
			return Failed || [Answer paramDescriptorForKeyword:keyErrorNumber].int32Value ? nil : [Answer paramDescriptorForKeyword:keyDirectObject];
		}

		void Read(pid_t Whom)
		{
			NSAppleEventDescriptor* const Track = Piece('pTrk', nil);
			const OSType State = [Ask(Whom, Piece('pPlS', nil)) enumCodeValue];
			if (State != 'kPSP' && State != 'kPSp') return State ? Say(Nothing(), std::string()) : void();
			const std::string Id = Text([Ask(Whom, Piece('ID  ', Track)) stringValue]);
			const double Before = SecondsNow();
			NSAppleEventDescriptor* const Place = Ask(Whom, Piece('pPos', nil));
			const double After = SecondsNow();
			if (Id.empty() || !Place) return; // it opens, or closes just now
			Song New = Now();
			if (New.Id != Id)
			{
				New.Id = Id;
				New.Title = Text([Ask(Whom, Piece('pnam', Track)) stringValue]);
				New.Artist = Text([Ask(Whom, Piece('pArt', Track)) stringValue]);
				New.Album = Text([Ask(Whom, Piece('pAlb', Track)) stringValue]);
				New.Length = [Ask(Whom, Piece('pDur', Track)) int32Value] / 1000.; // the dictionary says seconds, but it is milliseconds
				if (Text([Ask(Whom, Piece('ID  ', Track)) stringValue]) != Id) return; // the next song began in between
			}
			New.Is = State == 'kPSP' ? Song::State::Playing : Song::State::Paused;
			New.At = Place.doubleValue;
			New.Read = (Before + After) / 2;
			Say(New, std::string());
		}

		static Song Nothing()
		{
			Song Out;
			Out.Is = Song::State::Empty;
			return Out;
		}

		mutable std::mutex Lock; // guards the next two
		Song Its;
		std::string Wrong;
		dispatch_queue_t Line;
		dispatch_source_t Clock = nullptr;
		id Hears = nil;
		pid_t Allowed = 0, Refused = 0;
		double AskAgain = 0;
	};

	NowPlaying::NowPlaying() : Own(std::make_shared<Eye>()) { Own->Begin(); }
	NowPlaying::~NowPlaying() { Own->End(); }
	Song NowPlaying::Now() const { return Own->Now(); }
	std::string NowPlaying::Problem() const { return Own->Problem(); }
}
