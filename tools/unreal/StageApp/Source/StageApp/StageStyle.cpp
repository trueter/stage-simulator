#include "StageStyle.h"

#include "Brushes/SlateNoResource.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Fonts/CompositeFont.h"
#include "HAL/FileManager.h"
#include "Misc/Paths.h"
#include "Styling/CoreStyle.h"

namespace StageStyle
{
	static constexpr float PanelRound = 10, ButtonRound = 7, FieldRound = 6;

	/** The two weights that the page uses. app.ts puts the files there. Without them the letters are Unreal's own. */
	static TSharedPtr<const FCompositeFont> Letters()
	{
		const auto File = [](const TCHAR* Weight) { return FPaths::ProjectContentDir() / TEXT("Data") / (FString(TEXT("FamiljenGrotesk-")) + Weight + TEXT(".ttf")); };
		const FString Usual = File(TEXT("500")), Bold = File(TEXT("700"));
		if (!IFileManager::Get().FileExists(*Usual) || !IFileManager::Get().FileExists(*Bold)) return nullptr;
		const TSharedRef<FStandaloneCompositeFont> Out = MakeShared<FStandaloneCompositeFont>(TEXT("Regular"), Usual, EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
		Out->DefaultTypeface.AppendFont(TEXT("Bold"), Bold, EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
		Out->FallbackTypeface.Typeface = FCoreStyle::GetDefaultFont()->DefaultTypeface; // for signs that it does not have
		return Out;
	}

	FSlateFontInfo Font(int32 Size, bool bBold)
	{
		static const TSharedPtr<const FCompositeFont> Its = Letters();
		const FName Weight = bBold ? TEXT("Bold") : TEXT("Regular");
		return Its ? FSlateFontInfo(Its, float(Size), Weight) : FCoreStyle::GetDefaultFontStyle(Weight, Size);
	}

	FSlateBrush Panel(float Opacity) { return FSlateRoundedBoxBrush(Ground.CopyWithNewOpacity(Opacity), PanelRound); }

	FSlateBrush Asks() { return FSlateRoundedBoxBrush(Ground.CopyWithNewOpacity(.97f), PanelRound, Wait, 1.5f); }

	FButtonStyle Button()
	{
		return FButtonStyle()
			.SetNormal(FSlateRoundedBoxBrush(Of(0x371f2b, .92f), ButtonRound))
			.SetHovered(FSlateRoundedBoxBrush(Line.CopyWithNewOpacity(.95f), ButtonRound))
			.SetPressed(FSlateRoundedBoxBrush(Of(0x7a3a50, .95f), ButtonRound))
			.SetNormalPadding(FMargin(0)).SetPressedPadding(FMargin(0));
	}

	FButtonStyle Quiet()
	{
		return FButtonStyle()
			.SetNormal(FSlateNoResource())
			.SetHovered(FSlateRoundedBoxBrush(Ink.CopyWithNewOpacity(.1f), FieldRound))
			.SetPressed(FSlateRoundedBoxBrush(Ink.CopyWithNewOpacity(.2f), FieldRound))
			.SetNormalPadding(FMargin(0)).SetPressedPadding(FMargin(0));
	}

	FEditableTextBoxStyle Field()
	{
		const FSlateRoundedBoxBrush Its(Deep, FieldRound, Ink.CopyWithNewOpacity(.18f), 1.f), Typing(Deep, FieldRound, On, 1.5f);
		return FEditableTextBoxStyle(FCoreStyle::Get().GetWidgetStyle<FEditableTextBoxStyle>("NormalEditableTextBox"))
			.SetBackgroundImageNormal(Its).SetBackgroundImageHovered(Its).SetBackgroundImageFocused(Typing).SetBackgroundImageReadOnly(Its)
			.SetForegroundColor(Ink).SetFocusedForegroundColor(Ink).SetBackgroundColor(FLinearColor::White);
	}

	static FSlateBrush Knob(const FLinearColor& Colour)
	{
		FSlateBrush Out = FSlateRoundedBoxBrush(Colour, 7.f);
		Out.ImageSize = FVector2D(14, 14);
		return Out;
	}

	const FSliderStyle& Slider()
	{
		static const FSliderStyle Its = []
		{
			const FSlateRoundedBoxBrush Bar(Line, 1.5f);
			return FSliderStyle().SetNormalThumbImage(Knob(Ink)).SetHoveredThumbImage(Knob(On)).SetDisabledThumbImage(Knob(Line))
				.SetNormalBarImage(Bar).SetHoveredBarImage(Bar).SetDisabledBarImage(Bar).SetBarThickness(3);
		}();
		return Its;
	}
}
