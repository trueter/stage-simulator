// Checks which release counts as newer, for app.test.ts. Says which line is wrong.
#include "../Source/StageSimulator/Versions.h"
#include <cstdio>

static int Wrong = 0;
static void Is(bool bRight, int Line)
{
	if (bRight) return;
	std::printf("line %d is wrong\n", Line);
	Wrong++;
}
#define IS(What) Is((What), __LINE__)

int main()
{
	using Stage::IsNewer;
	IS(IsNewer("v0.1.2", "0.1.1") && IsNewer("0.2.0", "0.1.9") && IsNewer("v1.0.0", "0.9.9") && IsNewer("0.1.10", "0.1.9"));
	IS(!IsNewer("v0.1.1", "0.1.1") && !IsNewer("v0.1.1", "0.1.2") && !IsNewer("0.9.9", "1.0.0"));
	IS(!IsNewer("v0.1.1", "0.1.1-5-g3880f5c") && IsNewer("v0.1.2", "0.1.1-5-g3880f5c")); // built between two releases
	IS(!IsNewer("v0.1.2", "unknown") && !IsNewer("v0.1.2", "3880f5c") && !IsNewer("v0.1.2", ""));
	for (const char* Bad : {"", "v", "9", "9.9", "9.9.", "9.9.9.9", "9.9.9x", "9..9", "-9.9.9", "9999999.0.0", "newest", "vv9.9.9"}) IS(!IsNewer(Bad, "0.1.1"));
	if (!Wrong) std::printf("ok\n");
	return Wrong;
}
