#pragma once

#include "SentryBeforeSendHandler.h"
#include "WithoutPlace.generated.h"

/** Takes out what Sentry's library for the Mac adds by itself and nobody needs: language, time zone, when the computer was started, and a number made from the app and the computer. */
UCLASS()
class UWithoutPlace : public USentryBeforeSendHandler
{
	GENERATED_BODY()

public:
	virtual USentryEvent* HandleBeforeSend_Implementation(USentryEvent* Event, USentryHint* Hint) override;
};
