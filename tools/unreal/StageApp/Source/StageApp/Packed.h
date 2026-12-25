// Many numbers in one line of text, as app.ts writes them into Content/Data.
#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Misc/Base64.h"

template <class T>
bool Unpack(const TSharedPtr<FJsonObject>& All, const TCHAR* Name, TArray<T>& Out)
{
	TArray<uint8> Bytes;
	if (!FBase64::Decode(All->GetStringField(Name), Bytes) || Bytes.IsEmpty() || Bytes.Num() % sizeof(T)) return false;
	Out.SetNumUninitialized(Bytes.Num() / sizeof(T));
	FMemory::Memcpy(Out.GetData(), Bytes.GetData(), Bytes.Num());
	return true;
}
