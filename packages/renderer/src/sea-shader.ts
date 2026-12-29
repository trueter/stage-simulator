// Made by tools/unreal/StageSimulator/glsl.ts from Shaders/Sea.ush of the Unreal app. Change it there and run that again.

export const SEA_GLSL = `float SeaStep(float From, float To, float V)
{
	float K = saturate((V - From) / (To - From));
	return K * K * (3. - 2. * K);
}

/** How many metres a spot lies inside the beach of an island, below 0 in the sea. Isle: x, z and radius. As landAt in packages/core/src/island.ts. */
float SeaLand(vec2 At, vec3 Isle)
{
	vec2 Off = At - Isle.xy;
	float A = atan(Off.y, Off.x + .00001);
	return Isle.z * (1. + .05 * sin(A * 3. + .7) + .035 * sin(A * 5. + 2.1) + .015 * sin(A * 11. + .4)) - length(Off);
}

/** The noise lies along the axes and repeats, so every layer of the waves is turned by another angle. Turn: its cosine and sine, times how often it repeats in a metre. */
vec2 SeaTurned(vec2 At, vec2 Turn) { return vec2(At.x * Turn.x - At.y * Turn.y, At.x * Turn.y + At.y * Turn.x); }

/** Which way the water faces. Away: metres to the eye. */
vec3 SeaWaves(sampler2D Noise, vec2 At, float Seconds, float Away)
{
	vec2 Swell = SeaTurned(At, vec2(.0193, .0083)) + vec2(Seconds * .006, Seconds * -.004), Wave = SeaTurned(At, vec2(.0541, -.0629)) + vec2(Seconds * -.013, Seconds * .01), Ripple = SeaTurned(At, vec2(.0997, .2935)) + vec2(Seconds * .035, Seconds * .027);
	vec2 Fine = SeaTurned(At, vec2(-.4967, .4021)) + vec2(Seconds * -.04, Seconds * .05); // breaks the light of lamps into glitter
	float X = (texture2D(Noise, Swell).r - .5) * .3 + (texture2D(Noise, Wave).r - .5) * .34 + (texture2D(Noise, Ripple).r - .5) * .26;
	float Z = (texture2D(Noise, Swell + .37).r - .5) * .3 + (texture2D(Noise, Wave + .53).r - .5) * .34 + (texture2D(Noise, Ripple + .71).r - .5) * .26;
	float High = .85 / (1. + Away * .012), Close = .2 / (1. + Away * .035);
	return normalize(vec3(X * High + (texture2D(Noise, Fine).r - .5) * Close, 1., Z * High + (texture2D(Noise, Fine + .29).r - .5) * Close));
}

/** The colour of the plain, without what it mirrors. Grain: the painted sand. Land: from SeaLand. The fourth number says how much of this spot is water that mirrors: 0 on the beach, and little in the foam. */
vec4 SeaPaint(sampler2D Noise, vec3 Grain, float Land, vec2 At, float Seconds, float Away)
{
	float N1 = texture2D(Noise, At * .043).r, N2 = texture2D(Noise, At * .37 + vec2(Seconds * .012, Seconds * .009)).r, N3 = texture2D(Noise, At * .93 - vec2(Seconds * .017, Seconds * .006)).r;
	float Edge = Land + .55 * sin(Seconds * .55 + N1 * 7.) + (N2 - .5) * .5; // the water comes and goes
	float Water = 1. - SeaStep(-.12, .12, Edge);
	vec3 Dry = mix(Grain * vec3(1.8, 1.72, 1.5), vec3(.6, .45, .27), SeaStep(7., 34., Away)) * (.84 + .32 * N1);
	vec3 Beach = Dry * mix(.5, 1., SeaStep(.3, 2.2, Edge));
	float Deep = max(-Edge, 0.);
	vec3 Sea = mix(vec3(.3, .43, .34), vec3(.03, .3, .31), SeaStep(0., 5., Deep + N1 * 2.));
	Sea = mix(Sea, vec3(.006, .06, .1), SeaStep(4., 34., Deep + N1 * 8.));
	float Lace = SeaStep(.42, .7, N2 * .55 + N3 * .5);
	float Rolls = Edge + 4.2 + 1.6 * sin(Seconds * .32 + N1 * 9.); // a low wave that breaks further out
	float Foam = saturate(exp(Edge * 1.5) * (.35 + .9 * Lace) + exp(Rolls * Rolls * -2.4) * Lace * .75);
	Sea = mix(Sea, vec3(.8, .84, .84), Foam * Water);
	return vec4(mix(Beach, Sea, Water), Water * (1. - .85 * Foam));
}

/** How much of what is above the water it mirrors. Way: from the eye to the spot. */
float SeaMirrors(vec3 Way, vec3 Faces) { return .02 + .7 * pow(1. - saturate(-dot(Way, Faces)), 5.); }

/** Where the mirrored look goes, never below the horizon. */
vec3 SeaBounce(vec3 Way, vec3 Faces)
{
	vec3 Up = reflect(Way, Faces);
	return normalize(vec3(Up.x, abs(Up.y) + .004, Up.z));
}

/** The sky in a direction, without clouds: SkyAir in Sky.ush. Then sun or moon, whichever shines: the way to it, and its light. */
vec3 SeaSky(vec3 Way, vec3 Zenith, vec3 Near, vec3 Far, vec3 SunWay, vec3 KeyWay, vec3 Key)
{
	float Towards = saturate(dot(normalize(Way.xz + .00001), normalize(SunWay.xz + .00001)) * .5 + .5);
	vec3 Air = mix(mix(Far, Near, pow(Towards, 2.2)), Zenith, 1. - exp(max(Way.y, 0.) * -4.2));
	float Shines = max(dot(Way, KeyWay), 0.);
	return Air + Key * (pow(Shines, 380.) * 5. + pow(Shines, 40.) * .16);
}

/** The lights of one part of the stage in the water. Way: from SeaBounce. */
vec3 SeaGlint(vec3 At, vec3 Way, vec3 Lamp, vec3 Light)
{
	vec3 To = Lamp - At;
	float Far2 = dot(To, To), Meets = max(dot(To, Way) / sqrt(Far2 + .01), 0.);
	return Light * ((pow(Meets, 60.) * .05 + pow(Meets, 700.) * .4) * 14. / (14. + sqrt(Far2)));
}

/** A soft spot of light that is blurred. At: from its middle. Half: how far it reaches. Blur: by how much the waves widen it, and so darken it. */
float SeaSpot(vec2 At, vec2 Half, vec2 Blur)
{
	float X = Half.x * Half.x + Blur.x * Blur.x, Y = Half.y * Half.y + Blur.y * Blur.y;
	return Half.x * Half.y / sqrt(X * Y) * exp(-.5 * (At.x * At.x / X + At.y * At.y / Y));
}

/** What burns in the sky, in the water: a symbol, or a line of words. Way: from SeaBounce. Its: the way to its middle, and half its height one metre away. Wide: how many half heights it reaches to the side. Burns: how bright it is. Small waves, which nobody can see one by one, pull it out into a long glow, and the others break it into glitter. */
vec3 SeaFire(vec3 Way, vec4 Its, float Wide, float Burns)
{
	float Ahead = dot(Way, Its.xyz);
	if (Burns <= 0. || Ahead <= .05) return vec3(0., 0., 0.);
	vec3 Aside = normalize(cross(Its.xyz, vec3(0., 1., 0.))), Up = cross(Aside, Its.xyz);
	vec2 At = vec2(dot(Way, Aside), dot(Way, Up)) / Ahead, Half = vec2(Wide, 1.) * (Its.w * .7);
	float Gaps = .7 + .3 * sin(At.x / Its.w * 5.3) * sin(At.x / Its.w * 2.1 + 1.); // between letters it is darker
	return (vec3(2.6, 1.1, .25) * (SeaSpot(At, Half, vec2(.02, .06)) * Gaps) + vec3(1.4, .42, .06) * SeaSpot(At, Half, vec2(.09, .24))) * Burns;
}`
