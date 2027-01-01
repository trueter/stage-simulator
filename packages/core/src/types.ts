import type { BufferGeometry, Matrix4, Vector3 } from 'three'
import type { Kit } from './kit.ts'
import type { FlightPlan } from './flight.ts'
import type { Opening } from './opening.ts'
import type { Sky } from './sky.ts'

/** A number that can be changed on the page: key, label, value, lowest, highest, step, where the value comes from. */
export type Size = [key: string, label: string, value: number, min: number, max: number, step: number, source: string]
export type Sizes = Record<string, number>
export type Point2 = [number, number]
export type Point3 = [number, number, number]

/**
 * A light zone: the light of all its fixtures reaches the stage as one colour. A stage has at most eight,
 * because the light is worked out per corner of every surface with eight strengths.
 */
export interface Zone {
  id: string;
  /** Many small lights close to a wall: keep the pieces short, so their light stays detailed. */
  fine?: boolean;
  /** How much the zone adds to the light that fills the whole room, 0 to 1. */
  ambient?: number;
  /** How much of the zone the mirror balls throw back, 0 to 1. */
  mirror?: number;
  /** The dust in the air takes the colour of this zone. */
  dust?: boolean;
  /** Does the zone glow in the haze? 'split' gives it one glow on the left and one on the right. */
  haze?: boolean | 'split';
}

/** What a light is part of. Programs choose colours by role; a role they do not know gets their general colours. */
export type Role =
  | 'garland' | 'pole' | 'edge' | 'figure' | 'tree' | 'flower' | 'cloud' | 'ornament' | 'umbrella' | 'neon'
  | 'uplight' | 'under' | 'fill' | 'outline' | 'laser'
  /** Flags on a line, a black light, a moving head, a drum. */
  | 'flag' | 'uv' | 'head' | 'drum' | (string & {})

export interface Fixture {
  id: string;
  label: string;
  group: string;
  role: Role;
  zone: string;
  /** 'machine' gives no light but has an address, such as a smoke machine or a fan. */
  kind: 'line' | 'point' | 'sign' | 'laser' | 'machine';
  pts: Vector3[];
  /** Position in the unfolded front layout, in metres. Used by the line drawing. */
  flat: Point2[];
  color: number;
  color2: number;
  closed?: boolean;
  /** A second path that shows the same pixels, such as the back of a sign that is lit on both sides. */
  copy?: Vector3[];
  /** The line bends at its points instead of running through them in a curve. */
  corners?: boolean;
  /** Pixels per metre, or a fixed number of pixels. */
  density?: number;
  count?: number;
  /** Fixtures with the same run are one physical strip and stay in sequence in the patch. */
  run?: string;
  /** Has a universe to itself. */
  own?: boolean;
  /** Patched after all other strips. */
  last?: boolean;
  /** Channels kept free in front of it. */
  reserve?: number;
  /** What the light list and the page say it is, when the usual words do not fit. */
  note?: string;
  /** How much light it throws on its surroundings, compared with what is usual for its role: 1. Fairy lights give less than a neon tube. */
  strength?: number;
  /** For a strip that lies on something: the direction it looks in, away from what it lies on. */
  facing?: Vector3;
  /** Number of turns round a leg. */
  wrap?: number;
  size?: number;
  spiral?: { turns: number; r: number; inv: Matrix4; centre: Vector3 };
  /** Part of a round sign whose light runs in a circle: which part, and the circle. */
  sign?: { part: number; centre: Vector3; R: number };
  paths?: Vector3[][];
  flatPaths?: Point2[][];
  /** Place in a set of figures inside one another, 0 for the innermost. */
  nest?: number;
  /** Anything the stage's own programs want to know about it. */
  data?: Record<string, any>;
  /** How the glowing tube is drawn on the page. */
  tube?: { radius?: number; step?: number; stub?: boolean; /** Single dots, as on fairy lights, instead of an even line. */ dots?: boolean };

  /**
   * What its channels do, in the order of its manual, such as ['smoke', 'fan']. Channels after the last one named are kept free: what they do is not decided or not known.
   * Without it, three channels are red, green and blue, and nothing is said about any other number. A strip always has these three for every pixel.
   */
  uses?: string[];

  // Filled in by the patch
  len: number;
  /** Pixels: 1 for a single light, 0 for a machine. */
  px: number;
  channels: number;
  universe: number;
  address: number;
  lastUniverse: number;
  // Filled in by the pixel map
  first?: number;
}

export interface Mesh {
  name: string;
  group: string;
  mat: string;
  geo: BufferGeometry;
  /** Glows with the first pixel of this fixture. */
  fixture?: string;
  /** With a fixture: which of its pixels each corner of the shape glows with, such as the one above each flag on a line. */
  pixels?: ArrayLike<number>;
  /** A surface for projection mapping, by its name in the stage's atlas. */
  surface?: string;
  /** In the exported model only, not on the page. */
  exportOnly?: boolean;
  /** On the page only, not in the exported model, such as a beam of light in the haze. */
  pageOnly?: boolean;
  /** On the page, drawn with another material or shape. */
  draw?: { material?: string; shape?: BufferGeometry };
  /** So thin that light from behind shows as well: leaves, flags. */
  thin?: boolean;
  /** Lit as one piece instead of corner by corner. */
  flatLight?: boolean;
  /** Laser beams end on it. */
  roof?: boolean;
  /** People can walk on it or through it. */
  walkable?: boolean;
  /** A cloud made of round puffs: x, y, z and radius of each, seen from the centre. */
  puffs?: { centre: Vector3; balls: [number, number, number, number][] };
}

/** A simple block that shades the sky and stops laser beams. */
/** group: the part of the stage that it belongs to, if a theme can do without it. */
export interface Block { group?: string; m: Matrix4; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; inv?: number[] }
export interface MirrorBall { c: Vector3; r: number; group: string; spots?: boolean }

export interface View {
  at: Point3;
  look: Point3;
  /** Width of the lens in degrees. */
  fov: number;
  /** High above the whole site: streets and a marker instead of sky and hills. */
  aerial?: boolean;
  /** Groups that are hidden in this view. */
  hide?: string[];
  /** On an upright screen, stand this many times further away. */
  pullBack?: number;
  /** At daytime, turn the clock to this hour. */
  hour?: number;
  /** For a view far from the stage: the camera stays near this place instead of near the stage. */
  home?: Point3;
}

export interface CrowdPlan {
  /** The most people at the busiest hour, with the People slider all the way up. Without it, 110. */
  max?: number;
  /** Areas where people dance: how many, the least distance between them, and the area in metres. onRoute: also where the demo flight passes at head height; they step aside for it. */
  areas: { count: number; gap: number; kind: 'floor' | 'far'; x: Point2; z: Point2; ok?: (x: number, z: number) => boolean; onRoute?: boolean }[];
  /** Area where small groups of friends stand together. */
  chat?: { count: number; x: Point2; z: Point2; ok?: (x: number, z: number) => boolean };
  /** Kept free for the crew, such as the DJ's own space. */
  staffOnly?: { x: Point2; z: Point2 };
  /** What people face. */
  focus: Point2;
  /** Places [x, z] that stay free of standing people, such as the cameras of the views. */
  keepClear?: Point2[];
}

export interface Program {
  name: string;
  /** Colour of one pixel: writes red, green and blue (0 to 1) into o. t is the time in seconds. */
  f(p: any, t: number, o: number[]): void;
  /** Patterns for spirals, for strips wound round poles, and for each part of a round sign. */
  spirals?: string;
  poles?: string;
  sign?: string[];
  /** Colours, strength and speed of the projection on the tent. */
  tent: [number, number, number];
  tentAt?(t: number, i: number): number[];
  proj: number;
  speed: number;
  /** Shows exactly these colours: no patterns on top. */
  plain?: boolean;
}

/** The only colours of a mood, each red, green and blue from 0 to 1: the main one, a second one beside it, and one for highlights. */
export type Colours = [main: number[], second: number[], light: number[]]
/** Colours that go together. They hold for a whole chapter of the music: one set for rest and breaks, one for playing on, one for the peak. */
export interface LiveMood { name: string; about: string; rest: Colours; play: Colours; peak: Colours }
/** What the music gives to a look. pulse: 1 on the beat and then falling, weaker while the kick is weak. swell: how full the middle and the treble are, 0 to 1. It changes over seconds, never at once. */
export interface Feel { pulse: number; swell: number }
/** What the laser does in a look. rate: how far its pattern moves in a beat, .25 being its usual speed. turn: degrees a beat. pulse: how much of its light comes and goes with the beat, 0 to 1. */
export interface LiveLaser { pattern: string; beams: number; spread: number; tilt: number; rate: number; bright: number; turn?: number; pulse?: number }
/** One picture of the whole stage for playing live: lights, tent and laser together. */
export interface LiveLook {
  name: string;
  /** What somebody sees when it shows: where to look, what moves there, and in how many beats. */
  about: string;
  /** How much of each of the three colours one pixel gets, written into o. It doesn't know the colours, so nothing in it can change them. beat: beats since the beginning, with their fractions. */
  f(p: any, beat: number, feel: Feel, o: number[]): void;
  /** How strong the video on the tent is. */
  tent: number;
  /** Without it the laser is dark. Its colour is the second one. */
  laser?: LiveLaser;
  /** Its own colours, in place of those of the mood. */
  colours?: Colours;
}
/** One step of energy that somebody picks while playing live. The first of its looks comes first. */
export interface LiveLevel { name: string; /** What it is for, in a few words. */ about: string; looks: LiveLook[] }
/** Something that comes once, on top of what shows: adds to how much of each colour a pixel gets. age: beats since it began. */
export interface Accent { name: string; about: string; beats: number; f(p: any, age: number, o: number[]): void; /** How much of the look a pixel keeps while the accent plays, 0 to 1. Without it, all of it. */ rest?(p: any): number }
/** How strong the bass, the middle and the treble of the music are right now, each 0 to 1 between its quiet and its loud moments. */
export interface Sound { bass: number; mid: number; high: number }
/** What can be played live on a stage. */
export interface LivePlan {
  /** From the calmest to the strongest: rest, groove, lift and peak. Music that somebody listens to picks from these four. */
  levels: LiveLevel[];
  /** Named moments of the night, each on one of the levels, counted from 0. The first one also comes with a break in the music. */
  moments: { name: string; about: string; look: LiveLook; /** Others, which take turns with it when the music brings the moment again. */ more?: LiveLook[]; level: number }[];
  moods: LiveMood[];
  /** Which lights wear the first, the second and the third colour of a mood, in a sentence. */
  wears: string;
  accents: Accent[];
  /** Before a drop everything gathers in one place: what is left of the light of a pixel, when it is done to the share k. */
  build(p: any, k: number): number;
  /** All that stays lit in the last bar before a drop, on a controller that has a pad for it: how much of the three colours a pixel gets, written into o. */
  last?(p: any, o: number[]): void;
  /** Light to work and walk by: always the same, and never dark. */
  safe: Program;
}

/** A word drawn as a shape: SVG parts 24 high and `wide` wide. What has no colour of its own is a line, 2 wide. */
export interface Letters { wide: number; svg: string }
/** What the whole stage can wear: other colours for the same lights, and others about between the people, see extras. Light data from outside keeps its own colours. */
export interface Theme {
  name: string;
  about: string;
  /** Turns a colour of a light program, 0 to 1 as on a screen, into one of the theme. Programs with `plain` keep theirs. Without it nothing changes. */
  paint?(o: number[]): void;
  /** The sets of colours for playing live, in place of those of the plan, with the same names in the same order. */
  moods?: LiveMood[];
  /** The colour of LASER_COLORS that the laser has until somebody picks another. Without it, the one it always has. */
  laser?: string;
  /** Where the stage stands with it, in place of its real site. */
  place?: Island;
  /** Show dancers on small round podiums: x, the height of the podium and z. At most DANCERS. */
  dancers?: Point3[];
  /** Other carpets and cloth for the seats, by the material that they have without a theme. */
  textiles?: Record<string, Textile>;
  /** Groups of the stage that are not there with it. Their lights are dark in the picture. The light list and the light data stay as they are. */
  without?: string[];
  /** How its button is written. Without it, by its name. */
  letters?: Letters;
}

/** The picture of a carpet from above, or of the cloth round a seat. pixels: red, green and blue, each 0 to 255, in rows from the back to the front as the audience sees it. The Unreal app needs both sides to be powers of two. */
export interface Textile { wide: number; high: number; pixels(): Uint8Array }

/** An island in the sea. Sun, moon and clock stay those of the site, so every hour and the demo mean the same. */
export interface Island {
  /** Islands and sandbanks as x, z and radius in metres, at most ISLES. The first one is that of the stage, and people come and go over its beach. */
  isles: [x: number, z: number, radius: number][];
  /** Palm trees: x, z, height, and which way they lean (radians). */
  palms?: [x: number, z: number, height: number, leans: number][];
  /** Cherry trees in blossom: x, z, height, and how far their crown reaches from the trunk. */
  cherries?: [x: number, z: number, height: number, reach: number][];
  /** Red gates of a shrine: x, z, height, and how far they are turned (radians). They may stand in the water. */
  gates?: [x: number, z: number, height: number, turned: number][];
  /** Lanterns that shine by themselves: of stone, two of red paper on a pole, or small ones that float on the sea. x, z, and how far they are turned. */
  lanterns?: Record<'stone' | 'paper' | 'floating', [x: number, z: number, turned: number][]>;
  /** Handmade things that stand and hang on it. */
  crafts?: Crafts;
  /** The sky and what stands on the horizon. */
  site: Pick<Site, 'skyline' | 'tones' | 'green' | 'snow'>;
  /** What a view from high above the whole site shows instead. */
  high: View;
}

/** Handmade things from Isan and the north of Thailand, see crafts.ts. In metres, turned in radians. */
export interface Crafts {
  /** Round chairs: x, floor, z, which way somebody in it looks (0 is towards the audience), and whether they have a blue ikat throw or are woven from black and natural reed. */
  chairs?: [x: number, floor: number, z: number, turned: number, cloth: 'ikat' | 'reed'][];
  /** Winnowing baskets that hang as a cloud below a grid of bamboo on four poles. */
  baskets?: { at: [x: number, z: number]; turned: number; size: [wide: number, deep: number]; high: number; count: number }[];
  /** Paper lanterns with a tail, which shine: x, the height where the string ends, and z. */
  lanterns?: Point3[];
  /** Domes woven from bamboo with a bulb inside: x, the middle, z, how wide it is from there to the rim, and the height where the string ends. */
  lamps?: [x: number, y: number, z: number, radius: number, hook: number][];
  /** Bamboo poles: x, height, z. */
  posts?: Point3[];
  /** Paper lanterns that fly up one after the other, see RISE. Between two distances from the middle of the island. */
  sky?: { count: number; from: number; to: number };
  /** Lights of a temple fair, made of coloured tubes that come and go in turn. at: x, the middle of a wheel or the foot of a fan or a row, z. size: from there to its edge. turned: which way it looks, 0 towards the audience. */
  fair?: { kind: 'wheel' | 'flower' | 'fan' | 'row'; at: Point3; size: number; turned: number }[];
  /** A small shop that is always open: x, z, and which way it looks. */
  shop?: [x: number, z: number, turned: number];
  /** What stands on the tables. Towers of beer with a tap: x, height of the table, z and where the tap points. Full glasses. Plastic boxes with a roll of pink paper inside, as in every simple restaurant: x, height, z, turned and colour. */
  table?: { towers: [x: number, y: number, z: number, turned: number][]; glasses: Point3[]; tissues: [x: number, y: number, z: number, turned: number, colour: 'pink' | 'blue' | 'green'][] };
  /** Long-tail boats: where the keel touches the sand, x and z, which way the bow points, and the colour. */
  boats?: [x: number, z: number, turned: number, hue: 'blue' | 'red' | 'green'][];
  /** Huts with a thatched roof and two mats for a massage: x, z, and which way the sign looks. */
  huts?: Point3[];
  /** Barbecues made of half an oil drum: x, z, turned. The cook stands behind. */
  grills?: Point3[];
  /** A cart full of durians: x, z, and which way its sign looks. */
  cart?: Point3;
  /** Street dogs that sleep: x, height of the ground, z, turned, their coat, and whether they lie stretched out or rolled up. */
  dogs?: [x: number, y: number, z: number, turned: number, coat: 'sand' | 'black' | 'white' | 'brown', lies: 'side' | 'curled'][];
  /** A yadom, the green pot with herbs to smell at, much too big: x, z, which way its label looks, and its height. */
  inhaler?: [x: number, z: number, turned: number, high: number];
}

/**
 * What a key of a controller does. The same for the simulator and for MadMapper, which has to be set up to match.
 * blackout: dark while it is held, whatever else changes meanwhile. Letting go shows the newest state.
 * look, moment and safe: begin when pressed and stay. colours: whatever look runs wears them from then on. start: the first look in the first colours of the list, for the beginning of the night. accent: once, and ends by itself. tap: one beat.
 */
export type DeskKey = { does: 'blackout' | 'start' | 'safe' | 'tap' | /** While it is held, only what the plan's `last` says is lit. Letting go is the drop. */ 'last' } | { does: 'look'; level: number; look: number } | { does: 'moment'; moment: number; /** Which of its further looks, from 1. */ look?: number } | { does: 'colours'; mood: number; /** The colours that the mood has for this part of the music. */ of: 'rest' | 'play' | 'peak'; /** The colour of its lamp, a number from Akai's list. */ lamp: number } | { does: 'accent'; accent: number }
/** What a fader does. lights: how bright the lights of these groups and roles are; a role counts before a group. movement: how much the looks move, from their still glow to all of it. master: how bright everything is; at zero it is a blackout that stays. */
export type DeskFader = { name: string } & ({ does: 'lights'; groups?: string[]; roles?: Role[] } | { does: 'movement' | 'master' })
/** What every pad and fader of a controller does, by the numbers that it sends: notes and controllers (CC). */
export interface Desk { keys: Record<number, DeskKey>; faders: Record<number, DeskFader> }

export interface Show {
  programs: Program[];
  /** What somebody can choose from. The first one is the stage as it is. */
  themes?: Theme[];
  /** Without it the stage has no Play live. */
  live?: LivePlan;
  /** What an Akai APC mini mk2 does. Needs `live`, whose looks and accents its pads start. */
  desk?: Desk;
  /** The demo: a camera flight through one whole day. */
  flight?(sky: Sky): FlightPlan;
  /** How the page and the app begin. Without it the finished picture is there at once. */
  opening?: Opening;
}

/** What a stage's build() hands back about itself. Everything is optional. */
export interface Built {
  /** The middle of the light, for programs that spread outwards. Default: 3 m above the origin. */
  focus?: Vector3;
  /** Triangles that keep out the light of the sky, such as a tent roof. */
  shades?: Vector3[][];
  /** Anything the stage's drawing, crowd or tools want to know. */
  plan?: any;
}

/** Names for the kinds of lights that have patterns of their own. */
export interface Words { spirals: string; poles: string; both: string; sign: string; signParts: string[] }

// ---- The measured drawing for the builder ----
export type DrawingSheet = 'plan' | 'front' | 'side' | '3d'
/** A heading, [letter, part], or a measurement: code, name, how sure we are, why, and per sheet from where to where and how far to move the line aside. Then a number to show in place of the measured one, and one that another source gives. */
export type DrawingRow = [code: string, name: string, kind?: 'given' | 'est' | 'clash', why?: string, at?: Partial<Record<DrawingSheet, [from: Vector3, to: Vector3, aside: Vector3]>>, fixed?: number, other?: number | string]
/** Side: -1 left, 1 right, 0 both. The side view leaves out the left. */
export interface DrawingSolid { geo: BufferGeometry; tone: string; side?: number; width?: number }
export interface DrawingLine { points: number[]; width: number; color: number; dash?: number }
export interface Drawing {
  date: string;
  measure(stage: Stage, sizes: Sizes): DrawingRow[];
  /** Codes of the measurements to check first. */
  first: string[];
  /** Fill colours by name. */
  tones: Record<string, number>;
  /** Which of the stage's parts to draw, by name, and in which tone. 'whole' keeps parts left of the middle in the side view. */
  parts: [name: RegExp, tone: string, whole?: 'whole'][];
  solids?(stage: Stage, sizes: Sizes): DrawingSolid[];
  lines?(stage: Stage, sizes: Sizes): DrawingLine[];
  /** Words written on a sheet. */
  names: Partial<Record<DrawingSheet, [text: string, x: number, y: number, z: number][]>>;
  /** What each sheet shows at first: left, right, bottom, top in metres. The list shows the plan beside it. */
  box: Record<DrawingSheet, number[]>;
}

export interface StageDefinition<P = any> {
  id: string;
  title: string;
  /** Name on the marker in the view from high up. */
  marker?: string;
  sizes: Size[];
  /** Light zones, at most eight. */
  zones: Zone[];
  /** Colour of every material, for the exported files and for materials without a look of their own. */
  paint?: Record<string, number>;
  /** Pixels per metre for lines that do not say. */
  pixelsPerMetre?: number | ((sizes: Sizes) => number);
  build(kit: Kit, sizes: Sizes): Built | void;
  views?: Record<string, View>;
  /** Names of the views on the keys 1 to 9, on the page and in the Unreal app. The first is also on 0. */
  viewKeys?: string[];
  /** Where each mapping surface sits in the shared texture (left, bottom, width, height, 0 to 1) and its colour in the guide. */
  atlas?: Record<string, { at: [number, number, number, number]; color: string }>;
  /** Shows the laser controls. The laser itself is placed with kit.laser(). */
  laser?: boolean;
  crowd?(stage: Stage<P>): CrowdPlan;
  /** How Show and hide sorts the parts of the stage, on the page and in the Unreal app: the name of each group and the parts in it, in this order. A part that is in none of them comes last, under Other. */
  partGroups?: Record<string, string[]>;
  show?: Show;
  /** The measured drawing for the builder. */
  drawing?: Drawing;
  /** What the page calls this stage's lights that have patterns along the wire, and the parts of its round sign. */
  words?: Partial<Words>;
  /** Names under which the page keeps changed sizes and corrections in the browser. */
  storage?: { sizes?: string; fixes?: string };
}

/** A stage that has been built with a set of sizes. */
export interface Stage<P = any> {
  def: StageDefinition<P>;
  sizes: Sizes;
  meshes: Mesh[];
  fixtures: Fixture[];
  universes: number;
  zones: Zone[];
  focus: Vector3;
  shades: Vector3[][];
  blocks: Block[];
  lamps: Vector3[];
  balls: MirrorBall[];
  laser: Vector3 | null;
  plan: P;
}

/** A line of the skyline: how hazy it is (0 to 1), and its outline as [compass degrees, degrees above the horizon]. */
export type Range = [haze: number, outline: Point2[]]

/** Height of the sun in degrees; the sky above, the horizon towards the sun and away from it, and the sun, as on a screen (0xrrggbb); strength of sun and sky, and the exposure. */
export type SkyTone = [height: number, zenith: number, near: number, far: number, sun: number, sunStrength: number, skyStrength: number, exposure: number]

export interface Site {
  latitude: number;
  longitude: number;
  /** The sun on the days of the event. sunOn() works these three out from a date. */
  declination: number;
  /** Clock time at which the sun stands highest. */
  solarNoon: number;
  /** Sidereal time in Greenwich at 02:00 on the site's clock, in hours. */
  sidereal: number;
  /** By request: the morning sun climbs more steeply than in reality, from the point where it clears the skyline. */
  steepSunrise?: boolean;
  /** Mountains, far to near. morningSun(height) is the compass direction of the sun when it reaches that height in the morning. */
  skyline?(morningSun: (height: number) => number): Range[];
  streets?: {
    /** Width, then north and east of every point, in metres from the site's origin. */
    lines: number[][];
    /** Middle of the wide picture, metres north and east. */
    centre: Point2;
  };
  /** Colours of the sky by the height of the sun, in place of the usual ones. */
  tones?: SkyTone[];
  /** Something green grows on the mountains, 0 to 1. */
  green?: number;
  /** From this height on there is snow on them, in degrees above the horizon. Without it there is none. */
  snow?: number;
  /** Clock time at which the page and the app open. Default: OPENS in sky.ts, dusk at Why Not. */
  opens?: number;
  /** Dry grass on the plain. */
  grass?: boolean;
}

export interface Placement {
  stage: StageDefinition;
  /** Metres north and east of the site's origin. */
  at: Point2;
  /** Compass direction from the stage towards the audience, in degrees: 90 is east. */
  heading: number;
}

export interface EventDefinition {
  id: string;
  title: string;
  site: Site;
  stages: Placement[];
}

export const defineStage = <P = any>(stage: StageDefinition<P>) => stage
export const defineEvent = (event: EventDefinition) => event
