// Draws words with Core Text. Unreal builds this without automatic reference counting.
#include "../WordPicture.h"

#define FVector AppleFVector // the name is Unreal's too
#import <CoreGraphics/CoreGraphics.h>
#import <CoreText/CoreText.h>
#import <Foundation/Foundation.h>
#undef FVector

namespace Stage
{
	/** Longer than so many times the height of its letters, and the words get two rows. */
	static constexpr double OneRow = 11;

	/** The font of the hand, if its file is there and has all these letters. */
	static CTFontDescriptorRef HandFor(NSString* Words, const std::string& File)
	{
		static const CTFontDescriptorRef Its = [&File]() -> CTFontDescriptorRef
		{
			NSData* const Data = [NSData dataWithContentsOfFile:[NSString stringWithUTF8String:File.c_str()]];
			return Data ? CTFontManagerCreateFontDescriptorFromData((CFDataRef)Data) : nullptr; // stays until the app closes
		}();
		if (!Its) return nullptr;
		const CTFontRef Font = CTFontCreateWithFontDescriptor(Its, 100, nullptr);
		std::vector<unichar> Units(Words.length);
		std::vector<CGGlyph> Glyphs(Words.length);
		[Words getCharacters:Units.data() range:NSMakeRange(0, Units.size())];
		const bool bAll = CTFontGetGlyphsForCharacters(Font, Units.data(), Glyphs.data(), CFIndex(Units.size()));
		CFRelease(Font);
		return bAll ? Its : nullptr;
	}

	/** The letters of a size, in rows no wider than Room. */
	static CTFramesetterRef Set(NSString* Words, double Size, CTFontDescriptorRef Hand)
	{
		const CTFontRef Font = Hand ? CTFontCreateWithFontDescriptor(Hand, Size, nullptr) : CTFontCreateUIFontForLanguage(kCTFontUIFontEmphasizedSystem, Size, nullptr); // the system's own brings the letters of every language along
		CTTextAlignment Middle = kCTTextAlignmentCenter;
		const CTParagraphStyleSetting Setting = {kCTParagraphStyleSpecifierAlignment, sizeof(Middle), &Middle};
		const CTParagraphStyleRef Style = CTParagraphStyleCreate(&Setting, 1);
		NSAttributedString* const Text = [[NSAttributedString alloc] initWithString:Words attributes:@{(id)kCTFontAttributeName : (id)Font, (id)kCTParagraphStyleAttributeName : (id)Style, (id)kCTForegroundColorFromContextAttributeName : @YES}];
		const CTFramesetterRef Out = CTFramesetterCreateWithAttributedString((CFAttributedStringRef)Text);
		[Text release];
		CFRelease(Style);
		CFRelease(Font);
		return Out;
	}

	bool DrawInk(const std::string& Words, int Room, int Rows, const std::string& Font, Ink& Out)
	{
		@autoreleasepool
		{
			NSString* const Text = [NSString stringWithUTF8String:Words.c_str()];
			if (!Text.length) return false;
			const auto SizeOf = [](CTFramesetterRef Its, double Width) { return CTFramesetterSuggestFrameSizeWithConstraints(Its, CFRangeMake(0, 0), nullptr, CGSizeMake(Width, CGFLOAT_MAX), nullptr); };
			constexpr double Trial = 100;
			const CTFontDescriptorRef Hand = HandFor(Text, Font);
			CTFramesetterRef Its = Set(Text, Trial, Hand);
			if (!Its) return false;
			CGSize Needs = SizeOf(Its, CGFLOAT_MAX);
			double Width = Needs.width + 1;
			if (Needs.width > OneRow * Trial) // the narrowest that still gives two rows, so that both are about as long
			{
				const double Two = SizeOf(Its, Needs.width * .75).height * 1.05;
				for (double Share = .5; Share <= .75; Share += .025)
				{
					Width = Needs.width * Share;
					if (SizeOf(Its, Width).height <= Two) break;
				}
				Needs = SizeOf(Its, Width);
			}
			CFRelease(Its);
			const double Scale = std::min(Room / std::max(1., double(Needs.width)), Rows / std::max(1., double(Needs.height)));
			Its = Set(Text, Trial * Scale, Hand);
			if (!Its) return false;
			const double High = SizeOf(Its, Width * Scale * 1.01).height * 1.02;

			Out.Pixels.assign(size_t(Out.Wide) * size_t(Out.High), 0);
			const CGColorSpaceRef Grey = CGColorSpaceCreateDeviceGray();
			const CGContextRef Paper = CGBitmapContextCreate(Out.Pixels.data(), size_t(Out.Wide), size_t(Out.High), 8, size_t(Out.Wide), Grey, kCGImageAlphaNone);
			CGColorSpaceRelease(Grey);
			if (Paper)
			{
				CGContextSetGrayFillColor(Paper, 1, 1);
				const CGPathRef Place = CGPathCreateWithRect(CGRectMake((Out.Wide - Width * Scale * 1.01) / 2, (Out.High - High) / 2, Width * Scale * 1.01, High), nullptr);
				const CTFrameRef Frame = CTFramesetterCreateFrame(Its, CFRangeMake(0, 0), Place, nullptr);
				CTFrameDraw(Frame, Paper);
				const CFArrayRef Lines = CTFrameGetLines(Frame);
				std::vector<CGPoint> Origins(size_t(CFArrayGetCount(Lines)));
				CTFrameGetLineOrigins(Frame, CFRangeMake(0, 0), Origins.data());
				std::vector<unichar> Units(Text.length);
				[Text getCharacters:Units.data() range:NSMakeRange(0, Units.size())];
				const std::vector<size_t> Bytes = BytesBefore(Units.data(), Units.size());
				Out.Letters.clear();
				for (size_t I = 0; I < Origins.size(); I++)
				{
					const CTLineRef One = static_cast<CTLineRef>(CFArrayGetValueAtIndex(Lines, CFIndex(I)));
					const CFRange Span = CTLineGetStringRange(One);
					CGFloat Above = 0, Below = 0;
					CTLineGetTypographicBounds(One, &Above, &Below, nullptr);
					const double Left = (Out.Wide - Width * Scale * 1.01) / 2 + Origins[I].x, Base = Out.High - (Out.High - High) / 2 - Origins[I].y; // Core Text counts from the bottom
					for (NSUInteger At = NSUInteger(Span.location), End = At + NSUInteger(Span.length); At < End;)
					{
						const NSUInteger Next = std::max(At + 1, NSMaxRange([Text rangeOfComposedCharacterSequenceAtIndex:At]));
						const double A = CTLineGetOffsetForStringIndex(One, CFIndex(At), nullptr), B = CTLineGetOffsetForStringIndex(One, CFIndex(std::min(Next, End)), nullptr);
						Out.Letters.push_back({Bytes[At], Bytes[std::min(Next, End)], float(Left + std::min(A, B)), float(Left + std::max(A, B)), float(Base - Above), float(Base + Below)});
						At = Next;
					}
				}
				CFRelease(Frame);
				CGPathRelease(Place);
				CGContextRelease(Paper);
			}
			CFRelease(Its);
			return Paper != nullptr;
		}
	}
}
