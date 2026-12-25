#include "../WindowSight.h"

#define FVector AppleFVector // the name is Unreal's too
#import <AppKit/AppKit.h>
#undef FVector
#include <atomic>

namespace Stage
{
	static std::atomic<bool> bInSight{true};

	bool IsWindowInSight()
	{
		static dispatch_once_t Once;
		dispatch_once(&Once, ^{
			// Unreal runs its game on a thread of its own, and AppKit speaks only to the main one
			dispatch_async(dispatch_get_main_queue(), ^{
				void (^Look)(NSNotification*) = ^(NSNotification*) { bInSight = (NSApp.occlusionState & NSApplicationOcclusionStateVisible) != 0; };
				Look(nil);
				[NSNotificationCenter.defaultCenter addObserverForName:NSApplicationDidChangeOcclusionStateNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:Look];
			});
		});
		return bInSight;
	}
}
