// Made by tools/unreal/StageSimulator/glsl.ts from Shaders/Animals.ush of the Unreal app. Change it there and run that again.

export const ANIMALS_GLSL = `vec4 AnimalCell(sampler2D Table, float Row, int Cell) { return texelFetch(Table, ivec2(Cell, int(Row + .5)), 0); }

vec2 AnimalTurn(vec2 V, float Angle) { return vec2(V.x * cos(Angle) - V.y * sin(Angle), V.x * sin(Angle) + V.y * cos(Angle)); }

/** A corner of the body, and the direction that it faces. */
struct FAnimalCorner
{
	vec3 At;
	vec3 Faces;
};

/** Round a joint: X lifts what is ahead of it, Y turns, Z tilts to the side. */
FAnimalCorner AnimalBend(FAnimalCorner C, vec3 Joint, float X, float Y, float Z)
{
	C.At -= Joint;
	C.At.xz = AnimalTurn(C.At.xz, -Y);
	C.At.yz = AnimalTurn(C.At.yz, X);
	C.At.xy = AnimalTurn(C.At.xy, Z);
	C.At += Joint;
	C.Faces.xz = AnimalTurn(C.Faces.xz, -Y);
	C.Faces.yz = AnimalTurn(C.Faces.yz, X);
	C.Faces.xy = AnimalTurn(C.Faces.xy, Z);
	return C;
}

/** What the trunk does. Everything but the feet goes with it. */
FAnimalCorner AnimalTrunk(FAnimalCorner C, vec4 Trunk)
{
	C.At.y = .2 + (C.At.y - .2) * (1. + Trunk.w);
	C.At.z *= 1. - Trunk.w * .5;
	C = AnimalBend(C, vec3(0., .2, .17), Trunk.x, 0., Trunk.y);
	C.At.y += Trunk.z;
	return C;
}

/** A place on the way that the rainbow takes, from 0 at the animal to 7, and how high above the ground it is. */
vec3 AnimalPast(sampler2D Table, float Row, int Which)
{
	vec4 Two = AnimalCell(Table, Row, (Which < 4 ? 11 : 12) + Which / 2);
	vec4 High = AnimalCell(Table, Row, 16 + Which / 4);
	vec2 Pair = Which % 4 < 2 ? High.xy : High.zw, Place = Which % 2 == 0 ? Two.xy : Two.zw;
	return vec3(Place.x, Which % 2 == 0 ? Pair.x : Pair.y, Place.y);
}

/** Part: the bone, what it is made of, how much of its own LEDs' light it gets, and how far along it is. By the numbers of animals.ts. */
FAnimalCorner AnimalBody(sampler2D Table, float Row, vec3 At, vec3 Faces, vec4 Part)
{
	int Bone = int(Part.x + .5);
	vec4 Trunk = AnimalCell(Table, Row, 0), Head = AnimalCell(Table, Row, 1), Ends = AnimalCell(Table, Row, 5), Here = AnimalCell(Table, Row, 13);
	float Ground = Here.w > 0. ? .015 : -50., High = AnimalCell(Table, Row, 7).w, Flies = AnimalCell(Table, Row, 8).w; // nobody: far below it
	FAnimalCorner C;
	C.At = At;
	C.Faces = Faces;

	if (Bone == 9) // the rainbow. Its shape is 1 long, and lies along the way that the animal has come. Part.z: the number of the block, which hop in turns
	{
		float Along = At.z * 7.;
		int I = min(int(Along), 6);
		float K = Along - float(I);
		vec3 One = AnimalPast(Table, Row, I), Two = AnimalPast(Table, Row, I + 1), Place = mix(One, Two, K);
		vec3 Way = mix(Two - AnimalPast(Table, Row, max(I - 1, 0)), AnimalPast(Table, Row, min(I + 2, 7)) - One, K) + vec3(0., 0., 1e-5);
		float Level = length(Way.xz), Long = length(Way);
		vec2 Ahead = Way.xz / Level;
		vec3 Back = Way / Long, Up = vec3(-Ahead.x * Way.y, Level, -Ahead.y * Way.y) / Long, Beside = vec3(Ahead.y, 0., -Ahead.x); // the stripes stand across the way also where it goes up or down
		float Hops = (int(Part.z + .5) % 2 == 0 ? .02 : -.02) * AnimalCell(Table, Row, 6).w;
		C.At = Place + (Beside * At.x + Up * (At.y - .37 + Hops)) * Here.w + vec3(0., .37 * Here.w + Ground, 0.);
		C.Faces = Beside * Faces.x + Up * Faces.y + Back * Faces.z;
		return C;
	}

	if (Bone >= 2 && Bone <= 5) // a leg: from its joint in the trunk to where the foot is
	{
		vec4 Pair = AnimalCell(Table, Row, Bone < 4 ? 2 : 3);
		vec2 Foot = Bone % 2 == 0 ? Pair.xy : Pair.zw;
		vec3 Joint = vec3(Bone % 2 == 0 ? -.085 : .085, .24, Bone < 4 ? -.15 : .17);
		FAnimalCorner Top;
		Top.At = Joint;
		Top.Faces = Faces;
		Top = AnimalTrunk(Top, Trunk);
		FAnimalCorner Paw;
		Paw.At = vec3(Joint.x, Foot.y, Joint.z + Foot.x);
		Paw.Faces = Faces;
		vec3 End = Flies > .5 ? AnimalTrunk(Paw, Trunk).At : Paw.At;
		float Down = saturate(1. - At.y / Joint.y), Free = 1. - Down * (1. - saturate(Foot.y * 6. + Flies)); // a paw on the ground stays flat
		vec2 Leg = End.yz - Top.At.yz, Rests = mix(vec2(-1., 0.), Leg / max(length(Leg), .01), Free), Way = Rests / max(length(Rests), .01);
		vec2 Off = vec2(max(At.y - Joint.y, 0.), At.z - Joint.z); // beside the line from the joint to the foot
		C.At = mix(Top.At, End, Down) + vec3(At.x - Joint.x, 0., 0.);
		C.At.yz += vec2(-Way.x, -Way.y) * Off.x + vec2(Way.y, -Way.x) * Off.y;
		C.Faces.yz = vec2(-Way.x, -Way.y) * Faces.y + vec2(Way.y, -Way.x) * Faces.z;
	}
	else
	{
		if (Bone == 6) C = AnimalBend(C, vec3(-.06, .55, -.26), Head.w, 0., Ends.x);
		if (Bone == 7) C = AnimalBend(C, vec3(.06, .55, -.26), Head.w, 0., -Ends.y);
		if (Bone == 8) C = AnimalBend(C, vec3(0., .36, .22), -Ends.z, Ends.w * Part.w, 0.); // the end of a tail swings more than its root
		if (Bone == 1 || Bone == 6 || Bone == 7) C = AnimalBend(C, vec3(0., .38, -.2), Head.x, Head.y, Head.z);
		C = AnimalTrunk(C, Trunk);
	}
	C.At.xz = AnimalTurn(C.At.xz, -Here.z);
	C.Faces.xz = AnimalTurn(C.Faces.xz, -Here.z);
	C.At = C.At * Here.w + vec3(Here.x, Ground + High, Here.y);
	return C;
}

/** The colour of the fur, the cloth or the thing. */
vec3 AnimalPaint(sampler2D Table, float Row, float InStuff)
{
	int Stuff = int(InStuff + .5);
	if (Stuff == 5 || Stuff == 7) return vec3(.1, .1, .1); // an LED
	if (Stuff == 6) return vec3(.018, .018, .018); // something dark
	return AnimalCell(Table, Row, Stuff == 0 ? 8 : Stuff == 1 ? 6 : Stuff == 2 ? 7 : Stuff == 3 ? 9 : 10).xyz;
}

/** What an LED on an animal gives, in the page's light, and how the LEDs light the animal itself. */
vec3 AnimalLamp(sampler2D Table, float Row, vec4 Part)
{
	int Stuff = int(Part.y + .5), Stripe = int(Part.w + .5);
	vec3 Lamp = AnimalCell(Table, Row, 4).xyz;
	if (Stuff == 7) return Stripe == 0 ? vec3(1., .02, .02) : Stripe == 1 ? vec3(1., .22, 0.) : Stripe == 2 ? vec3(1., .72, .02) : Stripe == 3 ? vec3(.04, .8, .06) : Stripe == 4 ? vec3(0., .3, 1.) : Stripe == 5 ? vec3(.3, .06, 1.) // the rainbow
		: Stripe == 6 ? vec3(1., .015, .04) : Stripe == 7 ? vec3(.8, .74, .68) : Stripe == 8 ? vec3(.02, .06, 1.) // the flag of Thailand
		: vec3(1., .16, .3); // and cherry blossom
	if (Stuff == 5) return Lamp;
	return Lamp * Part.z * (AnimalPaint(Table, Row, Part.y) * .1 + .03);
}`
