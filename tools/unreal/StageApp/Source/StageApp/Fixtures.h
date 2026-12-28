// The lights of the stage as somebody sees them who patches them: finds them by name, universe and channel, shows some alone and runs a pixel along them.
// Does the same as packages/core/src/find.ts and packages/lights/src/check.ts. Knows nothing about Unreal, so Tests/fixtures.cpp can compare it with them.
#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace Stage
{
	/** The channels a light takes in one universe, from and to included. */
	struct ChannelsOf
	{
		int Universe, From, To;
	};

	struct Fixture
	{
		std::string Id, Name, Group, Strip, About, Channels, Address, Uses; // Strip: the long one it is a part of, or empty. The others are for people. Channels: short, Address: as a sentence says it, Uses: which channel does what, or empty
		bool bLaser = false;
		int Out = 0;    // its first channel in a frame
		int Pixels = 1; // 0 for a machine that gives no light
		std::vector<ChannelsOf> At; // a strip that runs on into the next universe has one entry for each

		/** Whether a pixel can run along it. */
		bool CanChase() const { return !bLaser && Pixels > 0; }
	};

	/** Turns what somebody types into words that each say one thing: "u12", "c100", "12.100", a number, or a part of a name. */
	class SearchWords
	{
	public:
		explicit SearchWords(const std::string& Typed)
		{
			std::string Text = Lower(Typed);
			Text = Replace(Text, true, true);
			Text = Replace(Text, true, false);
			Text = Replace(Text, false, true);
			std::string Out; // "12 / 100" is "12.100"
			for (size_t I = 0; I < Text.size();)
			{
				size_t To = I + 1;
				if (IsDigit(Text, I))
				{
					To = Skip(Text, To);
					if (To < Text.size() && (Text[To] == '.' || Text[To] == '/' || Text[To] == ':') && IsDigit(Text, Skip(Text, To + 1)))
					{
						To = Skip(Text, To + 1);
						Out += Text[I];
						Out += '.';
						Out += Text[To];
						I = To + 1;
						continue;
					}
				}
				Out += Text[I++];
			}
			std::string Word;
			for (const char C : Out + " ")
			{
				if (!IsSpace(C) && C != ',')
				{
					Word += C;
					continue;
				}
				if (!Word.empty()) Words.push_back(Word);
				Word.clear();
			}
		}

		bool Fit(const Fixture& F) const
		{
			const std::string Name = Lower(F.Name + " " + F.Group + " " + F.Id);
			return std::all_of(Words.begin(), Words.end(), [&](const std::string& Word) { return Fits(F, Name, Word); });
		}

	private:
		static bool IsSpace(char C) { return C == ' ' || (C >= '\t' && C <= '\r'); }
		static bool IsDigit(const std::string& Text, size_t I) { return I < Text.size() && Text[I] >= '0' && Text[I] <= '9'; }
		static bool IsLetter(const std::string& Text, size_t I) { return I < Text.size() && (IsDigit(Text, I) || Text[I] == '_' || (Text[I] >= 'a' && Text[I] <= 'z')); }
		static size_t Skip(const std::string& Text, size_t I)
		{
			while (I < Text.size() && IsSpace(Text[I])) I++;
			return I;
		}
		static size_t Digits(const std::string& Text, size_t I)
		{
			while (IsDigit(Text, I)) I++;
			return I;
		}
		static double Value(const std::string& Written) // not stod, which ends the app if somebody types 400 digits
		{
			double Out = 0;
			for (const char C : Written) Out = Out * 10 + (C - '0');
			return Out;
		}
		static std::string Lower(std::string Text)
		{
			for (char& C : Text)
				if (C >= 'A' && C <= 'Z') C = char(C - 'A' + 'a');
			return Text;
		}

		/** Reads one of the words and the number after it, and moves on behind them. */
		static bool Read(const std::string& Text, size_t& I, bool bUniverse, std::string& Number)
		{
			static const char* const Known[2][4] = {{"channel", "chan", "ch", "c"}, {"universe", "uni", "u", nullptr}};
			for (const char* Word : Known[bUniverse])
			{
				if (!Word || Text.compare(I, std::string(Word).size(), Word) != 0) continue;
				const size_t From = Skip(Text, I + std::string(Word).size()), To = Digits(Text, From);
				if (To == From) continue;
				Number = Text.substr(From, To - From);
				I = To;
				return true;
			}
			return false;
		}

		/** "universe 12, channel 100" is "12.100", "universe 12" is "u12" and "channel 100" is "c100". */
		static std::string Replace(const std::string& Text, bool bUniverse, bool bChannel)
		{
			std::string Out;
			for (size_t I = 0; I < Text.size();)
			{
				const bool bBegins = IsLetter(Text, I) && (I == 0 || !IsLetter(Text, I - 1));
				size_t To = I;
				std::string First, Second;
				bool bFound = bBegins && Read(Text, To, bUniverse, First);
				if (bFound && bUniverse && bChannel)
				{
					To = Skip(Text, To);
					if (To < Text.size() && std::string(",./:").find(Text[To]) != std::string::npos) To = Skip(Text, To + 1);
					bFound = Read(Text, To, false, Second);
				}
				if (!bFound)
				{
					Out += Text[I++];
					continue;
				}
				Out += bUniverse && bChannel ? " " + First + "." + Second + " " : (bUniverse ? " u" : " c") + First + " ";
				I = To;
			}
			return Out;
		}

		static bool In(const Fixture& F, const std::string& Universe, const std::string& Channel)
		{
			const double U = Value(Universe), C = Value(Channel);
			return std::any_of(F.At.begin(), F.At.end(), [&](const ChannelsOf& A) { return (Universe.empty() || A.Universe == U) && (Channel.empty() || (C >= A.From && C <= A.To)); });
		}

		static bool Fits(const Fixture& F, const std::string& Name, const std::string& Word)
		{
			const size_t Dot = Digits(Word, 0);
			if (Dot && Dot + 1 < Word.size() && Word[Dot] == '.' && Digits(Word, Dot + 1) == Word.size()) return In(F, Word.substr(0, Dot), Word.substr(Dot + 1));
			if (Word.size() > 1 && (Word[0] == 'u' || Word[0] == 'c') && Digits(Word, 1) == Word.size()) return Word[0] == 'u' ? In(F, Word.substr(1), "") : In(F, "", Word.substr(1));
			if (Dot != Word.size()) return Name.find(Word) != std::string::npos;
			if (In(F, Word, "")) return true;
			for (size_t I = 0; I < Name.size(); I++) // the same number in the name, such as the 8 of "Cloud 08"
			{
				const size_t To = Digits(Name, I);
				if (To == I) continue;
				if (Value(Name.substr(I, To - I)) == Value(Word)) return true;
				I = To;
			}
			return false;
		}

		std::vector<std::string> Words;
	};

	/** What somebody checks on top of the light that arrives or plays. It changes only the picture. */
	class LightCheck
	{
	public:
		enum class Alone { Nothing, Light, Group };
		static constexpr double Slowest = 1, Fastest = 60;
		static constexpr uint8_t Rest = 12; // how bright the other pixels of a chased light are

		/** Has to live as long as this. */
		void Begin(const std::vector<Fixture>& Its) { All = &Its; }

		/** Chooses a light by its number, or none with -1. */
		void Choose(int Number)
		{
			if (!All || Number >= int(All->size())) Number = -1;
			if (Number == Chosen) return;
			Chosen = Number;
			Step = 0;
			if (Chosen < 0) End();
			Changes++;
		}
		/** The number of the light that is chosen, or -1. */
		int Light() const { return Chosen; }
		const Fixture* Its() const { return Chosen < 0 ? nullptr : &(*All)[size_t(Chosen)]; }

		/** All other lights go dark. Nothing: they come back. */
		void ShowAlone(Alone What)
		{
			Only = Chosen < 0 ? Alone::Nothing : What;
			Step = 0;
			Changes++;
		}
		Alone ShownAlone() const { return Only; }

		void Chase(bool bOn)
		{
			bChases = bOn && Its() && Its()->CanChase();
			Step = 0;
			Changes++;
		}
		bool IsChasing() const { return bChases; }

		/** Pixels a second. */
		void SetPace(double Value) { Speed = std::clamp(Value, Slowest, Fastest); }
		double Pace() const { return Speed; }

		/** Lets the light be as it is for as long as nobody checks lights, and keeps what was chosen for afterwards. */
		void Pause(bool bIt)
		{
			if (bIt == bPaused) return;
			bPaused = bIt;
			Changes++;
		}

		/** Shows everything as it is again, and keeps the light chosen. */
		void End()
		{
			Only = Alone::Nothing;
			bChases = false;
			Changes++;
		}

		/** Whether it changes the light. */
		bool IsOn() const { return HasCheck() && !bPaused; }
		/** The same, also while it is paused. */
		bool HasCheck() const { return Chosen >= 0 && (Only != Alone::Nothing || bChases); }
		/** Whether the laser is one of the lights that have to be dark. */
		bool HidesLaser() const
		{
			if (!HidesTent()) return false;
			for (size_t I = 0; I < All->size(); I++)
				if ((*All)[I].bLaser && Has(int(I))) return false;
			return true;
		}
		/** The picture on the tent goes too. */
		bool HidesTent() const { return IsOn() && Only != Alone::Nothing; }

		/** Moves the pixel on. Returns whether the picture has to be made again. */
		bool Tick(double Seconds)
		{
			if (bChases && !bPaused)
			{
				const double Before = std::floor(Step);
				Step += Seconds * Speed;
				if (std::floor(Step) != Before) Changes++;
			}
			const bool bNew = Changes != Seen;
			Seen = Changes;
			return bNew;
		}

		/** Changes a frame, which has the channels of all lights in the order of the list. */
		void Apply(std::vector<uint8_t>& Frame) const
		{
			if (!IsOn()) return;
			const Place Head = Now();
			for (size_t I = 0; I < All->size(); I++)
			{
				const Fixture& F = (*All)[I];
				const bool bMine = Has(int(I)), bRuns = bChases && bMine;
				if (F.bLaser || (!bRuns && (bMine || Only == Alone::Nothing))) continue;
				for (int P = 0; P < F.Pixels; P++)
					for (int C = 0; C < 3; C++) Frame[size_t(F.Out + P * 3 + C)] = !bRuns ? 0 : int(I) == Head.Light && P == Head.Pixel ? 255 : Rest;
			}
		}

		/** Where the pixel is that runs. */
		struct Place
		{
			int Light = -1, Pixel = 0, Universe = 0, Channel = 0; // Pixel from 0, Channel its first one, from 1
		};
		Place Now() const
		{
			Place Out;
			if (!bChases) return Out;
			long long Way = 0;
			for (size_t I = 0; I < All->size(); I++)
				if (Runs(int(I))) Way += (*All)[I].Pixels;
			if (!Way) return Out;
			long long Left = (long long)(std::floor(Step)) % Way;
			for (size_t I = 0; I < All->size(); I++)
			{
				if (!Runs(int(I))) continue;
				if (Left >= (*All)[I].Pixels)
				{
					Left -= (*All)[I].Pixels;
					continue;
				}
				Out.Light = int(I);
				Out.Pixel = int(Left);
				for (const ChannelsOf& A : (*All)[I].At)
				{
					const int Here = (A.To - A.From + 1) / 3;
					Out.Universe = A.Universe;
					Out.Channel = A.From + int(Left) * 3;
					if (Left < Here) break;
					Left -= Here;
				}
				break;
			}
			return Out;
		}

	private:
		/** Whether a light is the chosen one, or in the group that shows. */
		bool Has(int Number) const { return Number == Chosen || (Only == Alone::Group && (*All)[size_t(Number)].Group == (*All)[size_t(Chosen)].Group); }
		bool Runs(int Number) const { return Has(Number) && (*All)[size_t(Number)].CanChase(); }

		const std::vector<Fixture>* All = nullptr;
		int Chosen = -1;
		Alone Only = Alone::Nothing;
		bool bChases = false, bPaused = false;
		double Step = 0, Speed = 8;
		unsigned Changes = 0, Seen = 0;
	};
}
