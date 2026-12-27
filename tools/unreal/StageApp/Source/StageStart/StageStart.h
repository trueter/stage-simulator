// The picture of the dark stage that fills the window while the engine loads, instead of black. A module of its own, because it has to be there before the engine is.
// It is the first moment of the opening, taken in the app itself (README.md, The opening). StageOverlay.cpp keeps it in front until the stage has been drawn, and fades it out.
#pragma once

#include "CoreMinimal.h"

struct FSlateBrush;

namespace Stage
{
	/** Null if there is none: in a test, in the editor, without the file, and after LetGo. */
	STAGESTART_API const FSlateBrush* StartPicture();
	/** Nobody shows it any more. */
	STAGESTART_API void LetGoOfStartPicture();
}
