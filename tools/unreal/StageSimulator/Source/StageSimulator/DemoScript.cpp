#include "DemoScript.h"

#include <cstdlib>
#include <cstring>
#include <type_traits>

#ifdef _WIN32

#if __has_include("Windows/AllowWindowsPlatformTypes.h") // as in LightSockets.cpp
#include "Windows/AllowWindowsPlatformTypes.h"
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#if __has_include("Windows/HideWindowsPlatformTypes.h")
#include "Windows/HideWindowsPlatformTypes.h"
#endif

/** Windows' own JavaScript engine. It is looked up while the app runs, so that the app starts without it too: then it has no light demos. */
struct Stage::DemoScript::Engine
{
	using Value = void*;
	using Result = int; // 0: it worked

	explicit Engine(std::string& InProblem) : Problem(InProblem)
	{
		Library = LoadLibraryExW(L"chakra.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
		bool bAll = Library != nullptr;
		const auto Find = [&](auto& Call, const char* Name)
		{
			if (Library) Call = reinterpret_cast<std::remove_reference_t<decltype(Call)>>(reinterpret_cast<void*>(GetProcAddress(Library, Name)));
			bAll = bAll && Call;
		};
		Find(CreateRuntime, "JsCreateRuntime");
		Find(DisposeRuntime, "JsDisposeRuntime");
		Find(CreateContext, "JsCreateContext");
		Find(SetCurrentContext, "JsSetCurrentContext");
		Find(RunScript, "JsRunScript");
		Find(GetAndClearException, "JsGetAndClearException");
		Find(ConvertValueToString, "JsConvertValueToString");
		Find(StringToPointer, "JsStringToPointer");
		Find(NumberToDouble, "JsNumberToDouble");
		Find(DoubleToNumber, "JsDoubleToNumber");
		Find(CreateExternalArrayBuffer, "JsCreateExternalArrayBuffer");
		Find(CreateTypedArray, "JsCreateTypedArray");
		Find(CallFunction, "JsCallFunction");
		Find(AddRef, "JsAddRef");
		if (!bAll)
		{
			Problem = "This Windows has no JavaScript engine of its own (chakra.dll)";
			return;
		}
		Value Context = nullptr;
		if (CreateRuntime(0, nullptr, &Runtime) || CreateContext(Runtime, &Context) || SetCurrentContext(Context)) Problem = "The JavaScript engine of Windows does not start";
	}

	~Engine()
	{
		if (Runtime)
		{
			SetCurrentContext(nullptr);
			DisposeRuntime(Runtime);
		}
		if (Library) FreeLibrary(Library);
	}

	/** Runs a script and gives back its last value, or null. */
	Value Run(const std::string& Script)
	{
		std::wstring Wide(size_t(MultiByteToWideChar(CP_UTF8, 0, Script.data(), int(Script.size()), nullptr, 0)), 0);
		MultiByteToWideChar(CP_UTF8, 0, Script.data(), int(Script.size()), Wide.data(), int(Wide.size()));
		Value Out = nullptr;
		return Worked(RunScript(Wide.c_str(), ++Scripts, L"demos.js", &Out)) ? Out : nullptr;
	}

	std::string Text(Value From)
	{
		Value AsText = nullptr;
		const wchar_t* Wide = nullptr;
		size_t Size = 0;
		if (ConvertValueToString(From, &AsText) || StringToPointer(AsText, &Wide, &Size)) return "?";
		std::string Out(size_t(WideCharToMultiByte(CP_UTF8, 0, Wide, int(Size), nullptr, 0, nullptr, nullptr)), 0);
		WideCharToMultiByte(CP_UTF8, 0, Wide, int(Size), Out.data(), int(Out.size()), nullptr, nullptr);
		return Out;
	}

	bool Begin(std::vector<uint8_t>& Into)
	{
		Value Buffer = nullptr;
		Function = Run("demos.draw");
		return Function && Worked(CreateExternalArrayBuffer(Into.data(), unsigned(Into.size()), nullptr, nullptr, &Buffer)) && Worked(CreateTypedArray(Uint8, Buffer, 0, unsigned(Into.size()), &Array))
			&& Worked(AddRef(Function, nullptr)) && Worked(AddRef(Array, nullptr));
	}

	int Draw(int Choice, double Seconds)
	{
		Value With[4] = {Array, nullptr, nullptr, Array}, Out = nullptr; // the first one is what the function would know as "this"
		double Shows = -1;
		if (!Worked(DoubleToNumber(Choice, &With[1])) || !Worked(DoubleToNumber(Seconds, &With[2])) || !Worked(CallFunction(Function, With, 4, &Out)) || !Worked(NumberToDouble(Out, &Shows))) return -1;
		return int(Shows);
	}

private:
	static constexpr int Uint8 = 1; // JsArrayTypeUint8

	bool Worked(Result Code)
	{
		if (!Code) return true;
		Value Error = nullptr;
		Problem = GetAndClearException(&Error) || !Error ? "The JavaScript engine of Windows says " + std::to_string(Code) : Text(Error);
		return false;
	}

	// As in jsrt.h of the Windows SDK
	Result(__stdcall* CreateRuntime)(int Attributes, void* Service, Value* Out) = nullptr;
	Result(__stdcall* DisposeRuntime)(Value) = nullptr;
	Result(__stdcall* CreateContext)(Value Runtime, Value* Out) = nullptr;
	Result(__stdcall* SetCurrentContext)(Value) = nullptr;
	Result(__stdcall* RunScript)(const wchar_t* Script, uintptr_t Number, const wchar_t* Name, Value* Out) = nullptr;
	Result(__stdcall* GetAndClearException)(Value* Out) = nullptr;
	Result(__stdcall* ConvertValueToString)(Value, Value* Out) = nullptr;
	Result(__stdcall* StringToPointer)(Value, const wchar_t** Out, size_t* Size) = nullptr;
	Result(__stdcall* NumberToDouble)(Value, double* Out) = nullptr;
	Result(__stdcall* DoubleToNumber)(double, Value* Out) = nullptr;
	Result(__stdcall* CreateExternalArrayBuffer)(void* Data, unsigned Size, void* Finish, void* State, Value* Out) = nullptr;
	Result(__stdcall* CreateTypedArray)(int Type, Value Buffer, unsigned From, unsigned Size, Value* Out) = nullptr;
	Result(__stdcall* CallFunction)(Value Function, Value* With, unsigned short Count, Value* Out) = nullptr;
	Result(__stdcall* AddRef)(Value, unsigned* Count) = nullptr;

	std::string& Problem;
	HMODULE Library = nullptr;
	uintptr_t Scripts = 0;
	Value Runtime = nullptr, Function = nullptr, Array = nullptr;
};

#else

#ifdef __linux__
#include <dlfcn.h>

// The same engine as on a Mac: Linux has it as a part of WebKitGTK. It is looked up while the app runs, so that the app starts without it too: then it has no light demos.
// As in JavaScriptCore/JavaScript.h
using JSContextRef = const struct OpaqueJSContext*;
using JSGlobalContextRef = struct OpaqueJSContext*;
using JSStringRef = struct OpaqueJSString*;
using JSValueRef = const struct OpaqueJSValue*;
using JSObjectRef = struct OpaqueJSValue*;
static constexpr int kJSTypedArrayTypeUint8Array = 3;

#define STAGE_CALLS(X) \
	X(JSGlobalContextRef, JSGlobalContextCreate, (struct OpaqueJSClass*)) \
	X(void, JSGlobalContextRelease, (JSGlobalContextRef)) \
	X(JSValueRef, JSEvaluateScript, (JSContextRef, JSStringRef Script, JSObjectRef This, JSStringRef Address, int FirstLine, JSValueRef* Error)) \
	X(JSStringRef, JSStringCreateWithUTF8CString, (const char*)) \
	X(void, JSStringRelease, (JSStringRef)) \
	X(size_t, JSStringGetMaximumUTF8CStringSize, (JSStringRef)) \
	X(size_t, JSStringGetUTF8CString, (JSStringRef, char* Out, size_t Size)) \
	X(JSStringRef, JSValueToStringCopy, (JSContextRef, JSValueRef, JSValueRef* Error)) \
	X(JSObjectRef, JSValueToObject, (JSContextRef, JSValueRef, JSValueRef* Error)) \
	X(double, JSValueToNumber, (JSContextRef, JSValueRef, JSValueRef* Error)) \
	X(JSValueRef, JSValueMakeNumber, (JSContextRef, double)) \
	X(void, JSValueProtect, (JSContextRef, JSValueRef)) \
	X(void, JSValueUnprotect, (JSContextRef, JSValueRef)) \
	X(JSObjectRef, JSObjectMakeTypedArrayWithBytesNoCopy, (JSContextRef, int Type, void* Bytes, size_t Size, void (*Finish)(void*, void*), void* With, JSValueRef* Error)) \
	X(JSValueRef, JSObjectCallAsFunction, (JSContextRef, JSObjectRef Function, JSObjectRef This, size_t Count, const JSValueRef With[], JSValueRef* Error))
#define STAGE_CALL(Out, Name, With) static Out(*Name) With = nullptr;
STAGE_CALLS(STAGE_CALL)
#undef STAGE_CALL

/** False if this Linux does not have it. */
static bool FindJavaScript()
{
	static const bool bAll = []
	{
		void* Library = nullptr;
		for (const char* Name : {"libjavascriptcoregtk-4.1.so.0", "libjavascriptcoregtk-6.0.so.1", "libjavascriptcoregtk-4.0.so.18"}) // for GTK 3, for GTK 4, and an older one. All have the same calls
			if (!Library) Library = dlopen(Name, RTLD_NOW | RTLD_LOCAL);
		if (!Library) return false;
#define STAGE_CALL(Out, Name, With) Name = reinterpret_cast<Out(*) With>(dlsym(Library, #Name));
		STAGE_CALLS(STAGE_CALL)
#undef STAGE_CALL
#define STAGE_CALL(Out, Name, With) && Name
		return true STAGE_CALLS(STAGE_CALL);
#undef STAGE_CALL
	}();
	return bAll;
}
#undef STAGE_CALLS

#else
#define FVector AppleFVector // the name is Unreal's too
#include <JavaScriptCore/JavaScript.h>
#undef FVector

static bool FindJavaScript() { return true; } // macOS always has it
#endif

/** macOS's own JavaScript engine, which Linux can have too. */
struct Stage::DemoScript::Engine
{
	explicit Engine(std::string& InProblem) : Problem(InProblem)
	{
		if (FindJavaScript()) Context = JSGlobalContextCreate(nullptr);
		else Problem = "The light demos need the package libjavascriptcoregtk-4.1-0, which this Linux does not have";
	}

	~Engine()
	{
		if (!Context) return;
		if (Array) JSValueUnprotect(Context, Array);
		if (Function) JSValueUnprotect(Context, Function);
		JSGlobalContextRelease(Context);
	}

	/** Runs a script and gives back its last value, or null. */
	JSValueRef Run(const std::string& Script)
	{
		const JSStringRef All = JSStringCreateWithUTF8CString(Script.c_str());
		JSValueRef Error = nullptr;
		const JSValueRef Out = JSEvaluateScript(Context, All, nullptr, nullptr, 1, &Error);
		JSStringRelease(All);
		return Failed(Error) ? nullptr : Out;
	}

	std::string Text(JSValueRef From)
	{
		const JSStringRef S = JSValueToStringCopy(Context, From, nullptr);
		if (!S) return "?";
		std::string Out(JSStringGetMaximumUTF8CStringSize(S), 0);
		Out.resize(JSStringGetUTF8CString(S, Out.data(), Out.size()) - 1); // without the zero at the end
		JSStringRelease(S);
		return Out;
	}

	bool Begin(std::vector<uint8_t>& Into)
	{
		const JSValueRef Draws = Run("demos.draw");
		if (!Draws) return false;
		JSValueRef Error = nullptr;
		Function = JSValueToObject(Context, Draws, &Error);
		if (Failed(Error)) return false;
		JSValueProtect(Context, Function);
		Array = JSObjectMakeTypedArrayWithBytesNoCopy(Context, kJSTypedArrayTypeUint8Array, Into.data(), Into.size(), nullptr, nullptr, &Error);
		if (Failed(Error)) return false;
		JSValueProtect(Context, Array);
		return true;
	}

	int Draw(int Choice, double Seconds)
	{
		const JSValueRef With[] = {JSValueMakeNumber(Context, Choice), JSValueMakeNumber(Context, Seconds), Array};
		JSValueRef Error = nullptr;
		const JSValueRef Out = JSObjectCallAsFunction(Context, Function, nullptr, 3, With, &Error);
		return Failed(Error) ? -1 : int(JSValueToNumber(Context, Out, nullptr));
	}

private:
	bool Failed(JSValueRef Error)
	{
		if (Error) Problem = Text(Error);
		return Error != nullptr;
	}

	std::string& Problem;
	JSGlobalContextRef Context = nullptr;
	JSObjectRef Function = nullptr, Array = nullptr;
};

#endif

namespace Stage
{
	DemoScript::DemoScript(const std::string& Script, size_t InSize) : Frame(InSize + sizeof(Tent) + sizeof(LiveNow) + sizeof(Heard) + sizeof(Choices) + sizeof(SoundLot))
	{
		Own = std::make_unique<Engine>(Problem);
		if (!Problem.empty() || !Own->Run(Script)) return;
		const auto List = Own->Run("demos.names.join('\\n')");
		if (!List || !Own->Begin(Frame)) return;
		const std::string Lines = Own->Text(List);
		for (size_t At = 0, End = 0; End != std::string::npos; At = End + 1)
		{
			End = Lines.find('\n', At);
			Names.push_back(Lines.substr(At, End == std::string::npos ? End : End - At));
		}
	}

	DemoScript::~DemoScript() = default;

	int DemoScript::Draw(int Choice, double Seconds, const Choices& With, const SoundLot* Sound)
	{
		if (Names.empty() || !Problem.empty()) return -1;
		uint8_t* const Lot = Frame.data() + Frame.size() - sizeof(SoundLot);
		std::memcpy(Lot - sizeof(Choices), &With, sizeof(Choices));
		if (Sound) std::memcpy(Lot, Sound, offsetof(SoundLot, Samples) + size_t(Sound->Count) * sizeof(float));
		else std::memset(Lot, 0, offsetof(SoundLot, Samples));
		return Own->Draw(Choice, Seconds);
	}

	static std::string Base64(const std::string& From)
	{
		static constexpr char Letters[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
		std::string Out;
		Out.reserve(From.size() * 4 / 3 + 4);
		uint32_t Held = 0;
		int Bits = 0;
		for (const char C : From)
		{
			Held = (Held << 8 | uint8_t(C)) & 0xffff;
			for (Bits += 8; Bits >= 6;) Out += Letters[Held >> (Bits -= 6) & 63];
		}
		if (Bits > 0) Out += Letters[Held << (6 - Bits) & 63];
		return Out;
	}

	int DemoScript::Know(int Number, const std::string& Dat, const std::string& Ext)
	{
		if (Names.empty() || !Problem.empty()) return 0;
		const auto Out = Own->Run("demos.know(" + std::to_string(Number) + ",'" + Base64(Dat) + "','" + Base64(Ext) + "')");
		const int Chapters = Out ? std::atoi(Own->Text(Out).c_str()) : 0;
		Problem.clear(); // a song that cannot be read is no reason to stop the lights
		return Chapters;
	}
}
