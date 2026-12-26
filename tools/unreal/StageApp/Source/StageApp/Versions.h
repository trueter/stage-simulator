// Compares versions. Knows nothing about Unreal, so Tests/versions.cpp checks it without.
#pragma once

#include <array>
#include <string_view>

namespace Stage
{
	/** Reads 0.1.2 or v0.1.2, also from a build between two releases such as 0.1.2-5-g3880f5c. False if it is neither. */
	inline bool ReadVersion(std::string_view Text, std::array<int, 3>& Out)
	{
		if (!Text.empty() && Text[0] == 'v') Text.remove_prefix(1);
		for (size_t Part = 0; Part < 3; Part++)
		{
			if (Part)
			{
				if (Text.empty() || Text[0] != '.') return false;
				Text.remove_prefix(1);
			}
			int Number = 0;
			size_t Digits = 0;
			for (; Digits < Text.size() && Text[Digits] >= '0' && Text[Digits] <= '9'; Digits++)
			{
				if (Digits == 6) return false;
				Number = Number * 10 + (Text[Digits] - '0');
			}
			if (!Digits) return false;
			Text.remove_prefix(Digits);
			Out[Part] = Number;
		}
		return Text.empty() || Text[0] == '-';
	}

	/** Whether a release is newer than this app. No if one of them has no number, such as the app of somebody who has the code without its tags. */
	inline bool IsNewer(std::string_view Release, std::string_view App)
	{
		std::array<int, 3> There{}, Here{};
		return ReadVersion(Release, There) && ReadVersion(App, Here) && There > Here;
	}
}
