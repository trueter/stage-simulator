#include "LessMotion.h"

#include "LastPicked.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

namespace Stage
{
	bool WantsLessMotion()
	{
		static const bool bIt = !FLastPicked::IsATest() && (FParse::Param(FCommandLine::Get(), TEXT("StageLessMotion")) || SystemWantsLessMotion());
		return bIt;
	}
}
