// Draws words as the app does, without Unreal: words <text>   Prints how far the words reach to the side, then how many pixels are inside of a letter, then the picture as bytes, if there is a file to write it to: words <text> <file>
#include "../Source/StageSimulator/WordPicture.h"

#include <chrono>
#include <cstdio>
#ifdef _WIN32
#include <io.h>
#include <windows.h>
#endif

int main(int Count, char** Words)
{
	std::string Text = Count > 1 ? Words[1] : "";
#ifdef _WIN32 // the words of a command line are not UTF-8 there
	int Number = 0;
	wchar_t** const Wide = CommandLineToArgvW(GetCommandLineW(), &Number);
	if (Number > 1)
	{
		Text.resize(size_t(WideCharToMultiByte(CP_UTF8, 0, Wide[1], -1, nullptr, 0, nullptr, nullptr)));
		WideCharToMultiByte(CP_UTF8, 0, Wide[1], -1, Text.data(), int(Text.size()), nullptr, nullptr);
		Text.pop_back();
	}
#endif
	const Stage::WordSizes Sizes;
	const auto From = std::chrono::steady_clock::now();
	const Stage::WordPicture Its = Stage::PictureOf(Text, Sizes);
	const double Took = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - From).count();
	size_t Inside = 0;
	for (const uint8_t V : Its.Pixels) Inside += V < 42; // less than 0 half heights away
	std::printf("%g %zu %zu %.0f\n", double(Its.Half), Its.Pixels.size(), Inside, Took);
	if (Count < 3) return 0;
	std::FILE* const File = std::fopen(Words[2], "wb");
	if (!File) return 1;
	std::fwrite(Its.Pixels.data(), 1, Its.Pixels.size(), File);
	std::fclose(File);
	return 0;
}
