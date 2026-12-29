#include "WithoutPlace.h"

#include "SentryEvent.h"
#include "SentryVariant.h"

USentryEvent* UWithoutPlace::HandleBeforeSend_Implementation(USentryEvent* Event, USentryHint* Hint)
{
	Event->RemoveContext(TEXT("culture"));
	Event->RemoveContext(TEXT("app"));
	TMap<FString, FSentryVariant> Device;
	if (Event->TryGetContext(TEXT("device"), Device))
	{
		for (const TCHAR* Name : {TEXT("locale"), TEXT("timezone"), TEXT("boot_time"), TEXT("name"), TEXT("id")}) Device.Remove(Name);
		Event->SetContext(TEXT("device"), Device);
	}
	return Event;
}
