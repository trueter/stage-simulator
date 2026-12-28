// The sound of this Mac, through a tap of Core Audio (macOS 14.2 and later), or of a microphone. Unreal builds this without automatic reference counting.
#include "../SoundIn.h"

#define FVector AppleFVector // the name is Unreal's too
#import <AVFoundation/AVFoundation.h>
#import <CoreAudio/AudioHardwareTapping.h>
#import <CoreAudio/CATapDescription.h>
#import <CoreAudio/CoreAudio.h>
#import <Foundation/Foundation.h>
#undef FVector

#include <mutex>
#include <vector>

namespace Stage
{
	static AudioObjectPropertyAddress SoundAddress(AudioObjectPropertySelector What) { return {What, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain}; }

	/** Opened and closed on Control. The sound comes on Lots, a queue of its own, because closing waits for it. */
	struct SoundIn::Ear : std::enable_shared_from_this<SoundIn::Ear>
	{
		Ear(SoundFrom InFrom, Taker InTake) : bComputer(InFrom == SoundFrom::Computer), Take(std::move(InTake)), Control(dispatch_queue_create("stage.sound", DISPATCH_QUEUE_SERIAL)), Lots(dispatch_queue_create("stage.sound.lots", DISPATCH_QUEUE_SERIAL)) {}

		~Ear()
		{
			dispatch_release(Control);
			dispatch_release(Lots);
		}

		void Begin()
		{
			const std::shared_ptr<Ear> Me = shared_from_this();
			dispatch_async(Control, ^{ Me->Ask(); });
		}

		/** Returns at once, even while macOS still asks the person. */
		void End()
		{
			{
				std::lock_guard<std::mutex> Hold(Lock);
				bEnded = true;
			}
			const std::shared_ptr<Ear> Me = shared_from_this();
			dispatch_async(Control, ^{
				Me->Watch(false);
				Me->Close();
			});
		}

		std::string Problem() const
		{
			std::lock_guard<std::mutex> Hold(Lock);
			return Wrong;
		}

	private:
		bool HasEnded() const
		{
			std::lock_guard<std::mutex> Hold(Lock);
			return bEnded;
		}

		void Fail(const std::string& Why)
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Wrong = Why;
		}

		/** macOS ends a program that wants a microphone and does not say what for. The packaged app says it in its Info.plist, the editor does not. */
		void Ask()
		{
			if (HasEnded()) return;
			if (![NSBundle.mainBundle objectForInfoDictionaryKey:bComputer ? @"NSAudioCaptureUsageDescription" : @"NSMicrophoneUsageDescription"]) return Fail("Only the packaged app can listen, not the one that app.sh run starts.");
			if (bComputer) return Open();
			switch ([AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeAudio])
			{
			case AVAuthorizationStatusAuthorized: return Open();
			case AVAuthorizationStatusNotDetermined:
			{
				const std::shared_ptr<Ear> Me = shared_from_this();
				[AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL bYes) {
					dispatch_async(Me->Control, ^{
						if (bYes) Me->Open();
						else Me->Refused();
					});
				}];
				return;
			}
			default: return Refused();
			}
		}

		void Refused() { Fail("The microphone is not allowed. Switch it on for this app in System Settings, under Privacy & Security > Microphone, and start the app again."); }

		static AudioObjectID Usual(AudioObjectPropertySelector What)
		{
			AudioObjectID Out = kAudioObjectUnknown;
			UInt32 Size = sizeof(Out);
			const AudioObjectPropertyAddress Address = SoundAddress(What);
			return AudioObjectGetPropertyData(kAudioObjectSystemObject, &Address, 0, nullptr, &Size, &Out) == noErr ? Out : AudioObjectID(kAudioObjectUnknown);
		}

		void Open()
		{
			if (HasEnded()) return;
			OSStatus Went = noErr;
			Device = Usual(bComputer ? kAudioHardwarePropertyDefaultOutputDevice : kAudioHardwarePropertyDefaultInputDevice);
			if (Device == kAudioObjectUnknown) return Fail(bComputer ? "There is nothing on this Mac that plays sound." : "There is no microphone.");
			if (bComputer)
			{
				if (@available(macOS 14.2, *)) Went = OpenTap();
				else return Fail("This needs macOS 14.2 or later. The microphone works.");
			}
			Float64 Rate = 0;
			UInt32 Size = sizeof(Rate);
			const AudioObjectPropertyAddress Address = SoundAddress(kAudioDevicePropertyNominalSampleRate);
			if (Went == noErr) Went = AudioObjectGetPropertyData(Device, &Address, 0, nullptr, &Size, &Rate);
			if (Went == noErr)
			{
				const std::shared_ptr<Ear> Me = shared_from_this();
				Went = AudioDeviceCreateIOProcIDWithBlock(&Proc, Device, Lots, ^(const AudioTimeStamp*, const AudioBufferList* In, const AudioTimeStamp*, AudioBufferList*, const AudioTimeStamp*) { Me->Hear(In, Rate); });
			}
			if (Went == noErr) Went = AudioDeviceStart(Device, Proc);
			if (Went == noErr) return Watch(true);
			Close();
			Fail("macOS does not let the app listen (" + std::to_string(Went) + ").");
		}

		/** A device that nobody else sees, which hears what all programs play. They go on as before. */
		API_AVAILABLE(macos(14.2)) OSStatus OpenTap()
		{
			CFStringRef Plays = nullptr;
			UInt32 Size = sizeof(Plays);
			const AudioObjectPropertyAddress Address = SoundAddress(kAudioDevicePropertyDeviceUID);
			OSStatus Went = AudioObjectGetPropertyData(Device, &Address, 0, nullptr, &Size, &Plays);
			if (Went != noErr) return Went;
			@autoreleasepool
			{
				CATapDescription* About = [[CATapDescription alloc] initStereoGlobalTapButExcludeProcesses:@[]];
				About.name = @"Stage Simulator";
				About.privateTap = YES;
				About.muteBehavior = CATapUnmuted;
				Went = AudioHardwareCreateProcessTap(About, &Tap);
				if (Went == noErr)
				{
					NSString* const Uid = (__bridge NSString*)Plays;
					NSDictionary* const Whole = @{
						@kAudioAggregateDeviceNameKey : @"Stage Simulator listens",
						@kAudioAggregateDeviceUIDKey : NSUUID.UUID.UUIDString,
						@kAudioAggregateDeviceMainSubDeviceKey : Uid,
						@kAudioAggregateDeviceIsPrivateKey : @YES,
						@kAudioAggregateDeviceIsStackedKey : @NO,
						@kAudioAggregateDeviceTapAutoStartKey : @YES,
						@kAudioAggregateDeviceSubDeviceListKey : @[ @{@kAudioSubDeviceUIDKey : Uid} ],
						@kAudioAggregateDeviceTapListKey : @[ @{@kAudioSubTapDriftCompensationKey : @YES, @kAudioSubTapUIDKey : About.UUID.UUIDString} ]
					};
					Went = AudioHardwareCreateAggregateDevice((__bridge CFDictionaryRef)Whole, &Made);
					if (Went == noErr) Device = Made;
				}
				[About release];
			}
			CFRelease(Plays);
			return Went;
		}

		void Close()
		{
			if (Proc)
			{
				AudioDeviceStop(Device, Proc);
				AudioDeviceDestroyIOProcID(Device, Proc);
				Proc = nullptr;
			}
			if (Made != kAudioObjectUnknown) AudioHardwareDestroyAggregateDevice(Made);
			if (@available(macOS 14.2, *))
				if (Tap != kAudioObjectUnknown) AudioHardwareDestroyProcessTap(Tap);
			Made = Tap = Device = kAudioObjectUnknown;
		}

		/** Begins again when somebody plugs in headphones or picks another microphone. */
		void Watch(bool bOn)
		{
			if (bOn == (Changed != nil)) return;
			const AudioObjectPropertyAddress Address = SoundAddress(bComputer ? kAudioHardwarePropertyDefaultOutputDevice : kAudioHardwarePropertyDefaultInputDevice);
			if (bOn)
			{
				const std::weak_ptr<Ear> Its = weak_from_this();
				Changed = [^(UInt32, const AudioObjectPropertyAddress*) {
					const std::shared_ptr<Ear> Me = Its.lock();
					if (!Me || Me->HasEnded()) return;
					Me->Close();
					Me->Open();
				} copy];
				AudioObjectAddPropertyListenerBlock(kAudioObjectSystemObject, &Address, Control, Changed);
				return;
			}
			AudioObjectRemovePropertyListenerBlock(kAudioObjectSystemObject, &Address, Control, Changed);
			[Changed release];
			Changed = nil;
		}

		/** One channel out of all that come. A tap comes after what the device itself hears, such as the microphone of a headset. */
		void Hear(const AudioBufferList* In, double Rate)
		{
			if (!In || !In->mNumberBuffers) return;
			Lot.clear();
			UInt32 Channels = 0;
			for (UInt32 B = bComputer ? In->mNumberBuffers - 1 : 0; B < In->mNumberBuffers; B++)
			{
				const AudioBuffer& One = In->mBuffers[B];
				if (!One.mData || !One.mNumberChannels) continue;
				const float* const Data = static_cast<const float*>(One.mData);
				const size_t Count = One.mDataByteSize / sizeof(float) / One.mNumberChannels;
				if (Lot.size() < Count) Lot.resize(Count, 0.f);
				for (size_t I = 0; I < Count; I++)
					for (UInt32 C = 0; C < One.mNumberChannels; C++) Lot[I] += Data[I * One.mNumberChannels + C];
				Channels += One.mNumberChannels;
			}
			if (Lot.empty()) return;
			for (float& V : Lot) V /= float(Channels);
			std::lock_guard<std::mutex> Hold(Lock); // so that nobody is called after the end
			if (!bEnded) Take(Lot.data(), Lot.size(), Rate);
		}

		const bool bComputer;
		const Taker Take;
		mutable std::mutex Lock; // guards the next two
		bool bEnded = false;
		std::string Wrong;
		dispatch_queue_t Control, Lots;
		AudioObjectID Device = kAudioObjectUnknown, Tap = kAudioObjectUnknown, Made = kAudioObjectUnknown;
		AudioDeviceIOProcID Proc = nullptr;
		AudioObjectPropertyListenerBlock Changed = nil;
		std::vector<float> Lot;
	};

	SoundIn::SoundIn(SoundFrom From, Taker Take) : Own(std::make_shared<Ear>(From, std::move(Take))) { Own->Begin(); }
	SoundIn::~SoundIn() { Own->End(); }
	std::string SoundIn::Problem() const { return Own->Problem(); }
}
