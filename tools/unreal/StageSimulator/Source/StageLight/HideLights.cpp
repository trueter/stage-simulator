// The only file that needs the inside of Unreal's renderer. If a new version of Unreal breaks something here, it is this.
#include "HideLights.h"

#include "ScenePrivate.h"

int32 HideLights(FSceneView& View, int32 Channel)
{
	FViewInfo& Inside = static_cast<FViewInfo&>(View);
	const FScene* Scene = View.Family->Scene ? View.Family->Scene->GetRenderScene() : nullptr;
	int32 Hidden = 0;
	if (Scene) for (auto It = Scene->Lights.CreateConstIterator(); It; ++It)
	{
		const FLightSceneInfo* Light = It->LightSceneInfo;
		if (!(Light->Proxy->GetLightingChannelMask() & (1 << Channel)) || !Inside.VisibleLightInfos.IsValidIndex(Light->Id)) continue;
		FVisibleLightViewInfo& Seen = Inside.VisibleLightInfos[Light->Id];
		if (Seen.bInViewFrustum) Hidden++;
		Seen.bInViewFrustum = false; // bInDrawRange stays, which is what bounced light asks for
	}
	return Hidden;
}
