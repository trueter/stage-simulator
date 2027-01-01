// Types on the arrow keys without Unreal, for secret.test.ts: says after which key of each word the two stages came.
#include "../Source/StageSimulator/SecretKeys.h"
#include <cstdio>

int main(int Count, char** Words)
{
	for (int I = 1; I < Count; I++)
	{
		Stage::SecretKeys Keys;
		int At = 0, Came = 0;
		for (const char* Key = Words[I]; *Key; Key++)
		{
			At++;
			if (Keys.Press(*Key)) Came = Came * 100 + At;
		}
		std::printf("%d\n", Came);
	}
}
