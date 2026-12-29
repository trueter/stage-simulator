// Plan mode without its looks: which sheet is open, what the hand does to it, what was measured, and which sizes were corrected.
#pragma once

#include "PlanMeasure.h"

namespace Stage::Plan
{
	class Board
	{
	public:
		Board() : Eye(About), Ruler(About) {}
		Board(const Board&) = delete;
		Board& operator=(const Board&) = delete;

		/** False if the drawing cannot be read. */
		bool Load(const std::string& Text) { return About.Load(Text); }
		/** The cables of the same stage. Places, corrections and what was measured by hand count for both, and no code is in both. */
		bool LoadWiring(const std::string& Text) { return Other.Load(Text); }
		bool HasWiring() const { return !Other.Readings.empty(); }
		/** Whether the wiring is open, and not the measured drawing. */
		bool IsWiring() const { return bWiring; }
		/** Goes to the other one, on the same sheet and seen from the same place. */
		void Show(bool bIt);
		/** Goes to the one that has this code. False if neither does. */
		bool Reach(const std::string& Code);
		/** The one that is open. */
		const Drawing& Get() const { return About; }

		Sheet On() const { return Open; }
		void Go(Sheet To);
		/** Opens the 3D drawing as the camera of the stage sees the stage, until Fit shows all of it again. */
		void GoTo(const Stand& Place);
		/** Where that is by now. Nothing when the 3D drawing has no perspective. */
		std::optional<Stand> Standing() const { return Eye.Standing(); }
		/** Whether a hand has moved it away from there since. */
		bool HasGone() const { return Eye.HasGone(); }
		/** Taken: where no label may be. Window: the whole window, seen from here. */
		void Resize(double Wide, double High, const std::vector<Room>& Taken, const Room& Window);
		void Write(Letters In);

		// ---- The hand ----
		void Down(const Spot& At, bool bMain);
		/** A hand that is dragging already goes on here: whatever it does now is no click. */
		void Grab(const Spot& At, bool bMain);
		void Move(const Spot& At, bool bAlt, bool bShift);
		void Up(const Spot& At, bool bAlt, bool bShift);
		void Cancel() { bDown = false; }
		void Leave();
		bool IsDragging() const { return bDown && Moved >= Slack; }
		void Zoom(double By, const Spot& Round);
		void Fit();

		// ---- Measuring by hand ----
		const Measuring& Tool() const { return Ruler; }
		void TurnOn(bool bIt);
		void Hold(Plan::Hold K, bool bIsDown);
		void Stick(Plan::Hold K);
		/** Drops what has begun. False if nothing had. */
		bool Restart();
		/** What has begun, or else the last measurement. */
		void Undo();
		void Clear();
		/** The same without a hand, for StageControl. Gives back its number. On a flat sheet only what can be seen there counts. */
		int Measure(Sheet Where, const Vec& A, Vec B);
		/** False if there is no measurement with this number. */
		bool Remove(int Id);
		bool bHelp = true; // the explanation is open

		// ---- One measurement, and what people found on site ----
		const Reading* Picked() const { return About.Find(Chosen); }
		/** Nothing to put it away. Goes to a sheet that has it. */
		void Pick(const std::string& Code);
		double Fixed(const std::string& Code) const; // 0: not corrected
		/** Takes what somebody typed. */
		void Fix(const std::string& Code, const std::string& Typed);
		/** How many the open drawing has. */
		size_t Fixes() const;
		/** Its corrections, as a text to send. */
		std::string Letter() const;

		// ---- To keep for the next time ----
		std::string Keep() const;
		void Restore(const std::string& Text);

		// ---- To draw ----
		const Look& Seen();
		const Notes& Over();
		const Marks& AtPointer();
		/** Goes up whenever the picture has to be painted again, and whenever there is something new to keep. */
		int Version() const { return Changes; }
		int KeepVersion() const { return Kept; }
		/** Metres of the scale bar. 0 in perspective, where a metre has no one length. */
		double Bar();

	private:
		static constexpr double Slack = 5; // a hand that moves less than this between down and up clicks

		void Changed();

		Drawing About, Other; // the open one and the other, which change places
		bool bWiring = false;
		View Eye;
		Measuring Ruler;
		Sheet Open = Sheet::Plan;
		std::string Chosen;
		std::map<std::string, double> Sizes;
		std::vector<Room> Busy;
		Room Window;
		Letters Width;
		Look Now;
		Notes Labels;
		Marks Pointer;
		bool bFresh = false, bMarked = false; // Now and Labels, and Pointer, are as they should be
		bool bDown = false, bMain = true;
		Spot Last;
		double Moved = 0, Wide = 1, High = 1;
		int Changes = 1, Kept = 0;
	};
}
