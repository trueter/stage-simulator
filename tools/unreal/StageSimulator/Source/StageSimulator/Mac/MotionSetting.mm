#include "../LessMotion.h"

#define FVector AppleFVector // the name is Unreal's too
#import <AppKit/AppKit.h>
#undef FVector

namespace Stage
{
	/** System Settings > Accessibility > Display (or Motion) > Reduce motion. */
	bool SystemWantsLessMotion() { return NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion; }
}
