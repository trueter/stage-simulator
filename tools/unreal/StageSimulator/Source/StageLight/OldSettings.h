// The app was called Why Not Stage, and its Unreal project StageApp. Unreal keeps what an app remembers in a folder with the name of its project, so the renamed app would forget everything.
#pragma once

namespace Stage
{
	/** At the first start under the new name, takes over the settings and what has been measured in plan mode. Has to come before Unreal reads the size of the window. */
	void TakeOldSettings();
}
