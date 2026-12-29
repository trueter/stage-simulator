#include "PlanMode.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/PlatformMisc.h"
#include "InputCoreTypes.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "PlanTest.h"
#include "SPlanPage.h"
#include "../StageCamera.h"
#include "../StageData.h"
#include "../StageOverlay.h"
#include "../StageShow.h"

static std::string PlanBytes(const FString& From)
{
	TArray<uint8> Bytes;
	FFileHelper::LoadFileToArray(Bytes, *From, FILEREAD_Silent);
	return std::string(reinterpret_cast<const char*>(Bytes.GetData()), size_t(Bytes.Num()));
}

FPlanMode::FPlanMode(const TSharedRef<SStageOverlay>& InOverlay, AStageShow* InShow, AStageCamera* InCamera) : Board(MakeShared<Stage::Plan::Board>()), Overlay(InOverlay), Show(InShow), Camera(InCamera)
{
	const bool bTest = FParse::Param(FCommandLine::Get(), TEXT("StagePlanTest"));
	if (!Board->Load(PlanBytes(FPaths::ProjectContentDir() / TEXT("Data/plan.txt"))))
	{
		const FString Problem = TEXT("Data/plan.txt is missing, so there is no plan mode");
		Overlay->Report(Problem);
		if (!bTest) return;
		FFileHelper::SaveStringToFile(Problem + TEXT("\n"), *(FPaths::ProjectSavedDir() / TEXT("Pictures/test.txt")));
		FPlatformMisc::RequestExit(false);
		return;
	}
	if (const FString Cables = TEXT("Data/wiring.txt"); !Board->LoadWiring(PlanBytes(FPaths::ProjectContentDir() / Cables))) Overlay->Report(Cables + TEXT(" is missing, so there is no wiring"));
	FString Sheet;
	if (bTest) Test = MakeShared<FPlanTest>(*this); // leaves alone what somebody has measured
	else
	{
		File = FPaths::ProjectSavedDir() / TEXT("Plan.txt");
		Board->Restore(PlanBytes(File));
	}
	Kept = Board->KeepVersion();
	bHelp = Board->bHelp;
	Page = SNew(SPlanPage, Board).OnMode_Lambda([this](Stage::Mode To)
	{
		if (Stage::IsDrawing(To))
		{
			GoTo(To);
			return;
		}
		Overlay->SetMode(To);
		SetOpen(false);
	});
	Overlay->OnPlan = [this](Stage::Mode To) { GoTo(To); };
	if (Stage::Plan::Sheet At = Stage::Plan::Sheet::Plan; FParse::Value(FCommandLine::Get(), TEXT("StagePlan="), Sheet) && Stage::Plan::SheetOf(TCHAR_TO_UTF8(*Sheet), At)) // -StagePlan=front begins there
	{
		SetOpen(true);
		Board->Go(At);
	}
}

FPlanMode::~FPlanMode()
{
	Overlay->OnPlan = nullptr;
	if (bOpen && GEngine && GEngine->GameViewport) GEngine->GameViewport->RemoveViewportWidgetContent(Page.ToSharedRef());
}

FStageView FPlanMode::ViewOf(const Stage::Plan::Stand& Place)
{
	const auto There = [](const Stage::Plan::Vec& P) { return FVector(P.X, P.Z, P.Y) * 100; };
	FStageView View;
	View.At = There(Place.At);
	View.Look = There(Place.Target);
	View.Fov = Place.Fov;
	View.bHigh = Place.bHigh;
	View.Home = There(Place.Home);
	return View;
}

void FPlanMode::SetOpen(bool bIt)
{
	if (bIt && !bOpen && !bWanted && Camera.IsValid())
	{
		const FStageView Now = Camera->Now();
		const auto Place = [](const FVector& P) { return Stage::Plan::Vec{P.X / 100, P.Z / 100, P.Y / 100}; }; // the drawing has metres with y up
		Board->GoTo({Place(Now.At), Place(Now.Look), Now.Fov, Now.bHigh, Place(Now.Home)});
	}
	// Now and not in Close, because an agent may close this and send the camera elsewhere at once. While the stage is paused, its last picture stays, so the camera does too
	if (!bIt && bOpen && bWanted && Camera.IsValid() && Board->HasGone() && !Overlay->IsPaused()) Camera->Join(ViewOf(*Board->Standing()));
	if (bIt && !bWanted) SetBare(false);
	bWanted = bIt;
}

void FPlanMode::GoTo(Stage::Mode To)
{
	Board->Show(To == Stage::Mode::Wiring);
	if (bWanted) SetBare(false);
	else SetOpen(true);
}

bool FPlanMode::IsBare() const { return Page && Page->IsBare(); }

void FPlanMode::SetBare(bool bIt)
{
	if (Page) Page->SetBare(bIt);
}

void FPlanMode::Tick()
{
	if (!Page) return;
	if (Test) Test->Tick();
	if (bWanted != bOpen) bWanted ? Open() : Close();
	if (File.IsEmpty() || (Kept == Board->KeepVersion() && bHelp == Board->bHelp)) return;
	Kept = Board->KeepVersion();
	bHelp = Board->bHelp;
	const std::string Text = Board->Keep();
	FFileHelper::SaveArrayToFile(TArrayView<const uint8>(reinterpret_cast<const uint8*>(Text.data()), int32(Text.size())), *File);
}

void FPlanMode::Open()
{
	UGameViewportClient* View = GEngine->GameViewport;
	if (!View) return;
	bOpen = true;
	Page->Expect(Overlay->LetGo());
	Overlay->SetMode(Stage::Mode::Stage); // where the way back leads
	View->AddViewportWidgetContent(Page.ToSharedRef(), 10);
	Overlay->SetVisibility(EVisibility::Collapsed);
	TakeFocus();
	// Nobody sees the stage meanwhile
	View->bDisableWorldRendering = true;
	if (Show.IsValid()) Show->Pause(true);
}

void FPlanMode::TakeFocus() { FSlateApplication::Get().SetAllUserFocus(Page, EFocusCause::SetDirectly); }

void FPlanMode::Close()
{
	UGameViewportClient* View = GEngine->GameViewport;
	if (!View) return;
	bOpen = false;
	const FKey Button = Page->LetGo();
	View->RemoveViewportWidgetContent(Page.ToSharedRef());
	Overlay->SetVisibility(EVisibility::Visible);
	Overlay->Return(Button);
	FSlateApplication::Get().SetAllUserFocus(Overlay, EFocusCause::SetDirectly);
	View->bDisableWorldRendering = Overlay->IsPaused(); // as it was left
	if (Show.IsValid()) Show->Pause(Overlay->IsPaused());
}
