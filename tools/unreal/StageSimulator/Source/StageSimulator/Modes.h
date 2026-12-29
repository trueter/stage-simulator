// What the window is for just now, and who runs the lights. The page has the same in packages/viewer/src/modes.ts, and modes.test.ts compares the two. Knows nothing about Unreal.
#pragma once

#include <limits>

namespace Stage
{
	/** Each shows only what it needs. Command and its number opens it, on Windows Control. */
	enum class Mode { Stage, Planning, Wiring, Dmx };
	inline constexpr const char* ModeNames[] = {"Stage", "Planning", "Wiring", "DMX"};
	/** Only Stage has tabs. */
	enum class Tab { Lights, Scene, Views };
	inline constexpr const char* TabNames[] = {"Lights", "Scene", "Views"};
	/** Live: somebody plays by hand. Autopilot: the lights follow the music. Demo: built-in programs. MadMapper: light data from outside. */
	enum class Runner { Live, Autopilot, Demo, MadMapper };
	inline constexpr const char* RunnerNames[] = {"Live", "Autopilot", "Demo", "MadMapper"};
	/** Both are drawings that cover the stage. */
	inline constexpr bool IsDrawing(Mode Its) { return Its == Mode::Planning || Its == Mode::Wiring; }
	inline constexpr int Modes = 4, Tabs = 3, Runners = 4;

	/** Always exactly one runs the lights. Whoever calls this looks afterwards whether Now() is another one. */
	class WhoRuns
	{
	public:
		/** After somebody has refused light data, it has to stay away for so many seconds before new data may take the lights by itself again. */
		static constexpr double Away = 60;

		Runner Now() const { return Its; }
		/** Who ran the lights before MadMapper. */
		Runner Before() const { return Last; }
		/** Light data took the lights by itself, and nobody has said yet whether that is fine. */
		bool HasTaken() const { return bTook; }
		/** Whether light data may take the lights by itself. */
		bool MayTake() const { return bTakes; }
		void LetTake(bool bMay)
		{
			bTakes = bMay;
			if (bMay) bRefused = false;
		}
		/** Somebody chooses. A hand always wins: data that arrives just now does not take the lights back. */
		void Pick(Runner To)
		{
			bTook = false;
			bRefused = To != Runner::MadMapper && bArrives;
			Go(To);
		}
		/** Gives the lights back to who had them before the data came. */
		void TakeBack() { Pick(Last); }
		/** Whether light data arrives, at a second. bEnded: it is over for good, not only quiet, so that there is no last light to keep. */
		void Data(bool bComes, double At, bool bEnded)
		{
			if (bArrives && !bComes) Gone = At;
			if (bComes && !bArrives && At - Gone >= Away) bRefused = false;
			bArrives = bComes;
			if (bComes && bTakes && !bRefused && Its != Runner::MadMapper)
			{
				bTook = true;
				Go(Runner::MadMapper);
			}
			else if (bEnded && bTook)
			{
				bTook = false;
				Go(Last);
			}
		}

	private:
		void Go(Runner To)
		{
			if (To == Its) return;
			Last = Its;
			Its = To;
		}

		Runner Its = Runner::Demo, Last = Runner::Demo;
		bool bTakes = true, bTook = false, bRefused = false, bArrives = false;
		double Gone = -std::numeric_limits<double>::infinity();
	};
}
