// An agent asks for the app to be restarted, for example because a new build is ready. A person answers in the box, or nobody has touched the app for a while and it counts down.
// Knows nothing about Unreal, so Tests/restart.cpp can check it without. All times are seconds on any clock that only goes up.
#pragma once

#include <string>

namespace Stage
{
	class RestartAsk
	{
	public:
		static constexpr bool bByItself = true;     // false: only the button restarts the app
		static constexpr double Untouched = 300;    // after so long without a hand on the app nobody seems to use it
		static constexpr double Countdown = 60;     // and then everybody can still say no for so long
		static constexpr double Gone = 15;          // whoever asks has to ask again and again. After so much silence nobody wants it any more
		static constexpr double Later = 900;        // for so long after "Later" nobody may ask again

		enum class Step { Nobody, Waits, Counts, PutOff, Agreed };

		/** Asks, or says that somebody still wants it. Who: a key that every agent makes for itself. Gives back nothing, or what to tell the agent. */
		std::string Ask(const std::string& Who, const std::string& Name, const std::string& Why, double Now);
		void Cancel(const std::string& Who);

		/** Once in every frame. Busy: why it must not restart by itself now, or empty. Quiet: seconds since a hand touched the app. */
		void Tick(double Now, const std::string& Busy, double Quiet);
		/** The two buttons. */
		void Go();
		void PutOff(double Now);

		Step Now(double At) const;
		bool IsShown() const { return It == Step::Waits || It == Step::Counts; }
		const std::string& Who() const { return Its; }
		/** Such as "Plan mode agent wants to restart the app". */
		std::string Head() const { return Called + " wants to restart the app"; }
		const std::string& Reason() const { return For; }
		/** What happens next, for the box and for the agent. */
		std::string Next(double At) const;

	private:
		Step It = Step::Nobody; // never PutOff: that is only a time
		std::string Its, Called, For, Held;
		double Heard = 0, CountFrom = 0, Until = 0;
	};
}
