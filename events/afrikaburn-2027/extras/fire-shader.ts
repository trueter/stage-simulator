// Made by tools/unreal/StageSimulator/glsl.ts from Shaders/Fire.ush and Shaders/Wood.ush of the Unreal app. Change it there and run that again.

export const FIRE_GLSL = `float FireStep(float From, float To, float V)
{
	float K = saturate((V - From) / (To - From));
	return K * K * (3. - 2. * K);
}

/** Two numbers from 0 to 1 that belong to a number, without a pattern that shows. */
vec2 FireChance(float N)
{
	float A = fract(N * .1031), B = A * (A + 33.33) * 2. + N * .0137;
	return vec2(fract(B * 7.13), fract(B * 3.71 + A * 17.17));
}

/** The colour of a flame, from 0, where it ends, to 1, where it is hottest. */
vec3 FireColour(float Heat)
{
	float H = saturate(Heat);
	return vec3(2.6 * H * (.35 + .65 * H), 1.15 * H * H * (.2 + .8 * H), .24 * H * H * H * H);
}

/** 0 to 1, so that the edge of what burns is never a straight line. */
float FireRough(vec2 At, int Which)
{
	float Own = float(Which) * .37;
	return FireNoise(At * .31 + vec2(Own, .43)) * .6 + FireNoise(At * .073 + vec2(.71, Own)) * .4;
}
/** How much a spot burns. Since: seconds since it was lit, less than 0 is not yet. Soft: about how many seconds the edge of the fire is broad. Out: from 0 to 1 all of it goes out. */
float FireBurns(float Since, float Soft, float Out, float Rough) { return FireStep(-.25, .65, Since / Soft + Rough - .5) * (1. - FireStep(0., .4, Out * 1.4 - Rough)); }

/** How much the air glows so far from what burns. */
float FireGlow(float Away)
{
	float Off = max(Away, 0.), Ends = saturate(1. - Off / .36);
	return exp(-Off * 14.) * saturate(3. - Off * 7.5) + .3 * Ends * Ends;
}

/** The light of a spot, and how much it hides. At: from the middle, 1 is half its height. Which: 0 to 3 a symbol, from 4 words. Tall: how far its flames reach. Wide: how many half heights it reaches to the side, 1 for a symbol. Burns: 0 to 1, how much this spot burns. Glows: the glow that reaches it from strokes further away, 0 for a symbol. Fresh: 1 where the pen writes just now, and less and less behind it. */
vec4 FireSymbol(vec2 At, int Which, float Tall, float Wide, float Burns, float Glows, float Fresh, float Time)
{
	float Own = float(Which) * .37;
	if (Burns + Glows <= 0.) return vec4(0., 0., 0., 0.);
	float Near = FireShape(At, Which);
	float Tongue = FireStep(.3, .72, FireNoise(vec2(At.x * .9 / (Tall + .2) + Own, At.y * .5 - Time * .31)));
	float Reach = .22 + .78 * Tongue;
	float Heat = 0.;
	int Steps = 14;
	for (int I = 0; I < Steps; I++) // what burns below here? Its flame has swayed on its way up
	{
		float K = (float(I) + .5) / float(Steps), Up = K * Tall;
		vec2 Foot = At - vec2(0., Up);
		float Sway = (FireNoise(vec2(Foot.x * .55 + Own, Foot.y * .7 - Time * .23)) - .5) * 1.5 + (FireNoise(vec2(At.x * 2.3, At.y * 1.9 - Time * .67 + Own)) - .5) * .7;
		float Away = FireShape(Foot + vec2(Sway * Up, 0.), Which);
		Heat = max(Heat, (1. - FireStep(-.012, .022, Away)) * saturate(1. - K / Reach));
	}
	Heat *= Burns;
	float Flicker = .86 + .28 * FireNoise(vec2(Own, Time * .43)), Line = (1. - FireStep(-.012, .018, Near)) * Burns;
	vec3 Light = FireColour(Heat * (.72 + .5 * FireNoise(vec2(At.x * 1.7 + Own, At.y * 1.4 - Time * .53)))) * 1.25;
	float Coals = FireNoise(vec2(At.x * 1.3 + Own, At.y * 1.3 - Time * .17)) * .6 + FireNoise(vec2(At.x * 3.7, At.y * 3.7 + Own - Time * .43)) * .4;
	Light = mix(Light, FireColour((.5 + .75 * FireStep(.3, .7, Coals)) * Burns) * 1.25, Line * .8); // the line itself stays, so that everybody can read it
	Light += vec3(2.6, 1.7, .8) * (Fresh * Line);
	Light += vec3(.4, .1, .015) * max(FireGlow(Near) * Burns, Glows);

	for (int L = 0; L < 2; L++) // sparks, in squares that rise
	{
		float Fine = 17. + 9. * float(L);
		vec2 Grid = vec2(At.x + .05 * sin(At.y * 5. + Time * .6283185), At.y - Time * (.16 + .07 * float(L))) * Fine, Cell = vec2(floor(Grid.x), floor(Grid.y));
		vec2 Chance = FireChance(Cell.x * 37. + Cell.y * 113. + float(L) * 71. + float(Which) * 19. + 5000.), Middle = Chance * .6 + .2;
		float Lives = max(FireStep(.62, .8, FireNoise(Cell * .1713 + Own)), Fresh), Below = 1. - FireStep(.02, .3, FireShape(At - vec2(0., .22), Which));
		Light += vec3(3., 1.25, .3) * (Burns * Lives * Below * (1. - FireStep(.03, .13, length(Grid - Cell - Middle))));
	}
	float Edge = 1. - FireStep(1.12, 1.38, max(abs(At.x) - Wide + 1., abs(At.y))); // the glow is gone before the square ends
	return vec4(Light * (Flicker * Edge), saturate(max(Heat * 1.3, Line)) * .85 * Edge);
}

// ---- The heart on the playa ----
/** How far a spot is from the outline of a heart, less than 0 inside. Its tip is at 0, and it is .75 + sqrt(2) / 4 long. By Inigo Quilez, https://iquilezles.org/articles/distfunctions2d (MIT). */
float FireHeart(vec2 P)
{
	P.x = abs(P.x);
	if (P.y + P.x > 1.) return length(P - vec2(.25, .75)) - .35355339;
	vec2 A = P - vec2(0., 1.);
	float K = .5 * max(P.x + P.y, 0.);
	vec2 B = P - vec2(K, K);
	return sqrt(min(dot(A, A), dot(B, B))) * (P.x > P.y ? 1. : -1.);
}

/** From a spot on the plain to the middle of the wall of the heart, in metres. At: x and z from the middle of the heart. Size: from fire.ts, how large one unit of the heart is. */
float FireWall(vec2 At, float Size)
{
	return abs(FireHeart(vec2(At.x / Size, .5517767 - At.y / Size))) * Size;
}

/** How far above the heart and how far beside its wall there can be flames, in metres. */
const float FireTop = 9.5, FireAside = 2.4;

/** How dense and how hot the fire is at a place, from the middle of the heart on the ground. */
vec2 FireAt(vec3 At, float Size, float High, float Time)
{
	vec2 Slow = vec2(At.x * .047, At.z * .047);
	float Gust = FireNoise(Slow + vec2(Time * .03, .4)), Tongue = FireNoise(vec2(At.x * .13 + At.z * .05, At.y * .035 - Time * .27)) * .5 + FireNoise(vec2(At.z * .13 - At.x * .05 + .5, At.y * .035 - Time * .31)) * .5;
	float Reach = High + 1. + 9. * saturate(Tongue * 1.5 - .48 + (Gust - .5) * .6), Up = At.y / Reach;
	if (Up >= 1.) return vec2(0., 0.);
	float Bend = max(At.y - .8, 0.) * .42;
	vec2 Sway = vec2(FireNoise(vec2(At.z * .06, At.y * .07 - Time * .37)) - .5, FireNoise(vec2(At.x * .06 + .3, At.y * .07 - Time * .41)) - .5) * Bend;
	float Wide = mix(.85, .12, FireStep(.2, 1., Up)), Away = FireWall(At.xz + Sway, Size);
	float Fine = FireNoise(vec2(At.x * .31 + At.z * .11, At.y * .16 - Time * .79)) + FireNoise(vec2(At.z * .33 - At.x * .09, At.y * .17 - Time * .71)) - 1.;
	float Body = saturate((Wide - Away) / .55 + Fine * 2.6);
	return vec2(Body * (1. - Up * Up), saturate(.92 - .72 * Up + Fine * .7) * FireStep(0., .3, Body));
}

/** Half the width of the box that all the fire is in. It is FireTop higher than the heart. */
float FireHalf(float Size) { return Size * .5517767 + FireAside; }

/** After how many metres a look enters that box, and leaves it. */
vec2 FireBox(vec3 Eye, vec3 Way, float Size, float High)
{
	float Half = FireHalf(Size);
	vec3 Safe = vec3(abs(Way.x) < 1e-5 ? 1e-5 : Way.x, abs(Way.y) < 1e-5 ? 1e-5 : Way.y, abs(Way.z) < 1e-5 ? 1e-5 : Way.z);
	vec3 A = (vec3(-Half, 0., -Half) - Eye) / Safe, B = (vec3(Half, FireTop + High, Half) - Eye) / Safe;
	return vec2(max(max(min(A.x, B.x), min(A.y, B.y)), min(A.z, B.z)), min(min(max(A.x, B.x), max(A.y, B.y)), max(A.z, B.z)));
}

/** What the fire of the heart adds on the way of a look. Eye: from the middle of the heart on the ground. Far: how far it is to whatever stands there. Chance: 0 to 1, another one for each pixel. */
vec4 FireLook(vec3 Eye, vec3 Way, float Far, float Size, float High, float Time, float Chance)
{
	vec2 Within = FireBox(Eye, Way, Size, High);
	float From = max(Within.x, 0.), To = min(Within.y, Far);
	if (To <= From) return vec4(0., 0., 0., 0.);
	float Long = clamp((To - From) / 64., .1, .3); // short enough that the steps don't show as dots in thin flames
	vec3 Light = vec3(0., 0., 0.);
	float Through = 1., Along = From + Chance * Long;
	for (int I = 0; I < 72 && Along < To; I++)
	{
		vec3 At = Eye + Way * Along;
		float Empty = FireWall(At.xz, Size) - FireAside;
		Along += Long * max(floor(Empty / Long), 1.); // over the empty air in one go, by whole steps
		if (Empty > 0.) continue;
		vec2 Its = FireAt(At, Size, High, Time);
		if (Its.x <= 0.) continue;
		float Hides = 1. - exp(-Its.x * Long * .6);
		Light += FireColour(Its.y) * (Through * Hides);
		Through *= 1. - Hides;
		if (Through < .03) break;
	}
	return vec4(Light * 1.15, 1. - Through);
}

/** How bright the whole heart is, about 1. */
float FireFlicker(float Time) { return .8 + .4 * (FireNoise(vec2(.21, Time * .47)) * .6 + FireNoise(vec2(.68, Time * 1.13)) * .4); }

/** Where a spark of the heart is now, from its middle on the ground, and how bright. */
vec4 FireSpark(int Number, float Size, float High, float Time)
{
	vec2 Lot = FireChance(float(Number) + 17.);
	float Turns = 100. + floor(Lot.x * 60.), Clock = Time * Turns / 600. + Lot.y, Life = fract(Clock); // each lives for 4 to 6 seconds
	float Lap = Clock - Life - floor((Clock - Life) / Turns) * Turns;
	vec2 Where = FireChance(float(Number) * 3. + Lap * 29. + 211.), Kind = FireChance(float(Number) * 7. + Lap * 13. + 97.);
	float K = abs(Where.x * 2. - 1.), Side = Where.x < .5 ? -1. : 1., Turn = (K - .38) / .62 * 3.1415927 - .7853982;
	vec2 On = K < .38 ? vec2(K / .38 * .5, K / .38 * .5) : vec2(.25 + cos(Turn) * .35355339, .75 + sin(Turn) * .35355339);
	On = vec2(On.x * Side, .5517767 - On.y) * Size;
	float Up = High * .5 + Life * (9. + 16. * Kind.x), Drift = Life * Life * 5.;
	vec3 At = vec3(On.x + (Kind.y - .5) * 6. * Life + sin(Life * 9. + Kind.x * 6.) * Life + Drift, Up, On.y + (Where.y - .5) * 6. * Life + cos(Life * 8. + Kind.y * 6.) * Life);
	return vec4(At, FireStep(0., .06, Life) * (1. - FireStep(.45, 1., Life)) * (.4 + .6 * Where.y));
}`

export const WOOD_GLSL = `/** How far a plank is burnt, 0 to 1. Up: metres above the ground. Coarse, Fine: the page's noise. */
float WoodChar(float Up, float Coarse) { return saturate(.25 + Up * .2 + (Coarse - .5) * 1.8); }

/** Shade: how dark this plank is by itself. */
vec3 WoodPaint(float Shade, float Up, float Coarse, float Fine)
{
	return mix(vec3(.3, .165, .075) * (Shade * (.6 + .8 * Fine)), vec3(.014, .011, .01), WoodChar(Up, Coarse) * .92);
}

/** The glow of the embers, in the page's units of light. Flicker: about 1. */
vec3 WoodGlow(float Up, float Coarse, float Fine, float Flicker)
{
	float Crack = 1. - saturate(abs(Fine - .5) * 14.), Hot = saturate((Coarse - .42) * 5.) * WoodChar(Up, Coarse);
	return vec3(2.6, .62, .07) * ((Crack * .9 + .12) * Hot * Flicker);
}`
