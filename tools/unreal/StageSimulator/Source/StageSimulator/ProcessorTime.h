// Unreal does not say this in the same way on every computer. Knows nothing about Unreal.
#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace Stage
{
	/** Seconds that all processor cores together have worked for this program since it began. */
	double ProcessorTime();

	/** Ticks of all processors since the start of the computer: busy ones, and all. */
	void ComputerTicks(uint64_t& Busy, uint64_t& All);

	struct FProgram
	{
		uint32_t Id;
		std::string Name; // UTF-8
		double Seconds;   // as ProcessorTime
	};
	/** Every program but this one. Those of the system may be missing. Takes a while, so not for the thread that draws. */
	std::vector<FProgram> OtherPrograms();
}
