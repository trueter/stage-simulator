#include "StageControl.h"

#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformMisc.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "ImageCore.h"
#include "ImageUtils.h"
#include "Misc/Base64.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "StageCamera.h"
#include "StageData.h"
#include "StageOverlay.h"
#include "StageShow.h"
#include "UnrealClient.h"
#include "WindowSight.h"

static constexpr double Settle = 1.5, LongestSettle = 20, GiveUp = 10; // seconds: bounced light and smoothing need some frames after a change
static constexpr int32 WidestPicture = 1600, PictureQuality = 85;

/** Where tools/mcp/app.ts looks for control.json. */
static FString ControlFolder()
{
#if PLATFORM_MAC
	return FString(FPlatformProcess::UserHomeDir()) / TEXT("Library/Application Support/Why Not Stage");
#else
	return FPlatformMisc::GetEnvironmentVariable(TEXT("LOCALAPPDATA")) / TEXT("Why Not Stage");
#endif
}

/** Centimetres with z up to metres with y up, as everywhere in the repo. */
static TArray<TSharedPtr<FJsonValue>> Metres(const FVector& P)
{
	TArray<TSharedPtr<FJsonValue>> Out;
	for (const double V : {P.X, P.Z, P.Y}) Out.Add(MakeShared<FJsonValueNumber>(FMath::RoundToDouble(V) / 100));
	return Out;
}

static bool ReadPlace(const FJsonObject& Ask, const TCHAR* Name, FVector& Out)
{
	const TArray<TSharedPtr<FJsonValue>>* P = nullptr;
	double X = 0, Y = 0, Z = 0;
	if (!Ask.TryGetArrayField(Name, P) || P->Num() != 3 || !(*P)[0]->TryGetNumber(X) || !(*P)[1]->TryGetNumber(Y) || !(*P)[2]->TryGetNumber(Z)) return false;
	Out = FVector(X, Z, Y) * 100;
	return !Out.ContainsNaN();
}

FStageControl::FStageControl(const FStageData& InData, AStageCamera* InCamera, AStageShow* InShow, const TSharedRef<SStageOverlay>& InOverlay)
	: Data(InData), Camera(InCamera), Show(InShow), Overlay(InOverlay)
{
	On(TEXT("status"), [this](const FJsonObject&, FJsonObject& Out) { return Status(Out); });
	On(TEXT("camera"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		FStageView View;
		FString Wrong;
		if (!ViewOf(Ask, View, Wrong)) return Wrong.IsEmpty() ? FString(TEXT("Name a view, or a place to stand and one to look at")) : Wrong;
		bool bAtOnce = false;
		Ask.TryGetBoolField(TEXT("atOnce"), bAtOnce);
		Overlay->LookFrom(View, bAtOnce);
		return FString();
	});
	On(TEXT("demo"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		FString Wanted;
		if (!Ask.TryGetStringField(TEXT("name"), Wanted) || !Show.IsValid()) return FString(TEXT("Name a light demo"));
		if (Show->IsDataArriving()) return FString(TEXT("Light data is arriving and would take over at once. Stop it first"));
		if (Wanted.Equals(TEXT("off"), ESearchCase::IgnoreCase))
		{
			Overlay->PlayDemo(-1);
			return FString();
		}
		const int32 Found = Show->Demos().IndexOfByPredicate([&Wanted](const FText& Name) { return Name.ToString().Equals(Wanted, ESearchCase::IgnoreCase); });
		if (Found == INDEX_NONE) return FString::Printf(TEXT("There is no light demo \"%s\". The status lists them"), *Wanted);
		Overlay->PlayDemo(Found);
		return FString();
	});
	On(TEXT("colours"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		const TArray<TSharedPtr<FJsonValue>>* Runs = nullptr;
		int32 Size = 0;
		bool bKeep = true;
		if (!Show.IsValid() || !Ask.TryGetArrayField(TEXT("runs"), Runs) || !Ask.TryGetNumberField(TEXT("size"), Size)) return FString(TEXT("The colours are missing"));
		if (Size != Data.Size) return FString::Printf(TEXT("The app has %d light channels and the light list %d, so one of them is older. Build the app again"), Data.Size, Size);
		if (Show->IsDataArriving()) return FString(TEXT("Light data is arriving and would take over at once. Stop it first"));
		Ask.TryGetBoolField(TEXT("keep"), bKeep);
		std::vector<uint8_t> Frame = bKeep ? Show->Shown() : std::vector<uint8_t>();
		Frame.resize(size_t(Size), 0);
		for (const TSharedPtr<FJsonValue>& One : *Runs) // [first channel, how many pixels, red, green, blue]
		{
			const TArray<TSharedPtr<FJsonValue>>* R = nullptr;
			double V[5] = {};
			bool bGood = One->TryGetArray(R) && R->Num() == 5;
			for (int32 I = 0; bGood && I < 5; I++) bGood = (*R)[I]->TryGetNumber(V[I]) && V[I] >= 0 && V[I] <= (I < 2 ? Size : 255);
			if (!bGood || V[0] + V[1] * 3 > Size) return FString(TEXT("A colour is outside the lights of this stage"));
			for (int32 I = 0; I < int32(V[1]); I++)
				for (int32 C = 0; C < 3; C++) Frame[size_t(V[0]) + I * 3 + C] = uint8_t(V[2 + C]);
		}
		Overlay->GoOn();
		Show->Paint(Frame);
		return FString();
	});
	On(TEXT("pause"), [this](const FJsonObject& Ask, FJsonObject&)
	{
		bool bPause = true;
		if (!Ask.TryGetBoolField(TEXT("on"), bPause)) return FString(TEXT("Say whether to pause or to go on"));
		if (bPause != Overlay->IsPaused()) Overlay->TogglePause();
		return FString();
	});
	On(TEXT("log"), [this](const FJsonObject& Ask, FJsonObject& Out)
	{
		bool bLog = true;
		if (!Ask.TryGetBoolField(TEXT("on"), bLog)) return FString(TEXT("Say whether to start or to end the log"));
		if (bLog != Overlay->DropLogNow().IsOn()) Overlay->ToggleLog();
		Out.SetStringField(TEXT("file"), Overlay->DropLogNow().File());
		Out.SetNumberField(TEXT("slowFrames"), Overlay->DropLogNow().Drops());
		return FString();
	});
	On(TEXT("setting"), [](const FJsonObject& Ask, FJsonObject& Out)
	{
		FString Name, Value;
		Ask.TryGetStringField(TEXT("name"), Name);
		IConsoleVariable* Setting = IConsoleManager::Get().FindConsoleVariable(*Name);
		if (!Setting) return FString::Printf(TEXT("This engine has no setting \"%s\""), *Name);
		Out.SetStringField(TEXT("before"), Setting->GetString());
		if (Ask.TryGetStringField(TEXT("value"), Value)) Setting->Set(*Value, ECVF_SetByCode);
		Out.SetStringField(TEXT("value"), Setting->GetString()); // the engine can refuse one
		return FString();
	});

	Overlay->OnControl = [this] { Toggle(); };
	if (FParse::Param(FCommandLine::Get(), TEXT("StageControl"))) Toggle();
}

FStageControl::~FStageControl()
{
	UGameViewportClient::OnScreenshotCaptured().Remove(Capturing);
	Overlay->OnControl = nullptr;
	Overlay->ControlSays = FText();
}

void FStageControl::Toggle()
{
	if (Door)
	{
		if (PictureFor) EndPicture(TEXT("The control was turned off"), MakeShared<FJsonObject>());
		Door.Reset();
		Overlay->ControlSays = FText();
		return;
	}
	Door = MakeUnique<Stage::ControlDoor>(TCHAR_TO_UTF8(*ControlFolder()));
	if (Door->Problem().empty())
	{
		Overlay->ControlSays = NSLOCTEXT("StageControl", "On", "Agents on this computer can control the app. Control and K ends it.");
		return;
	}
	Overlay->ControlSays = FText::Format(NSLOCTEXT("StageControl", "Problem", "Agents cannot control the app. {0}"), FText::FromString(UTF8_TO_TCHAR(Door->Problem().c_str())));
	Door.Reset();
}

void FStageControl::Tick()
{
	if (!Door) return;
	Stage::ControlDoor::Question Q;
	while (Door->Next(Q)) Answer(Q);
	if (!PictureFor) return;
	const double Now = FPlatformTime::Seconds();
	if (Now > PictureEnds)
	{
		EndPicture(TEXT("The app drew no picture. Its window may be minimised"), MakeShared<FJsonObject>());
		return;
	}
	if (Now < PictureAt || Capturing.IsValid()) return;
	if (Overlay->IsPaused())
	{
		EndPicture(TEXT("Somebody paused the scene"), MakeShared<FJsonObject>());
		return;
	}
	Capturing = UGameViewportClient::OnScreenshotCaptured().AddRaw(this, &FStageControl::Captured);
	FScreenshotRequest::RequestScreenshot(false); // without the buttons
}

void FStageControl::Answer(const Stage::ControlDoor::Question& Q)
{
	const TSharedRef<FJsonObject> Out = MakeShared<FJsonObject>();
	TSharedPtr<FJsonObject> Ask;
	FString Name;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FString(UTF8_TO_TCHAR(Q.Line.c_str()))), Ask) || !Ask || !Ask->TryGetStringField(TEXT("do"), Name))
	{
		Send(Q.From, TEXT("This is not a question"), Out);
		return;
	}
	if (Name == TEXT("picture"))
	{
		const FString Problem = BeginPicture(*Ask, Q.From);
		if (!Problem.IsEmpty()) Send(Q.From, Problem, Out);
		return;
	}
	const FDo* Do = Known.Find(Name);
	const FString Problem = Do ? (*Do)(*Ask, *Out) : FString::Printf(TEXT("This app does not know \"%s\". It may be older than the MCP server: build it again"), *Name);
	Send(Q.From, Problem, Out);
}

void FStageControl::Send(int32 To, const FString& Problem, const TSharedRef<FJsonObject>& Out)
{
	const TSharedRef<FJsonObject> All = Problem.IsEmpty() ? Out : MakeShared<FJsonObject>();
	if (Problem.IsEmpty()) All->SetBoolField(TEXT("ok"), true);
	else All->SetStringField(TEXT("error"), Problem);
	FString Text;
	FJsonSerializer::Serialize(All, TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Text));
	Door->Answer(To, TCHAR_TO_UTF8(*Text));
}

FString FStageControl::Status(FJsonObject& Out) const
{
	if (!Show.IsValid() || !Camera.IsValid()) return TEXT("The stage could not be loaded. The window says why");
	bool bGood = false;
	Out.SetStringField(TEXT("light"), Show->Status(bGood).ToString());
	Out.SetStringField(TEXT("showing"), Show->LightName());
	const Stage::Status S = Show->Incoming();
	const TSharedRef<FJsonObject> In = MakeShared<FJsonObject>();
	In->SetBoolField(TEXT("arriving"), Show->IsDataArriving());
	In->SetNumberField(TEXT("artNetPacketsPerSecond"), S.ArtNet);
	In->SetNumberField(TEXT("sacnPacketsPerSecond"), S.Sacn);
	In->SetNumberField(TEXT("universesArriving"), S.Arriving);
	In->SetNumberField(TEXT("universesUsed"), S.Used);
	if (S.Quiet >= 0) In->SetNumberField(TEXT("secondsSinceLast"), FMath::RoundToDouble(S.Quiet * 10) / 10);
	Out.SetObjectField(TEXT("lightData"), In);

	Out.SetStringField(TEXT("speed"), Overlay->SpeedNow().ToString());
	Out.SetStringField(TEXT("shader"), Show->Shader());
	Out.SetBoolField(TEXT("paused"), Overlay->IsPaused());
	Out.SetBoolField(TEXT("windowCanBeSeen"), Stage::IsWindowInSight());
	FVector2D Window = FVector2D::ZeroVector;
	if (GEngine->GameViewport) GEngine->GameViewport->GetViewportSize(Window);
	Out.SetStringField(TEXT("window"), FString::Printf(TEXT("%.0f x %.0f"), Window.X, Window.Y));
	const FFrameLog& Log = Overlay->DropLogNow();
	if (Log.IsOn()) Out.SetNumberField(TEXT("slowFramesLogged"), Log.Drops());

	const FStageView Now = Camera->Now();
	const TSharedRef<FJsonObject> From = MakeShared<FJsonObject>();
	From->SetStringField(TEXT("lastView"), Overlay->ViewNow());
	From->SetArrayField(TEXT("at"), Metres(Now.At));
	From->SetArrayField(TEXT("look"), Metres(Now.Look));
	From->SetNumberField(TEXT("fov"), Now.Fov);
	From->SetBoolField(TEXT("moving"), Camera->IsMoving());
	Out.SetObjectField(TEXT("camera"), From);

	TArray<TSharedPtr<FJsonValue>> Views, Demos;
	for (const FStageView& View : Data.Views) Views.Add(MakeShared<FJsonValueString>(View.Name));
	for (const FText& Name : Show->Demos()) Demos.Add(MakeShared<FJsonValueString>(Name.ToString()));
	Out.SetArrayField(TEXT("views"), Views);
	Out.SetArrayField(TEXT("demos"), Demos);
	return FString();
}

bool FStageControl::ViewOf(const FJsonObject& Ask, FStageView& Out, FString& Problem) const
{
	FString Name;
	if (Ask.TryGetStringField(TEXT("view"), Name))
	{
		const FStageView* Found = Data.Views.FindByPredicate([&Name](const FStageView& View) { return View.Name.Equals(Name, ESearchCase::IgnoreCase); });
		if (Found) Out = *Found;
		else Problem = FString::Printf(TEXT("There is no view \"%s\". The status lists them"), *Name);
		return Found != nullptr;
	}
	if (!Ask.HasField(TEXT("at")) && !Ask.HasField(TEXT("look"))) return false;
	if (!ReadPlace(Ask, TEXT("at"), Out.At) || !ReadPlace(Ask, TEXT("look"), Out.Look) || Out.At.Equals(Out.Look, 1)) Problem = TEXT("The camera needs a place to stand and another one to look at, three numbers each");
	double Fov = Out.Fov;
	Ask.TryGetNumberField(TEXT("fov"), Fov);
	Out.Fov = FMath::Clamp(Fov, 10., 100.);
	Out.Name = TEXT("chosen by an agent");
	return Problem.IsEmpty();
}

// ---- Pictures ----
FString FStageControl::BeginPicture(const FJsonObject& Ask, int32 For)
{
	if (PictureFor) return TEXT("Another picture is being taken");
	FStageView View;
	FString Wrong;
	if (ViewOf(Ask, View, Wrong)) Overlay->LookFrom(View, true);
	else if (!Wrong.IsEmpty()) return Wrong;
	else if (Overlay->IsPaused()) return TEXT("The scene is paused. Let it go on first, or name a view");
	double Wait = Settle;
	Ask.TryGetNumberField(TEXT("wait"), Wait);
	PictureFor = For;
	PictureAt = FPlatformTime::Seconds() + FMath::Clamp(Wait, 0., LongestSettle);
	PictureEnds = PictureAt + GiveUp;
	return FString();
}

void FStageControl::Captured(int32 Width, int32 Height, const TArray<FColor>& Pixels)
{
	if (!PictureFor) return;
	const TSharedRef<FJsonObject> Out = MakeShared<FJsonObject>();
	if (Width <= 0 || Height <= 0 || Pixels.Num() != Width * Height)
	{
		EndPicture(TEXT("The picture is empty"), Out);
		return;
	}
	TArray<FColor> Small;
	const bool bShrink = Width > WidestPicture;
	const int32 Wide = bShrink ? WidestPicture : Width, High = bShrink ? FMath::Max(1, Height * WidestPicture / Width) : Height;
	if (bShrink)
	{
		Small.SetNumUninitialized(Wide * High);
		FImageUtils::ImageResize(Width, Height, Pixels, Wide, High, Small, false);
	}
	TArray64<uint8> Jpeg;
	if (!FImageUtils::CompressImage(Jpeg, TEXT("jpg"), FImageView((bShrink ? Small : Pixels).GetData(), Wide, High), PictureQuality) || Jpeg.IsEmpty())
	{
		EndPicture(TEXT("The picture could not be packed"), Out);
		return;
	}
	Out->SetNumberField(TEXT("wide"), Wide);
	Out->SetNumberField(TEXT("high"), High);
	Out->SetStringField(TEXT("jpeg"), FBase64::Encode(Jpeg.GetData(), uint32(Jpeg.Num())));
	EndPicture(FString(), Out);
}

void FStageControl::EndPicture(const FString& Problem, const TSharedRef<FJsonObject>& Out)
{
	UGameViewportClient::OnScreenshotCaptured().Remove(Capturing);
	Capturing.Reset();
	if (Door) Send(PictureFor, Problem, Out);
	PictureFor = 0;
}
