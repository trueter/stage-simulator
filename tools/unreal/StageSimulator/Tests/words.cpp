// Draws words as the app does, without Unreal: words <file of a font> <text>   Prints how far the words reach to the side, how many numbers the picture has, how many pixels are inside of a letter, how many milliseconds it took, and whether the letters come in order from the first to the last. words <file of a font> <text> <file>   writes the picture too
#include "../Source/StageSimulator/WordPicture.h"

#include <chrono>
#include <cstdio>
#include <fstream>
#include <iterator>
#ifdef _WIN32
#include <io.h>
#include <windows.h>
#endif

int main(int Count, char** Words)
{
	std::string Text = Count > 2 ? Words[2] : "";
#ifdef _WIN32 // the words of a command line are not UTF-8 there
	int Number = 0;
	wchar_t** const Wide = CommandLineToArgvW(GetCommandLineW(), &Number);
	if (Number > 2)
	{
		Text.resize(size_t(WideCharToMultiByte(CP_UTF8, 0, Wide[2], -1, nullptr, 0, nullptr, nullptr)));
		WideCharToMultiByte(CP_UTF8, 0, Wide[2], -1, Text.data(), int(Text.size()), nullptr, nullptr);
		Text.pop_back();
	}
#endif
	std::ifstream FontFile(Count > 1 ? Words[1] : "", std::ios::binary);
	const std::string Font{std::istreambuf_iterator<char>(FontFile), std::istreambuf_iterator<char>()};
	const Stage::WordSizes Sizes;
	const auto From = std::chrono::steady_clock::now();
	std::vector<Stage::Line> Lines = {{0, Text, {}, false, 0}, {10, std::string(), {}, false, 0}};
	Stage::Read::Finish(Lines);
	const Stage::WordPicture Its = Stage::PictureOf(Lines[0], Sizes, Font);
	const double Took = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - From).count();
	size_t Inside = 0;
	for (size_t I = 0; I < Its.Pixels.size(); I += 2) Inside += Its.Pixels[I] < 10923; // less than 0 half heights away
	Stage::Ink Letters;
	Letters.Wide = Sizes.Wide;
	Letters.High = Sizes.High;
	bool bInOrder = !Its.Pixels.empty() && Stage::DrawInk(Text, 2000, 300, Font, Letters) && !Letters.Letters.empty() && Letters.Letters.front().From == 0 && Letters.Letters.back().To == Text.size();
	for (size_t I = 1; I < Letters.Letters.size(); I++)
	{
		const Stage::LetterAt &A = Letters.Letters[I - 1], &B = Letters.Letters[I];
		bInOrder &= B.From >= A.To && (B.Top > A.Top ? B.Left < A.Left : B.Left >= A.Left && B.Right > B.Left);
	}
	std::printf("%g %zu %zu %.0f %d\n", double(Its.Half), Its.Pixels.size(), Inside, Took, int(bInOrder));
	if (Count < 4) return 0;
	std::FILE* const File = std::fopen(Words[3], "wb");
	if (!File) return 1;
	std::fwrite(Its.Pixels.data(), 2, Its.Pixels.size(), File);
	std::fclose(File);
	return 0;
}
