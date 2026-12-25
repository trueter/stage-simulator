// What Unreal has written down about every surface, for the drawing steps that add light to it.
#pragma once

#include "RenderGraphUtils.h"

/** One of the pictures that Unreal draws surfaces into, such as GBufferA with their normals. Nothing if Unreal keeps them in another way. */
inline FRDGTextureRef FindSurface(const FRenderTargetBindingSlots& Targets, const TCHAR* Name)
{
	for (int32 I = 0; I < Targets.Output.Num(); I++)
	{
		const FRDGTextureRef Texture = Targets.Output[I].GetTexture();
		if (Texture && !FCString::Strcmp(Texture->Name, Name)) return Texture;
	}
	return nullptr;
}
