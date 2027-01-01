// The keys that bring Play and Grove under Fun: up, up, down, down, left, left, right, right. Without Unreal, for Tests/secret.cpp.
#pragma once

namespace Stage
{
	class SecretKeys
	{
	public:
		/** U, D, L or R for an arrow key, anything else for another key. Whether this was the last of them. */
		bool Press(char Key)
		{
			static constexpr char Order[] = "UUDDLLRR";
			static constexpr int All = sizeof(Order) - 1;
			if (Key == Order[Right]) Right++;
			else if (Key != 'U') Right = 0;
			else if (Right != 2) Right = 1; // after three times up, the last two count
			if (Right < All) return false;
			Right = 0;
			return true;
		}

	private:
		int Right = 0; // how many were right so far
	};
}
