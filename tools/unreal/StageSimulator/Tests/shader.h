// As much of Unreal's shader language as the files in Shaders need, to run them on the processor. For sky.cpp and ground.cpp. Needs clang, for its vectors.
#pragma once
#pragma clang diagnostic ignored "-Wunused-function" // neither test needs all of it
#include "plain-output.h"
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>

typedef unsigned int uint;
typedef float float2 __attribute__((ext_vector_type(2)));
typedef float float3 __attribute__((ext_vector_type(3)));
typedef float float4 __attribute__((ext_vector_type(4)));
static float2 MakeFloat2(float X, float Y) { float2 V; V.x = X; V.y = Y; return V; }
static float3 MakeFloat3(float X, float Y, float Z) { float3 V; V.x = X; V.y = Y; V.z = Z; return V; }
static float4 MakeFloat4(float3 A, float W) { float4 V; V.xyz = A; V.w = W; return V; }
static float dot(float2 A, float2 B) { return A.x * B.x + A.y * B.y; }
static float dot(float3 A, float3 B) { return A.x * B.x + A.y * B.y + A.z * B.z; }
template <class V> static float length(V A) { return std::sqrt(dot(A, A)); }
template <class V> static V normalize(V A) { return A * (1 / length(A)); }
static float3 cross(float3 A, float3 B) { return MakeFloat3(A.y * B.z - A.z * B.y, A.z * B.x - A.x * B.z, A.x * B.y - A.y * B.x); }
static float min(float A, float B) { return std::fmin(A, B); }
static float max(float A, float B) { return std::fmax(A, B); }
static int min(int A, int B) { return A < B ? A : B; }
static float clamp(float V, float A, float B) { return min(max(V, A), B); }
static float3 clamp(float3 V, float A, float B) { return MakeFloat3(clamp(V.x, A, B), clamp(V.y, A, B), clamp(V.z, A, B)); }
static float saturate(float V) { return clamp(V, 0, 1); }
template <class V> static V lerp(V A, V B, float K) { return A + (B - A) * K; }
static float frac(float V) { return V - std::floor(V); }
#ifndef _LIBCPP_VERSION // the library of a Mac has these for float already
static float exp(float V) { return std::exp(V); }
static float abs(float V) { return std::fabs(V); }
static float sqrt(float V) { return std::sqrt(V); }
static float cos(float V) { return std::cos(V); }
static float pow(float V, float By) { return std::pow(V, By); }
static float log2(float V) { return std::log2(V); }
static float atan2(float Y, float X) { return std::atan2(Y, X); }
static float asin(float V) { return std::asin(V); }
static float sin(float V) { return std::sin(V); }
static float tan(float V) { return std::tan(V); }
static float floor(float V) { return std::floor(V); }
#endif
template <class T> using StructuredBuffer = std::vector<T>;

static std::string Folder;
template <class T> static std::vector<T> Read(const char* Name)
{
	std::ifstream File(Folder + "/" + Name, std::ios::binary);
	const std::vector<char> Bytes{std::istreambuf_iterator<char>(File), {}};
	if (Bytes.empty() || Bytes.size() % sizeof(T)) { std::fprintf(stderr, "%s is missing or cut off\n", Name); std::exit(1); }
	std::vector<T> Out(Bytes.size() / sizeof(T));
	std::memcpy(static_cast<void*>(Out.data()), Bytes.data(), Bytes.size());
	return Out;
}

/** A picture that repeats at its edges, with smaller and smaller copies as a graphics chip keeps them. */
struct Picture
{
	struct Copy { int Wide, High; std::vector<float> Value; };
	int Channels;
	std::vector<Copy> Copies;
	Picture(int Wide, int High, int InChannels, const std::vector<float>& Values) : Channels(InChannels), Copies{{Wide, High, Values}} {}
	Picture(const char* Name, int Wide, int High, int InChannels, bool bCopies) : Channels(InChannels)
	{
		const std::vector<unsigned char> Bytes = Read<unsigned char>(Name);
		Copies.push_back({Wide, High, {}});
		for (unsigned char B : Bytes) Copies[0].Value.push_back(B / 255.f);
		while (bCopies && Copies.back().Wide > 1)
		{
			const Copy Last = Copies.back();
			Copy Next{Last.Wide / 2, Last.High / 2, {}};
			for (int Y = 0; Y < Next.High; Y++) for (int X = 0; X < Next.Wide; X++) for (int C = 0; C < Channels; C++)
			{
				const auto At = [&](int U, int V) { return Last.Value[size_t(((Y * 2 + V) * Last.Wide + X * 2 + U) * Channels + C)]; };
				Next.Value.push_back((At(0, 0) + At(1, 0) + At(0, 1) + At(1, 1)) / 4);
			}
			Copies.push_back(Next);
		}
	}
	float Smooth(const Copy& From, float U, float V, int C, bool bRoundV) const
	{
		const float X = U * From.Wide - .5f, Y = V * From.High - .5f, FX = std::floor(X), FY = std::floor(Y);
		const auto At = [&](int I, int J)
		{
			I = ((I % From.Wide) + From.Wide) % From.Wide;
			J = bRoundV ? ((J % From.High) + From.High) % From.High : std::max(0, std::min(From.High - 1, J));
			return From.Value[size_t((J * From.Wide + I) * Channels + C)];
		};
		const int I = int(FX), J = int(FY);
		return lerp(lerp(At(I, J), At(I + 1, J), X - FX), lerp(At(I, J + 1), At(I + 1, J + 1), X - FX), Y - FY);
	}
	float Look(float U, float V, float Blur, int C, bool bRoundV = true) const
	{
		const float Most = float(Copies.size() - 1), At = clamp(Blur, 0, Most);
		const size_t I = size_t(At);
		const float A = Smooth(Copies[I], U, V, C, bRoundV);
		return At == float(I) ? A : lerp(A, Smooth(Copies[I + 1], U, V, C, bRoundV), At - float(I));
	}
};
