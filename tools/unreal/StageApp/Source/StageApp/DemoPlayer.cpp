#include "DemoPlayer.h"

#include <chrono>
#define FVector AppleFVector // the name is Unreal's too
#include <JavaScriptCore/JavaScript.h>
#undef FVector

namespace Stage
{
	/** A name or a text for the engine, which wants to have it back afterwards. */
	struct Text
	{
		explicit Text(const char* Words) : S(JSStringCreateWithUTF8CString(Words)) {}
		~Text() { JSStringRelease(S); }
		JSStringRef S;
	};

	static std::string Words(JSContextRef C, JSValueRef Value)
	{
		const JSStringRef S = JSValueToStringCopy(C, Value, nullptr);
		if (!S) return "?";
		std::string Out(JSStringGetMaximumUTF8CStringSize(S), 0);
		Out.resize(JSStringGetUTF8CString(S, Out.data(), Out.size()) - 1); // without the zero at the end
		JSStringRelease(S);
		return Out;
	}

	bool DemoScript::Failed(JSValueRef Error)
	{
		if (Error) Problem = Words(Context, Error);
		return Error != nullptr;
	}

	/** Something that the script has left behind in "demos". */
	JSValueRef DemoScript::Get(const char* Name)
	{
		const Text Line((std::string("demos.") + Name).c_str());
		JSValueRef Error = nullptr;
		const JSValueRef Out = JSEvaluateScript(Context, Line.S, nullptr, nullptr, 1, &Error);
		return Failed(Error) ? nullptr : Out;
	}

	DemoScript::DemoScript(const std::string& Script, size_t InSize) : Frame(InSize)
	{
		Context = JSGlobalContextCreate(nullptr);
		JSValueRef Error = nullptr;
		{
			const Text All(Script.c_str());
			JSEvaluateScript(Context, All.S, nullptr, nullptr, 1, &Error);
		}
		if (Failed(Error)) return;

		const JSValueRef List = Get("names"), Function = Get("draw");
		if (!List || !Function || !JSValueIsObject(Context, List) || !JSValueIsObject(Context, Function))
		{
			if (Problem.empty()) Problem = "The light programs are not as expected";
			return;
		}
		const Text Length("length");
		const JSObjectRef Names_ = JSValueToObject(Context, List, nullptr);
		const int Count = int(JSValueToNumber(Context, JSObjectGetProperty(Context, Names_, Length.S, nullptr), nullptr));
		for (int I = 0; I < Count; I++) Names.push_back(Words(Context, JSObjectGetPropertyAtIndex(Context, Names_, unsigned(I), nullptr)));

		// The script writes straight into Frame, which never changes its size
		Array = JSObjectMakeTypedArrayWithBytesNoCopy(Context, kJSTypedArrayTypeUint8Array, Frame.data(), Frame.size(), nullptr, nullptr, &Error);
		if (Failed(Error)) return;
		JSValueProtect(Context, Array);
		DrawIt = JSValueToObject(Context, Function, nullptr);
		JSValueProtect(Context, DrawIt);
	}

	DemoScript::~DemoScript()
	{
		if (Array) JSValueUnprotect(Context, Array);
		if (DrawIt) JSValueUnprotect(Context, DrawIt);
		JSGlobalContextRelease(Context);
	}

	int DemoScript::Draw(int Choice, double Seconds)
	{
		if (!DrawIt || !Problem.empty()) return -1;
		const JSValueRef With[] = {JSValueMakeNumber(Context, Choice), JSValueMakeNumber(Context, Seconds), Array};
		JSValueRef Error = nullptr;
		const JSValueRef Out = JSObjectCallAsFunction(Context, DrawIt, nullptr, 3, With, &Error);
		return Failed(Error) ? -1 : int(JSValueToNumber(Context, Out, nullptr));
	}

	DemoPlayer::DemoPlayer(std::string InScript, size_t InSize)
	{
		Thread = std::thread([this, Script = std::move(InScript), InSize] { Run(Script, InSize); });
	}

	DemoPlayer::~DemoPlayer()
	{
		Stop = true;
		Thread.join();
	}

	void DemoPlayer::Run(const std::string& Script, size_t Size)
	{
		using Clock = std::chrono::steady_clock;
		static constexpr std::chrono::milliseconds Step(25);
		DemoScript Demo(Script, Size);
		{
			std::lock_guard<std::mutex> Hold(Lock);
			Known = Demo.Names;
			Wrong = Demo.Problem;
		}
		double Seconds = 0; // stands still during a rest
		Clock::time_point Next = Clock::now(), Last = Next;
		while (!Stop && Demo.Problem.empty())
		{
			std::this_thread::sleep_until(Next);
			const Clock::time_point T = Clock::now();
			const double Passed = std::chrono::duration<double>(T - Last).count();
			Last = T;
			Next = std::max(Next + Step, T); // after a hiccup it goes on from here, and does not catch up
			const int Wanted = Choice;
			if (Wanted < 0)
			{
				Now = -1;
				continue;
			}
			Seconds += std::min(Passed, .25);
			const int Shows = Demo.Draw(Wanted, Seconds);
			std::lock_guard<std::mutex> Hold(Lock);
			Wrong = Demo.Problem;
			if (Shows < 0) break;
			Frame = Demo.Frame;
			News = true;
			Now = Shows;
		}
		Now = -1;
	}

	bool DemoPlayer::Newest(std::vector<uint8_t>& Out)
	{
		std::lock_guard<std::mutex> Hold(Lock);
		if (!News) return false;
		News = false;
		Out = Frame;
		return true;
	}

	std::vector<std::string> DemoPlayer::Names()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return Known;
	}

	std::string DemoPlayer::Problem()
	{
		std::lock_guard<std::mutex> Hold(Lock);
		return Wrong;
	}
}
