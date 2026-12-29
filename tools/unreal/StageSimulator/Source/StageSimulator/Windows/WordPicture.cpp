// Draws words with Uniscribe, which knows how to put together the letters of every language, where a row may end, and takes letters that Segoe UI lacks from another font.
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
#include <usp10.h>
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

#include <cstdlib>
#include <utility>

namespace Stage
{
	/** Longer than so many times the height of its letters, and the words get two rows. */
	static constexpr double OneRow = 11;

	static HFONT Letters(int Size, bool bHand) { return CreateFontW(-Size, 0, 0, 0, bHand ? FW_NORMAL : FW_BOLD, 0, 0, 0, DEFAULT_CHARSET, OUT_TT_PRECIS, CLIP_DEFAULT_PRECIS, ANTIALIASED_QUALITY, DEFAULT_PITCH | FF_DONTCARE, bHand ? L"Sriracha" : L"Segoe UI"); }

	static std::wstring Wide(const std::string& From)
	{
		std::wstring Out(size_t(std::max(0, MultiByteToWideChar(CP_UTF8, 0, From.data(), int(From.size()), nullptr, 0))), 0);
		if (!Out.empty()) MultiByteToWideChar(CP_UTF8, 0, From.data(), int(From.size()), Out.data(), int(Out.size()));
		return Out;
	}

	/** Whether the font of the hand is there and has all these letters. */
	static bool HasAll(HDC Paper, const std::string& Font, const std::wstring& Text)
	{
		static const bool bThere = [&Font]
		{
			DWORD Count = 0;
			return !Font.empty() && AddFontMemResourceEx(const_cast<char*>(Font.data()), DWORD(Font.size()), nullptr, &Count) && Count > 0; // only for this app, until it closes
		}();
		if (!bThere) return false;
		const HFONT Its = Letters(100, true);
		const HGDIOBJ Old = SelectObject(Paper, Its);
		std::vector<WORD> Glyphs(Text.size());
		const bool bDone = GetGlyphIndicesW(Paper, Text.data(), int(Text.size()), Glyphs.data(), GGI_MARK_NONEXISTING_GLYPHS) != GDI_ERROR;
		SelectObject(Paper, Old);
		DeleteObject(Its);
		return bDone && std::none_of(Glyphs.begin(), Glyphs.end(), [](WORD G) { return G == 0xFFFF; });
	}

	/** Some letters of the words in a row, ready to be measured and drawn. */
	class Row
	{
	public:
		Row(HDC InPaper, const std::wstring& Text, size_t InFrom, size_t InTo) : From(InFrom), To(InTo)
		{
			if (FAILED(ScriptStringAnalyse(InPaper, Text.data() + From, int(To - From), int(To - From) * 3 / 2 + 16, -1, SSA_BREAK | SSA_GLYPHS | SSA_FALLBACK | SSA_LINK, 0, nullptr, nullptr, nullptr, nullptr, nullptr, &Its))) Its = nullptr;
		}
		~Row() { if (Its) ScriptStringFree(&Its); }
		Row(const Row&) = delete;
		Row& operator=(const Row&) = delete;

		explicit operator bool() const { return Its != nullptr; }
		SIZE Size() const { return *ScriptString_pSize(Its); }
		const SCRIPT_LOGATTR& About(size_t Letter) const { return ScriptString_pLogAttr(Its)[Letter - From]; }
		/** Where a letter begins, or with bEnd where it ends, from the left end of the row. */
		int Place(size_t Letter, bool bEnd) const
		{
			int Out = 0;
			ScriptStringCPtoX(Its, int(Letter - From), bEnd, &Out);
			return Out;
		}
		void Draw(int X, int Y) const { ScriptStringOut(Its, X, Y, 0, nullptr, 0, 0, 0); }

		const size_t From, To;

	private:
		SCRIPT_STRING_ANALYSIS Its = nullptr;
	};

	bool DrawInk(const std::string& Words, int Room, int Rows, const std::string& Font, Ink& Out)
	{
		const std::wstring Text = Wide(Words);
		if (Text.empty()) return false;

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
			constexpr int Trial = 100;
			const bool bHand = HasAll(Paper, Font, Text);
			const HFONT Small = Letters(Trial, bHand);
			const HGDIOBJ OldFont = SelectObject(Paper, Small);
			std::vector<std::pair<size_t, size_t>> Spans = {{0, Text.size()}};
			SIZE Needs = {0, 0};
			if (const Row Whole(Paper, Text, 0, Text.size()); Whole)
			{
				Needs = Whole.Size();
				if (Needs.cx > OneRow * Trial) // two rows, both about as long
				{
					size_t Best = 0;
					const auto Off = [&](size_t I) { return std::abs(Whole.Place(I, false) * 2 - Needs.cx); };
					for (size_t I = 1; I < Text.size(); I++)
						if (Whole.About(I).fSoftBreak && (!Best || Off(I) < Off(Best))) Best = I;
					size_t First = Best;
					while (First > 1 && Text[First - 1] == L' ') First--;
					if (Best) Spans = {{0, First}, {Best, Text.size()}};
				}
			}
			LONG Widest = 1, High = 1;
			for (const auto& [From, To] : Spans)
				if (const Row One(Paper, Text, From, To); One)
				{
					Widest = std::max(Widest, One.Size().cx);
					High = std::max(High, One.Size().cy);
				}
			SelectObject(Paper, OldFont);
			DeleteObject(Small);

			const HFONT Large = Letters(std::max(1, int(Trial * std::min(double(Room) / double(Widest), double(Rows) / double(High * LONG(Spans.size()))))), bHand);
			SelectObject(Paper, Large);
			SetBkMode(Paper, TRANSPARENT);
			SetTextColor(Paper, RGB(255, 255, 255));
			std::vector<size_t> Bytes = BytesBefore(Text.data(), Text.size());
			Out.Letters.clear();
			bDone = Needs.cx > 0;
			for (size_t I = 0; I < Spans.size() && bDone; I++)
			{
				const Row One(Paper, Text, Spans[I].first, Spans[I].second);
				bDone = bool(One);
				if (!bDone) break;
				const SIZE Its = One.Size();
				const int X = (Out.Wide - Its.cx) / 2, Y = (Out.High - Its.cy * int(Spans.size())) / 2 + Its.cy * int(I);
				One.Draw(X, Y);
				for (size_t At = One.From; At < One.To;)
				{
					size_t Next = At + 1;
					while (Next < One.To && !One.About(Next).fCharStop) Next++; // a letter and its marks
					const int A = One.Place(At, false), B = One.Place(Next - 1, true);
					Out.Letters.push_back({Bytes[At], Bytes[Next], float(X + std::min(A, B)), float(X + std::max(A, B)), float(Y), float(Y + Its.cy)});
					At = Next;
				}
			}
			GdiFlush();
			SelectObject(Paper, OldFont);
			DeleteObject(Large);

			const uint8_t* const From = static_cast<const uint8_t*>(Bits);
			Out.Pixels.resize(size_t(Out.Wide) * size_t(Out.High));
			for (size_t I = 0; I < Out.Pixels.size(); I++) Out.Pixels[I] = From[I * 4 + 1];
			SelectObject(Paper, OldSheet);
		}
		if (Sheet) DeleteObject(Sheet);
		DeleteDC(Paper);
		return bDone;
	}
}
