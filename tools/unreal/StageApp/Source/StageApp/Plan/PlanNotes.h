// The dimension lines of plan mode and their labels, always the same size on the screen.
#pragma once

#include <functional>
#include <map>

#include "PlanDrawing.h"

namespace Stage::Plan
{
	/** How wide words are on the screen. */
	using Letters = std::function<double(const std::string& Words, bool bBold)>;

	/** Something measured by hand. */
	struct Measured
	{
		int Id = 0;
		Sheet On = Sheet::Plan;
		Vec A, B;
	};

	/** Parts of the screen where no label may be, because something lies over them. */
	struct Room
	{
		double Left = 0, Top = 0, Right = 0, Bottom = 0;
	};

	struct Label
	{
		Spot At;
		double Angle = 0;
		std::string Code, Words;       // the code is bold
		double CodeAt = 0, WordsAt = 0; // their left ends, from the middle
		uint32_t Color = 0;
		bool bHalo = false;            // the name of a thing, not a measurement
	};

	/** What a click on the drawing would hit. */
	struct Target
	{
		std::string Code; // of a measurement
		int Own = 0;      // or the number of one made by hand
		bool bCross = false; // the cross that removes it
	};

	struct Notes
	{
		std::vector<Stroke> Strokes;
		std::vector<Plate> Plates;
		std::vector<Label> Labels;
		int Hidden = 0; // measurements that had no room for their label

		/** Bare: only the labels and the lines themselves count, not the space beside a line. */
		bool Hit(const Spot& P, bool bBare, Target& Out) const;

	private:
		struct Zone
		{
			Target Is;
			bool bLabel = false;
			Spot A, B;        // a line, or the middle of a label
			double Angle = 0, Wide = 0, High = 0;
		};
		std::vector<Zone> Zones; // later ones lie on top
		friend Notes Annotate(const Drawing&, const Look&, const std::vector<Measured>&, const std::map<std::string, double>&, const std::string&, const std::vector<Room>&, const Letters&);
	};

	/** Own: what was measured by hand. Fixes: corrected sizes by code. Open: the code of the measurement that is picked, or nothing. */
	Notes Annotate(const Drawing& About, const Look& L, const std::vector<Measured>& Own, const std::map<std::string, double>& Fixes, const std::string& Open, const std::vector<Room>& Taken, const Letters& Width);

	uint32_t ColorOf(Kind What, bool bFixed);
	/** A number of metres with two digits. */
	std::string Metres(double V);
	/** A name in the middle of a sentence. */
	std::string Small(std::string Name);
}
