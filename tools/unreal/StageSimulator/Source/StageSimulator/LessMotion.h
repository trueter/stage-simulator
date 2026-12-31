// Whether the computer asks for less motion, as the page asks its browser. Mac/MotionSetting.mm and Windows/MotionSetting.cpp find out. On Linux only -StageLessMotion says so.
#pragma once

namespace Stage
{
	/** What the settings of the system say just now. */
	bool SystemWantsLessMotion();

	/**
	 * Then nothing moves by itself: the camera is at once where it is to go, light demos stand still until somebody gives them a speed, and people, animals and fire stay as they are.
	 * Light data always plays as it arrives. Asks the system once, at the start. -StageLessMotion says yes whatever the system says. Never in a test, which always shows the same.
	 */
	bool WantsLessMotion();
}
