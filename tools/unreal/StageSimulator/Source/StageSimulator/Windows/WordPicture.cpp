// Draws words with GDI, which knows how to put together the letters of every language and takes those that a font lacks from another one.
#include "../WordPicture.h"

#if __has_include("Windows/AllowWindowsPlatformTypes.h") // as in LightSockets.cpp
#include "Windows/AllowWindowsPlatformTypes.h"
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

namespace Stage
{
	/** Longer than so many times the height of its letters, and the words get two rows. */
	static constexpr double OneRow = 11;

	static HFONT Letters(int Size) { return CreateFontW(-Size, 0, 0, 0, FW_BOLD, FALSE, FALSE, FALSE, DEFAULT_CHARSET, OUT_TT_PRECIS, CLIP_DEFAULT_PRECIS, ANTIALIASED_QUALITY, DEFAULT_PITCH | FF_SWISS, L"Segoe UI"); }

	bool DrawInk(const std::string& Words, int Room, int Rows, Ink& Out)
	{
		std::wstring Text(size_t(std::max(0, MultiByteToWideChar(CP_UTF8, 0, Words.data(), int(Words.size()), nullptr, 0))), 0);
		if (Text.empty()) return false;
		MultiByteToWideChar(CP_UTF8, 0, Words.data(), int(Words.size()), Text.data(), int(Text.size()));

		const HDC Paper = CreateCompatibleDC(nullptr);
		if (!Paper) return false;
		BITMAPINFO About{};
		About.bmiHeader.biSize = sizeof(About.bmiHeader);
		About.bmiHeader.biWidth = Out.Wide;
		About.bmiHeader.biHeight = -Out.High; // the first row is the upper one
		About.bmiHeader.biPlanes = 1;
		About.bmiHeader.biBitCount = 32;
		About.bmiHeader.biCompression = BI_RGB;
		void* Bits = nullptr;
		const HBITMAP Sheet = CreateDIBSection(Paper, &About, DIB_RGB_COLORS, &Bits, nullptr, 0);
		bool bDone = false;
		if (Sheet && Bits)
		{
			const HGDIOBJ OldSheet = SelectObject(Paper, Sheet);
			constexpr UINT How = DT_CENTER | DT_NOPREFIX | DT_WORDBREAK;
			const auto SizeOf = [&](LONG Width)
			{
				RECT Box = {0, 0, Width, 0};
				DrawTextW(Paper, Text.data(), int(Text.size()), &Box, How | DT_CALCRECT);
				return SIZE{Box.right - Box.left, Box.bottom - Box.top};
			};
			constexpr int Trial = 100;
			HFONT Font = Letters(Trial);
			HGDIOBJ OldFont = SelectObject(Paper, Font);
			const SIZE Whole = SizeOf(1 << 20);
			SIZE Needs = Whole;
			if (Whole.cx > OneRow * Trial) // the narrowest that still gives two rows, so that both are about as long
				for (int Share = 20; Share <= 30; Share++)
				{
					const SIZE Try = SizeOf(LONG(double(Whole.cx) * Share / 40));
					if (Try.cy > Whole.cy * 2 && Share < 30) continue;
					Needs = Try;
					break;
				}
			SelectObject(Paper, OldFont);
			DeleteObject(Font);

			const double Scale = std::min(double(Room) / std::max(1L, long(Needs.cx)), double(Rows) / std::max(1L, long(Needs.cy)));
			Font = Letters(std::max(1, int(Trial * Scale)));
			OldFont = SelectObject(Paper, Font);
			const LONG Width = LONG(double(Needs.cx) * Scale * 1.02) + 2;
			const SIZE Real = SizeOf(Width);
			RECT Box = {(Out.Wide - Width) / 2, (Out.High - Real.cy) / 2, (Out.Wide + Width) / 2, (Out.High + Real.cy) / 2 + 1};
			SetBkMode(Paper, TRANSPARENT);
			SetTextColor(Paper, RGB(255, 255, 255));
			DrawTextW(Paper, Text.data(), int(Text.size()), &Box, How | DT_NOCLIP);
			GdiFlush();
			SelectObject(Paper, OldFont);
			DeleteObject(Font);

			const uint8_t* const From = static_cast<const uint8_t*>(Bits);
			Out.Pixels.resize(size_t(Out.Wide) * size_t(Out.High));
			for (size_t I = 0; I < Out.Pixels.size(); I++) Out.Pixels[I] = From[I * 4 + 1];
			bDone = true;
			SelectObject(Paper, OldSheet);
		}
		if (Sheet) DeleteObject(Sheet);
		DeleteDC(Paper);
		return bDone;
	}
}
