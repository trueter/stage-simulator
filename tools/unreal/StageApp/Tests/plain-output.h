// Windows writes a carriage return before every line feed, also in the middle of numbers written as bytes. The tests want the bytes as they are, as everywhere else.
#pragma once
#ifdef _WIN32
#include <cstdio>
#include <fcntl.h>
#include <io.h>
[[maybe_unused]] static const int PlainOutput = _setmode(_fileno(stdout), _O_BINARY);
#endif
