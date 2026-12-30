#include "../WindowSight.h"

/** Wayland tells no program whether its window is covered. So the app always draws at full speed, which is better than a slow window that somebody looks at. */
bool Stage::IsWindowInSight() { return true; }
