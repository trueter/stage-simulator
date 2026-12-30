#include "StageData.h"

#include "Dom/JsonObject.h"
#include "Misc/Base64.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StagePlace.h"

/** Metres with y up to centimetres with z up. */
static FVector Place(const TArray<TSharedPtr<FJsonValue>>& P)
{
	return FVector(P[0]->AsNumber(), P[2]->AsNumber(), P[1]->AsNumber()) * 100;
}

const FString& FStageData::Version()
{
	static const FString Its = []
	{
		FString Text;
		return FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/version.txt"))) ? Text.TrimStartAndEnd() : FString(TEXT("unknown"));
	}();
	return Its;
}

FString FStageData::Load()
{
	const FString File = FStagePlace::File(TEXT("stage.json"));
	FString Text;
	TSharedPtr<FJsonObject> All;
	if (!FFileHelper::LoadFileToString(Text, *File)) return TEXT("Data/stage.json is missing");
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), All) || !All) return TEXT("Data/stage.json cannot be read");

	Size = All->GetIntegerField(TEXT("size"));
	const auto& Picture = All->GetArrayField(TEXT("picture"));
	Wide = int32(Picture[0]->AsNumber());
	Tall = int32(Picture[1]->AsNumber());
	for (const auto& V : All->GetArrayField(TEXT("runs")))
	{
		const auto& R = V->AsArray();
		Runs.push_back({int(R[0]->AsNumber()), int(R[1]->AsNumber()), int(R[2]->AsNumber()), int(R[3]->AsNumber())});
	}
	for (const auto& V : All->GetArrayField(TEXT("dots")))
	{
		const auto& D = V->AsArray();
		Dots.Add({int32(D[0]->AsNumber()), int32(D[1]->AsNumber()), int32(D[2]->AsNumber()), int32(D[3]->AsNumber())});
	}
	for (const auto& V : All->GetArrayField(TEXT("fixtures")))
	{
		const TSharedPtr<FJsonObject> O = V->AsObject();
		const auto Words = [&O](const TCHAR* Name) { return std::string(TCHAR_TO_UTF8(*O->GetStringField(Name))); };
		Stage::Fixture& F = Fixtures.emplace_back();
		F.Id = Words(TEXT("id"));
		F.Name = Words(TEXT("name"));
		F.Group = Words(TEXT("group"));
		F.Strip = Words(TEXT("strip"));
		F.About = Words(TEXT("about"));
		F.Channels = Words(TEXT("channels"));
		F.Address = Words(TEXT("address"));
		F.Uses = Words(TEXT("uses"));
		F.bLaser = O->GetBoolField(TEXT("laser"));
		F.Out = O->GetIntegerField(TEXT("out"));
		F.Pixels = O->GetIntegerField(TEXT("pixels"));
		for (const auto& One : O->GetArrayField(TEXT("at")))
		{
			const auto& C = One->AsArray();
			F.At.push_back({int(C[0]->AsNumber()), int(C[1]->AsNumber()), int(C[2]->AsNumber())});
		}
		TArray<FVector>& Corners = Along.AddDefaulted_GetRef();
		for (const auto& One : O->GetArrayField(TEXT("along"))) Corners.Add(Place(One->AsArray()));
	}
	for (const auto& V : All->GetArrayField(TEXT("lights")))
	{
		const TSharedPtr<FJsonObject> L = V->AsObject();
		FStageLight& Light = Lights.AddDefaulted_GetRef();
		Light.Name = L->GetStringField(TEXT("name"));
		Light.At = Place(L->GetArrayField(TEXT("at")));
		Light.Candela = float(L->GetNumberField(TEXT("candela")));
		Light.Size = float(L->GetNumberField(TEXT("size")) * 100);
		Light.Reach = float(L->GetNumberField(TEXT("reach")));
		Light.bShadow = L->GetBoolField(TEXT("shadow"));
		for (const auto& W : L->GetArrayField(TEXT("parts")))
		{
			const auto& P = W->AsArray();
			Light.Parts.Add({int32(P[0]->AsNumber()), int32(P[1]->AsNumber()), float(P[2]->AsNumber())});
		}
	}
	const auto Read = [&All](const TCHAR* Name, TArray<FStageView>& Out)
	{
		for (const auto& V : All->GetArrayField(Name))
		{
			const TSharedPtr<FJsonObject> O = V->AsObject();
			FStageView& View = Out.AddDefaulted_GetRef();
			View.Name = O->GetStringField(TEXT("name"));
			View.At = Place(O->GetArrayField(TEXT("at")));
			View.Look = Place(O->GetArrayField(TEXT("look")));
			View.Fov = O->GetNumberField(TEXT("fov"));
			View.Hour = O->GetNumberField(TEXT("hour"));
			View.bHigh = O->GetBoolField(TEXT("high"));
			View.Home = Place(O->GetArrayField(TEXT("home")));
			for (const auto& Part : O->GetArrayField(TEXT("hide"))) View.Hide.Add(Part->AsString());
		}
	};
	for (const auto& V : All->GetArrayField(TEXT("parts")))
	{
		FStagePart& Part = Parts.AddDefaulted_GetRef();
		Part.Name = V->AsObject()->GetStringField(TEXT("name"));
		Part.Group = V->AsObject()->GetStringField(TEXT("group"));
		for (const auto& Mesh : V->AsObject()->GetArrayField(TEXT("meshes"))) Part.Meshes.Add(Mesh->AsString());
	}
	Read(TEXT("views"), Views);
	Read(TEXT("moreViews"), MoreViews);
	for (const auto& V : All->GetArrayField(TEXT("pads")))
	{
		const TSharedPtr<FJsonObject> O = V->AsObject();
		const auto Three = [](const TArray<TSharedPtr<FJsonValue>>& P) { return FVector(P[0]->AsNumber(), P[1]->AsNumber(), P[2]->AsNumber()); };
		FStagePad& Pad = Pads.AddDefaulted_GetRef();
		Pad.At = Place(O->GetArrayField(TEXT("at")));
		Pad.Radius = O->GetNumberField(TEXT("r")) * 100;
		Pad.Colour = FLinearColor(FVector3f(Three(O->GetArrayField(TEXT("colour")))));
		Pad.Note = O->GetNumberField(TEXT("note"));
		for (const auto& Ring : O->GetArrayField(TEXT("rings"))) Pad.Rings.Add(Three(Ring->AsArray()));
	}
	bDigits = All->GetBoolField(TEXT("digits"));
	Marker = All->GetStringField(TEXT("marker"));
	TArray<uint8> Bytes;
	FBase64::Decode(All->GetStringField(TEXT("plan")), Bytes);
	Plan.assign(Bytes.GetData(), Bytes.GetData() + Bytes.Num());
	if (int32(Plan.size()) != Size || Views.IsEmpty()) return TEXT("Data/stage.json is not complete");
	return FString();
}
