#include "Modules/ModuleManager.h"
#include "Updater.h"

#if PLATFORM_WINDOWS
#include <cstdlib>
/** Before anything of Unreal runs: no window, no wait. */
static const bool bOnlyForVelopack = []
{
	if (Stage::IsStartOfVelopack()) std::_Exit(0);
	return false;
}();
#endif

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, StageSimulator, "StageSimulator");
