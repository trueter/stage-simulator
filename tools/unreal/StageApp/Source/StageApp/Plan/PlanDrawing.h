// The measured drawing of plan mode: what there is to draw, and from where it is seen. It is the Plan tab of the stage page, and plan.ts takes the numbers from the same source.
// Metres with y up, as there. Only SPlanPage and SPlanPicture know Unreal, so Tests/plan.cpp can check everything else without.
#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace Stage::Plan
{
	struct Vec
	{
		double X = 0, Y = 0, Z = 0;
	};
	inline Vec operator+(const Vec& A, const Vec& B) { return {A.X + B.X, A.Y + B.Y, A.Z + B.Z}; }
	inline Vec operator-(const Vec& A, const Vec& B) { return {A.X - B.X, A.Y - B.Y, A.Z - B.Z}; }
	inline Vec operator*(const Vec& A, double K) { return {A.X * K, A.Y * K, A.Z * K}; }
	inline double Dot(const Vec& A, const Vec& B) { return A.X * B.X + A.Y * B.Y + A.Z * B.Z; }
	inline Vec Cross(const Vec& A, const Vec& B) { return {A.Y * B.Z - A.Z * B.Y, A.Z * B.X - A.X * B.Z, A.X * B.Y - A.Y * B.X}; }
	double Distance(const Vec& A, const Vec& B);

	/** A place on the screen, from the top left. */
	struct Spot
	{
		double X = 0, Y = 0;
	};

	enum class Sheet { Plan, Front, Side, Solid };
	inline constexpr int Sheets = 4;

	/** Given: written on the plan. Clash: two sources differ. Own: measured by hand in this drawing. */
	enum class Kind { Given, Estimate, Clash, Own };

	/** From where to where on one sheet, and how far aside the line is drawn. */
	struct Span
	{
		bool bThere = false;
		Vec A, B, Aside;
	};

	struct Reading
	{
		std::string Code, Name, Part, Text, Why;
		Kind What = Kind::Given;
		std::array<Span, Sheets> At;
	};

	struct Body
	{
		uint32_t Color = 0;
		int Side = 0;               // -1 left, 1 right, 0 both
		double Width = 1;           // of its edges
		std::vector<Vec> Faces;     // three for each triangle
		std::vector<Vec> Edges;     // two for each
	};

	struct Lines
	{
		uint32_t Color = 0;
		double Width = 1, Dash = 0; // the dash in metres
		bool bSnaps = false;        // measuring by hand can catch the ends
		std::array<bool, Sheets> On = {};
		std::vector<Vec> Points;    // two for each
	};

	struct Word
	{
		Sheet On = Sheet::Plan;
		Vec At;
		std::string Text;
	};

	struct Drawing
	{
		struct Page
		{
			std::string Name, Hint;
			double Left = -1, Right = 1, Bottom = -1, Top = 1; // what it shows at first
		};
		std::string Title, Date;
		std::array<Page, Sheets> Pages;
		std::vector<std::string> First; // codes of the measurements to check first
		std::vector<Reading> Readings;
		std::vector<Body> Bodies;
		std::vector<Lines> Wires;
		std::vector<Word> Words;

		/** Reads what plan.ts wrote. */
		bool Load(const std::string& Text);
		const Reading* Find(const std::string& Code) const;
		/** The side view is cut down the middle. */
		static bool Shows(const Body& B, Sheet On) { return On != Sheet::Side || B.Side != -1; }
	};

	/** The name of a sheet in files, and back. */
	const char* NameOf(Sheet S);
	bool SheetOf(const std::string& Name, Sheet& Out);

	/** How the drawing is seen: the directions of the screen, the point in its middle in metres, pixels a metre, and its size. */
	struct Look
	{
		Sheet On = Sheet::Plan;
		Vec Right, Up, Ahead;
		double X = 0, Y = 0, K = 1, Wide = 1, High = 1;

		Spot ToScreen(const Vec& P) const { return {(Dot(P, Right) - X) * K + Wide / 2, High / 2 - (Dot(P, Up) - Y) * K}; }
	};

	/** Where each sheet has been moved to. */
	class View
	{
	public:
		explicit View(const Drawing& InAbout) : About(InAbout) {}

		void Resize(double InWide, double InHigh);
		Look Seen(Sheet On);
		/** Closer or further away, round a place on the screen. */
		void Zoom(Sheet On, double By, const Spot& Round);
		void Move(Sheet On, double Dx, double Dy);
		void Turn(double Dx, double Dy);
		void Fit(Sheet On);

	private:
		struct Place
		{
			bool bSet = false, bMoved = false;
			double K = 1, X = 0, Y = 0;
		};
		Place& Of(Sheet On);

		const Drawing& About;
		std::array<Place, Sheets> Places;
		double Wide = 1, High = 1, Azimuth = -.62, Height = .5;
	};

	// What lies over the drawing, in places on the screen
	struct Stroke
	{
		Spot A, B;
		uint32_t Color = 0;
		double Width = 1, Opacity = 1, Dash = 0, Gap = 0;
		bool bOver = false; // on top of the plates
	};
	/** A turned rectangle behind a label. */
	struct Plate
	{
		Spot At;
		double Angle = 0, Wide = 0, High = 0; // the angle in radians, clockwise
		uint32_t Color = 0;
		double Opacity = 1;
	};
}
