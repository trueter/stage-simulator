// The measured drawing of plan mode: what there is to draw, and from where it is seen. It is the Plan tab of the stage page, and plan.ts takes the numbers from the same source.
// Metres with y up, as there. Only SPlanPage and SPlanPicture know Unreal, so Tests/plan.cpp can check everything else without.
#pragma once

#include <algorithm>
#include <array>
#include <cstdint>
#include <optional>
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

	/** Something that nobody knows yet. */
	struct Question
	{
		std::string Code, Ask, Assumed, How;
	};

	/** What a colour of the lines means. */
	struct Legend
	{
		uint32_t Color = 0;
		bool bDashes = false;
		std::string Name;
	};

	struct Drawing
	{
		struct Page
		{
			std::string Name, Hint;
			double Left = -1, Right = 1, Bottom = -1, Top = 1; // what it shows at first
		};
		std::string Title, Date, Called; // Called: what it is, such as "stage drawing"
		std::string Task;                // the questions as a text to send
		std::array<Page, Sheets> Pages;
		std::vector<std::string> First; // codes of the measurements to check first
		std::vector<Reading> Readings;
		std::vector<Body> Bodies;
		std::vector<Lines> Wires;
		std::vector<Word> Words;
		std::vector<Question> Questions;
		std::vector<Legend> Legends;

		/** Reads what plan.ts wrote. */
		bool Load(const std::string& Text);
		const Reading* Find(const std::string& Code) const;
		/** The side view is cut down the middle. */
		static bool Shows(const Body& B, Sheet On) { return On != Sheet::Side || B.Side != -1; }
	};

	/** The name of a sheet in files, and back. */
	const char* NameOf(Sheet S);
	bool SheetOf(const std::string& Name, Sheet& Out);

	/** What lies under a place on the screen: everything at From + Way * depth. */
	struct Ray
	{
		Vec From, Way;
	};

	/** How the drawing is seen. As builders draw, a metre is as long everywhere. In perspective it is seen from a place on the stage, as through the camera there. */
	struct Look
	{
		static constexpr double Closest = .1; // in perspective nothing nearer than this shows

		Sheet On = Sheet::Plan;
		bool bPerspective = false;
		Vec Right, Up, Ahead;
		Vec Eye;     // zero without perspective
		Spot Middle; // where the eye is on the screen, or the point zero
		double K = 1; // pixels a metre, in perspective one metre in front of the eye
		double Wide = 1, High = 1;

		/** Metres in front of the eye. */
		double Depth(const Vec& P) const { return Dot(P - Eye, Ahead); }
		bool Shows(const Vec& P) const { return !bPerspective || Depth(P) >= Closest; }
		/** Pixels a metre at this place. */
		double Fine(const Vec& P) const { return bPerspective ? K / std::max(Depth(P), Closest) : K; }
		/** In perspective only for what it shows. */
		Spot ToScreen(const Vec& P) const
		{
			const double Its = Fine(P);
			return {Middle.X + Dot(P - Eye, Right) * Its, Middle.Y - Dot(P - Eye, Up) * Its};
		}
		Ray Through(const Spot& At) const;
		/** Leaves the part of a line that it shows. False if that is nothing. */
		bool Cut(Vec& A, Vec& B) const;
		/** The same with a triangle. Gives back how many corners are left: 0, 3 or 4. */
		int Cut(const Vec* Three, std::array<Vec, 4>& Out) const;
	};

	/** A place on the stage and where the camera there looks. */
	struct Stand
	{
		Vec At, Target;
		double Fov = 50; // from the top to the bottom of the window, in degrees
		bool bHigh = false; // far above the whole city, where the camera has limits of its own
		Vec Home; // the camera stays near this place: the stage, or the burning heart
	};

	/** Parts of the screen. */
	struct Room
	{
		double Left = 0, Top = 0, Right = 0, Bottom = 0;
	};

	/** Where each sheet has been moved to. */
	class View
	{
	public:
		explicit View(const Drawing& InAbout) : About(InAbout) {}

		/** Window: the whole window of the app, seen from the drawing. The camera of the stage has all of it. */
		void Resize(double InWide, double InHigh, const Room& InWindow);
		Look Seen(Sheet On);
		/** Closer or further away, round a place on the screen. */
		void Zoom(Sheet On, double By, const Spot& Round);
		void Move(Sheet On, double Dx, double Dy);
		void Turn(double Dx, double Dy);
		/** All of it. The 3D drawing leaves the camera's place then. */
		void Fit(Sheet On);

		/** Shows the 3D drawing as the camera of the stage sees the stage, every point at the same place in the window. */
		void GoTo(const Stand& Place);
		/** Where that is by now, if the 3D drawing is seen like that. */
		std::optional<Stand> Standing() const;
		/** Whether a hand has moved it away from there since. */
		bool HasGone() const { return Stage && Stage->bGone; }

	private:
		/** As the stage's camera: a point to turn round, and how far away from it. */
		struct Camera
		{
			Vec Target, Home;
			double Azimuth = 0, Height = 0, Distance = 1, Fov = 50;
			bool bHigh = false, bGone = false;
			void Hold(); // above the ground and near the stage
		};
		struct Place
		{
			bool bSet = false, bMoved = false;
			double K = 1, X = 0, Y = 0;
		};
		Place& Of(Sheet On);

		const Drawing& About;
		std::array<Place, Sheets> Places;
		std::optional<Camera> Stage;
		Room Window;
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
