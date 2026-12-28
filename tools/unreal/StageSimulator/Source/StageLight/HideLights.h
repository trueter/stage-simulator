#pragma once

#include "CoreMinimal.h"

class FSceneView;

/** Unreal draws one step for every light that a view can see. This makes the view forget all lights on this lighting channel, once Unreal has
 *  noted them for bounced light and haze: those still get their light, and only the steps are gone. Gives back how many it forgot. */
int32 HideLights(FSceneView& View, int32 Channel);
