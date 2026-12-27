// The box in which an agent asks for a restart of the app. It lies over everything, also over plan mode.
#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

class SRestartBox : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SRestartBox) {}
		SLATE_EVENT(FSimpleDelegate, OnGo)
		SLATE_EVENT(FSimpleDelegate, OnLater)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args);
	void Say(const FText& InHead, const FText& InWhy, const FText& InNext)
	{
		Head = InHead;
		Why = InWhy;
		Next = InNext;
	}

private:
	FText Head, Why, Next;
	FSlateBrush Panel;
	FButtonStyle Look;
};
