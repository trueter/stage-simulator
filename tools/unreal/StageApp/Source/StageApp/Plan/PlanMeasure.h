// Measuring by hand in plan mode, as on the stage page (packages/viewer/src/measure.ts and snap.ts): click two points.
// Points snap to the stage's corners, the middles of its edges, and a grid. Alt takes any point. Shift keeps the line straight, and in the 3D drawing goes straight up from a spot.
#pragma once

#include <optional>

#include "PlanNotes.h"

namespace Stage::Plan
{
	/** Distance between grid points, in metres, at K pixels a metre: as fine as still can be hit. */
	double GridStep(double K);
	/** The two directions of the grid on a face with this normal. On the ground they are x and z, on a wall sideways and up. */
	std::array<Vec, 2> FaceAxes(const Vec& Normal);
	/** The nearest grid point. What lies across the two directions, such as the height of the ground, stays. */
	Vec OnGrid(const Vec& P, const std::array<Vec, 2>& Axes, double Step);
	/** Keeps a line along one of two directions: the one it already follows more. */
	Vec Straight(const Vec& From, const Vec& To, const std::array<Vec, 2>& Axes);
	/** How high the pointer is on the upright line through Foot. Nothing when looking almost straight down. */
	std::optional<double> HeightAt(const Vec& Foot, const Spot& At, const Look& L);

	enum class Snap { Corner, Middle, Mark, Grid, Free, Height };
	enum class Hold { Free, Line };
	/** The sign that shows what the pointer has caught. */
	std::vector<Stroke> SignOf(Snap Is, const Spot& At);

	/** What shows at the pointer. */
	struct Marks
	{
		struct Dot
		{
			Spot At;
			double Radius = 1, Opacity = 1;
			uint32_t Color = 0;
		};
		std::vector<Dot> Dots;       // below the strokes
		std::vector<Stroke> Strokes; // without dashes: they come as pieces
		bool bTip = false;
		Spot At;
		std::string Large;           // the length, if there is one
		std::vector<std::string> Small;
	};

	class Measuring
	{
	public:
		explicit Measuring(const Drawing& InAbout) : About(InAbout) {}

		const std::vector<Measured>& Made() const { return List; }
		void Add(Sheet On, const Vec& A, const Vec& B) { List.push_back({Next++, On, A, B}); }
		void Remove(int Id);
		void RemoveLast();
		void Clear() { List.clear(); }

		bool IsOn() const { return bOn; }
		void TurnOn(bool bIt);
		bool Is(Hold K) const { return Held[size_t(K)] || Stuck[size_t(K)]; }
		/** A key goes down or up. */
		void Press(Hold K, bool bDown);
		/** A button on the screen that stays until it is pressed again. */
		void Stick(Hold K);
		bool HasBegun() const { return Start.has_value(); }
		/** False if there was nothing to drop. */
		bool Restart();

		/** The drawing is seen from another side, or moved. */
		void Seen(const Look& L);
		void Point(const Spot& At, bool bAlt, bool bShift);
		void Leave() { Pointer.reset(); }
		/** A click. False: nothing can be measured there. Changed: there is a new measurement. */
		bool Click(const Spot& At, bool bAlt, bool bShift, bool& bChanged);

		Marks Show();
		/** What to do next, in words. */
		std::string Say() const;

	private:
		struct SnapPoint
		{
			Vec P;
			Snap Is;
			double X, Y, Depth;
			int Shown; // -1: not known yet
		};
		struct Aim
		{
			Vec P;
			Snap Is = Snap::Free;
			std::optional<std::array<Vec, 2>> Grid;
			std::optional<Vec> Foot;
		};
		struct Touch
		{
			double Far; // from the beginning of the look, along the way ahead
			Vec Normal;
		};
		std::optional<Touch> Cast(const Ray& Along) const;
		void LayOut();
		bool InSight(SnapPoint& S) const;
		Vec Flat(const Vec& P) const;
		std::optional<Aim> Closest(const Spot& At);
		std::optional<Aim> Find(const Spot& At);
		std::string Split(const Vec& A, const Vec& B) const;

		const Drawing& About;
		std::optional<Look> Now;
		std::vector<SnapPoint> Points;
		bool bLaid = false, bOn = true;
		std::array<bool, 2> Held = {}, Stuck = {};
		std::optional<Vec> Start, Foot;
		std::optional<Aim> Aimed;
		std::optional<Spot> Pointer;
		std::vector<Measured> List;
		int Next = 1;
	};
}
