#include "LightLook.h"

#include "LastPicked.h"
#include "LessMotion.h"

#include "Dom/JsonObject.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StagePlace.h"

FString FLightLook::Begin()
{
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *FStagePlace::File(TEXT("looks.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/looks.json is missing or cannot be read");
	const TArray<TSharedPtr<FJsonValue>>& Named = All->GetArrayField(TEXT("places"));
	const TArray<TSharedPtr<FJsonValue>>& Has = All->GetArrayField(TEXT("has"));
	const TArray<TSharedPtr<FJsonValue>>& Ways = All->GetArrayField(TEXT("ways"));
	if (Named.Num() != Places || Has.Num() != Places || Ways.Num() != 2) return TEXT("Data/looks.json does not belong to this app");
	for (int32 I = 0; I < Places; I++)
	{
		PlaceNames[I] = FText::FromString(Named[I]->AsString());
		bHasPlace[I] = Has[I]->AsBool();
	}
	for (int32 I = 0; I < 2; I++) bClockwise[int32(ELightPlace::Logo) + I] = Ways[I]->AsNumber() > 0;
	WireName = FText::FromString(All->GetStringField(TEXT("both")));
	SignName = FText::FromString(All->GetStringField(TEXT("sign")));

	static const TCHAR* const Names[Parts] = {TEXT("bright"), TEXT("speed"), TEXT("wires"), TEXT("turn"), TEXT("sign")};
	const TSharedPtr<FJsonObject> Limits = All->GetObjectField(TEXT("ranges"));
	for (int32 I = 0; I < Parts; I++)
	{
		const TSharedPtr<FJsonObject> One = Limits->GetObjectField(Names[I]);
		Ranges[I].Least = One->GetNumberField(TEXT("min"));
		Ranges[I].Most = One->GetNumberField(TEXT("max"));
		Ranges[I].Step = One->GetNumberField(TEXT("step"));
		Set(ELightPart(I), One->GetNumberField(TEXT("opens")));
	}
	if (Stage::WantsLessMotion()) Set(ELightPart::Speed, 0); // the lights stand still until somebody wants them to move
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("signPatterns"))) SignPatterns.Add(FText::FromString(V->AsString()));
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("wirePatterns"))) WirePatterns.Add(FText::FromString(V->AsString()));

	const TSharedPtr<FJsonObject> Limit = All->GetObjectField(TEXT("flashes")), Buttons = All->GetObjectField(TEXT("live")), Tempo = Buttons->GetObjectField(TEXT("tempo"));
	FewestAllowed = int32(Limit->GetNumberField(TEXT("min")));
	MostAllowed = int32(Limit->GetNumberField(TEXT("max")));
	const FString Before = FLastPicked::Read(FLastPicked::Flashes);
	MostFlashes = FMath::Clamp(Before.IsEmpty() ? Stage::WantsLessMotion() ? FewestAllowed : int32(Limit->GetNumberField(TEXT("opens"))) : FCString::Atoi(*Before), FewestAllowed, MostAllowed);
	Plan.Slowest = Tempo->GetNumberField(TEXT("min"));
	Plan.Fastest = Tempo->GetNumberField(TEXT("max"));
	const auto Read = [&Buttons](const TCHAR* Kind, TArray<FLivePlan::FEntry>& Into)
	{
		for (const TSharedPtr<FJsonValue>& V : Buttons->GetArrayField(Kind))
		{
			const TSharedPtr<FJsonObject> One = V->AsObject();
			FLivePlan::FEntry& Entry = Into.AddDefaulted_GetRef();
			Entry.Name = FText::FromString(One->GetStringField(TEXT("name")));
			Entry.About = FText::FromString(One->GetStringField(TEXT("about")));
			const TArray<TSharedPtr<FJsonValue>>* Its = nullptr;
			if (One->TryGetArrayField(TEXT("looks"), Its))
				for (const TSharedPtr<FJsonValue>& Look : *Its) Entry.Looks.Add(FText::FromString(Look->AsString()));
		}
	};
	Read(TEXT("levels"), Plan.Levels);
	Read(TEXT("moments"), Plan.Moments);
	Read(TEXT("accents"), Plan.Accents);
	Read(TEXT("moods"), Plan.Moods);
	for (const TSharedPtr<FJsonValue>& V : Buttons->GetArrayField(TEXT("steps"))) Plan.Steps.Add(float(V->AsNumber()));
	for (const TSharedPtr<FJsonValue>& V : Buttons->GetArrayField(TEXT("zones"))) Plan.Zones.Add(V->AsString());
	const auto About = [](const TSharedPtr<FJsonObject>& One, FStageTheme& Its)
	{
		Its.Name = FText::FromString(One->GetStringField(TEXT("name")));
		Its.About = FText::FromString(One->GetStringField(TEXT("about")));
		Its.Picture = One->GetStringField(TEXT("picture"));
		Its.Wide = float(One->GetNumberField(TEXT("wide")));
	};
	const auto Three = [](const TArray<TSharedPtr<FJsonValue>>& P) { return FVector(P[0]->AsNumber(), P[1]->AsNumber(), P[2]->AsNumber()); };
	About(All->GetObjectField(TEXT("dune")), Joke);
	for (const TSharedPtr<FJsonValue>& V : All->GetArrayField(TEXT("themes")))
	{
		const TSharedPtr<FJsonObject> One = V->AsObject();
		FStageTheme& Its = AllThemes.AddDefaulted_GetRef();
		About(One, Its);
		Its.Laser = One->GetIntegerField(TEXT("laser"));
		for (const TSharedPtr<FJsonValue>& Isle : One->GetArrayField(TEXT("isles"))) Its.Isles.Add(Three(Isle->AsArray()));
		for (const TSharedPtr<FJsonValue>& Podium : One->GetArrayField(TEXT("dancers"))) Its.Dancers.Add(Three(Podium->AsArray()));
		for (const TSharedPtr<FJsonValue>& Stand : One->GetArrayField(TEXT("stands"))) Its.Stands.Add(Three(Stand->AsArray()));
		for (const TSharedPtr<FJsonValue>& Part : One->GetArrayField(TEXT("without"))) Its.Without.Add(Part->AsString());
		const TSharedPtr<FJsonObject>* High = nullptr;
		if (One->TryGetObjectField(TEXT("high"), High))
		{
			const FVector At = Three((*High)->GetArrayField(TEXT("at"))), Look = Three((*High)->GetArrayField(TEXT("look")));
			Its.bHasHigh = true;
			Its.High.At = FVector(At.X, At.Z, At.Y) * 100; // centimetres with z up
			Its.High.Look = FVector(Look.X, Look.Z, Look.Y) * 100;
			Its.High.Fov = (*High)->GetNumberField(TEXT("fov"));
			Its.High.bHigh = true;
		}
		for (const TSharedPtr<FJsonValue>& Mood : One->GetArrayField(TEXT("moods"))) Its.Moods.Add(FText::FromString(Mood->AsString()));
		if (Its.Moods.Num() == Plan.Moods.Num()) continue;
		AllThemes.Reset();
		break;
	}
	if (AllThemes.IsEmpty() && !All->GetArrayField(TEXT("themes")).IsEmpty()) return TEXT("Data/looks.json does not belong to this app");
	bThere = true;
	if (AllThemes.IsEmpty()) return FString(); // a stage under Fun has none
	const FString Wore = FLastPicked::Read(FLastPicked::Theme);
	WornNumber = FMath::Max(0, AllThemes.IndexOfByPredicate([&Wore](const FStageTheme& One) { return One.Name.ToString() == Wore; }));
	return FString();
}

void FLightLook::SetPattern(ELightPlace Place, int32 Number)
{
	if (!Patterns(Place).IsValidIndex(Number)) return;
	Picked[int32(Place)] = Number;
	Picking++;
}

void FLightLook::SetClockwise(ELightPlace Place, bool bIt)
{
	if (!IsSign(Place)) return;
	bClockwise[int32(Place)] = bIt;
	Picking++;
}

void FLightLook::Set(ELightPart Part, double Value)
{
	const FRange& Limits = Range(Part);
	Values[int32(Part)] = FMath::Clamp(Limits.Least + FMath::RoundToDouble((Value - Limits.Least) / Limits.Step) * Limits.Step, Limits.Least, Limits.Most);
}

void FLightLook::PickFlashes(int32 Number)
{
	MostFlashes = FMath::Clamp(Number, FewestAllowed, MostAllowed);
	FLastPicked::Keep(FLastPicked::Flashes, FString::FromInt(MostFlashes));
}

void FLightLook::Wear(int32 Number)
{
	if (!AllThemes.IsValidIndex(Number)) return;
	WornNumber = Number;
	FLastPicked::Keep(FLastPicked::Theme, AllThemes[Number].Name.ToString());
}

void FLightLook::Send(Stage::DemoPlayer& To) const
{
	Stage::Choices Now;
	Stage::DemoSpeeds Fast;
	Now.Level = Get(ELightPart::Bright);
	Now.Flashes = MostFlashes;
	Now.Opens = Opens;
	Now.Theme = WornNumber;
	if (!IsLed())
	{
		Now.Spirals = Pattern(ELightPlace::Spirals);
		Now.Poles = Pattern(ELightPlace::Poles);
		Now.Turn = Get(ELightPart::Turn);
		Now.Logo = Pattern(ELightPlace::Logo);
		Now.LogoWay = IsClockwise(ELightPlace::Logo) ? 1 : -1;
		Now.Edge = Pattern(ELightPlace::Edge);
		Now.EdgeWay = IsClockwise(ELightPlace::Edge) ? 1 : -1;
		Fast = {Get(ELightPart::Speed), Get(ELightPart::WireSpeed), Get(ELightPart::SignSpeed)};
	}
	To.Choose(Now, Fast);
}
