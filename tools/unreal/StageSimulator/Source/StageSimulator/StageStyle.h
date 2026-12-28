// How everything on the window looks: colours, letters, panels and buttons, in one place. The names and colours are those of the page, in packages/viewer/src/look.ts, and look.test.ts compares the two. Plan mode is a white drawing and has its own.
#pragma once

#include "CoreMinimal.h"
#include "Fonts/SlateFontInfo.h"
#include "Styling/SlateBrush.h"
#include "Styling/SlateTypes.h"

namespace StageStyle
{
	inline FLinearColor Of(uint32 Rgb, float Opacity = 1) { return FLinearColor::FromSRGBColor(FColor(uint8(Rgb >> 16), uint8(Rgb >> 8), uint8(Rgb))).CopyWithNewOpacity(Opacity); }

	// Each colour has one job. On a button, On means "on" or "chosen" and nothing else
	inline const FLinearColor Ground = Of(0x1a0914); // behind everything
	inline const FLinearColor Deep = Of(0x0a0307);   // what holds something: a field, the bar of a slider
	inline const FLinearColor Ink = Of(0xffeadb);
	inline const FLinearColor Soft = Of(0xdcae9d);   // what explains
	inline const FLinearColor On = Of(0xff8a2b);
	inline const FLinearColor OnInk = Of(0x250c02);  // letters on On
	inline const FLinearColor Line = Of(0x5a2a3f);   // edges, and what is off
	inline const FLinearColor Good = Of(0x7be0a0);
	inline const FLinearColor Wait = Of(0xffcf5c);   // something waits for a person
	inline const FLinearColor Stop = Of(0xff7a6b);
	inline const FLinearColor Cold = Of(0x7fd4ff);
	inline const FLinearColor Pink = Of(0xff5fa2);
	inline const FLinearColor Lamp = Of(0xffd76a);

	/** Familjen Grotesk, as on the page. Size: in points. */
	FSlateFontInfo Font(int32 Size, bool bBold = false);

	/** Behind a panel or a message. */
	FSlateBrush Panel(float Opacity = .92f);
	/** The same with a yellow edge: something waits for a person. */
	FSlateBrush Asks();
	/** A button that stands on the picture or in a panel. */
	FButtonStyle Button();
	/** Something to press that has no box until the hand is over it. */
	FButtonStyle Quiet();
	/** Where something is typed. */
	FEditableTextBoxStyle Field();
	/** Lives as long as the app, because a slider keeps only a pointer to it. */
	const FSliderStyle& Slider();
}
