// Everything agents can do with the stage. A tool that needs the app sends a question to Source/StageSimulator/StageControl.cpp.
import fs from 'node:fs'
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { aboutLight, channelsOf, channelText, findFixtures, readings, usesOf } from '@stage/core'
import type { Fixture } from '@stage/core'
import { CHASE, FLASHES, LASER_RANGES, LIGHT_RANGES, PATTERN_MODES, SIGN_MODES, TEMPO, TENT_RANGE } from '@stage/lights'
import * as z from 'zod/v4'
import { lightList } from '../bridge/light-list.ts'
import { NOTES } from '../../events/prayer-grove/stages/prayer-tree/drum-sound.ts'
import { arrival, ask, Closed, start } from './app.ts'
import { inputSays, lightOf, recordingInShort, recordingSays } from './input.ts'
import type { Input } from './input.ts'
import { cancel, restart } from './restart.ts'

const stage = async () => (await lightList('afrikaburn-2027', 'why-not')).built
type Built = Awaited<ReturnType<typeof stage>>
type Place = [x: number, y: number, z: number]
const round = (v: number, digits = 2) => +v.toFixed(digits), COLOUR = /^#[0-9a-f]{6}$/i

/** The lights that a text means: "all", a zone, or what the search on the stage page finds. */
export function lightsFor(st: Built, text: string): Fixture[] {
  const wanted = text.trim().toLowerCase(); if (wanted === 'all') return st.fixtures
  const zone = st.fixtures.filter(f => f.zone.toLowerCase() === wanted)
  return zone.length ? zone : wanted ? findFixtures(st.fixtures, wanted) : []
}

export interface Colouring { lights: string; colour: string; first_pixel?: number; last_pixel?: number }
/** Turns colours for lights into channels of a frame, as [first channel, pixels, red, green, blue]. A frame has the channels of all lights in light-list order. */
export function colourRuns(st: Built, colours: Colouring[]) {
  const from = new Map<Fixture, number>(); let size = 0; for (const f of st.fixtures) { from.set(f, size); size += f.channels }
  const runs: number[][] = []; let count = 0
  for (const { lights, colour, first_pixel = 1, last_pixel = Infinity } of colours) {
    const found = lightsFor(st, lights).filter(f => f.kind !== 'laser' && f.px), rgb = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16))
    if (!found.length) throw new Error(`No light fits "${lights}". find_lights shows what there is. The laser has its own tool, set_laser.`)
    for (const f of found) {
      const pixels = f.px, last = Math.min(last_pixel, pixels); if (first_pixel > last) continue
      runs.push([from.get(f)! + (first_pixel - 1) * 3, last - first_pixel + 1, ...rgb]); count++
    }
  }
  if (!count) throw new Error('These lights have fewer pixels than that.')
  return { runs, size, count }
}

/** The one light that an id, a whole name or a search means. */
export function oneLight(st: Built, text: string): Fixture {
  const said = text.trim(), found = [st.fixtures.filter(f => f.id === said), st.fixtures.filter(f => f.label.toLowerCase() === said.toLowerCase()), lightsFor(st, text)], all = found.find(some => some.length) ?? []
  if (all.length !== 1) throw new Error(all.length ? `${all.length} lights fit "${text}", such as ${all.slice(0, 5).map(f => f.id).join(', ')}. Name one by its id.` : `No light fits "${text}". find_lights shows what there is.`)
  return all[0]
}

/** The points of a light, or a place as it is. */
const pointsOf = (st: Built, at: string | number[]): { name: string; points: Place[] } => {
  if (typeof at !== 'string') return { name: `(${at.join(', ')})`, points: [at as Place] }
  const f = st.fixtures.find(l => l.id === at); if (!f) throw new Error(`There is no light with the id "${at}". find_lights shows the ids.`)
  return { name: f.label, points: f.pts.map(p => [p.x, p.y, p.z]) }
}
export function distance(st: Built, from: string | number[], to: string | number[]) {
  const a = pointsOf(st, from), b = pointsOf(st, to); let metres = Infinity, ends: Place[] = []
  for (const p of a.points) for (const q of b.points) { const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < metres) { metres = d; ends = [p, q] } }
  const [p, q] = ends
  return { from: a.name, to: b.name, metres: round(metres), across: round(Math.abs(p[0] - q[0])), up: round(Math.abs(p[1] - q[1])), deep: round(Math.abs(p[2] - q[2])), between: ends.map(e => e.map(v => round(v))) }
}

const SURE = { given: 'given: measured or written on a plan, the source says which', est: 'assumed', clash: 'conflict: two sources disagree' }
export function sizes(st: Built, search = '') {
  const drawing = st.def.drawing!, words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const all = readings(drawing.measure(st, st.sizes)).map(({ code, name, part, kind, why, v, text }) => ({ code, name, part, metres: round(v), written: text, how_sure: SURE[kind], source: why }))
  return { date: drawing.date, sizes: all.filter(s => words.every(w => `${s.code} ${s.name} ${s.part}`.toLowerCase().includes(w))) }
}

const NAMES: Record<string, string> = { 0: 'Zero', 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', ',': 'Comma', '.': 'Period', '+': 'Equals', '-': 'Hyphen', ' ': 'SpaceBar', Space: 'SpaceBar' }
/** What Unreal calls a key. */
export const keyName = (key: string) => NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key)

/** A clock time in hours, or else the name of a moment. */
export function timeOf(text: string): { hour: number } | { moment: string } {
  const clock = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text); if (!clock) return { moment: text.trim() }
  const [hour, minutes] = [+clock[1], +clock[2]]; if (hour > 24 || minutes > 59) throw new Error(`"${text}" is not a clock time.`)
  return { hour: hour + minutes / 60 }
}

/** The slow frames in a log, newest last. */
export function slowFrames(csv: string, most = 40) {
  const [head, ...rows] = csv.trim().split(/\r?\n/), kind = head.split(',').indexOf('kind')
  return [head, ...rows.filter(row => row.split(',')[kind] === 'DROP').slice(-most)].join('\n')
}

const say = (what: unknown): CallToolResult => ({ content: [{ type: 'text', text: typeof what === 'string' ? what : JSON.stringify(what, null, 1) }] })
/** What went wrong is an answer too, so that the agent can do something about it. */
const answer = (work: () => Promise<CallToolResult>) => work().catch((e: unknown): CallToolResult => ({ isError: true, content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }] }))

/** A key or a click can take the agent's own access away. Then the app hangs up before it can answer. */
const byHand = async (how: 'key' | 'click', input: Record<string, unknown>, done: string) => {
  try { await (how === 'key' ? ask('key', input) : ask('click', input)); return say(done) } catch (e) { if (!(e instanceof Closed)) throw e }
  return say('The app hung up. If that was Control and K or the Stop button, agents have no access any more, and the person can give it back with Control and K, in developer mode (Control and D). Otherwise the app was closed.')
}

const place = (what: string) => z.array(z.number()).length(3).describe(`${what}, as [x, y, z] in metres`)
const camera = {
  view: z.string().optional().describe('One of the views that get_status lists, such as "Crowd". By day some of them, such as "Sunrise", also set the clock'),
  at: place('Where the camera stands. It stays within 60 metres of what it looks at, which is near the stage or near the burning heart. More than 60 metres up it sees the whole city instead, looks down at 43 degrees or more, and can be 2,600 metres away').optional(), look: place('What it looks at').optional(),
  fov: z.number().min(10).max(100).optional().describe('Angle from top to bottom in degrees, 50 without it'),
}
const pixel = z.array(z.number()).length(2).describe('[x, y] in the last picture, from its top left')
const HELD = { shift: z.boolean().optional(), control: z.boolean().optional(), alt: z.boolean().optional().describe('Option on a Mac') }
const spot = z.union([z.string(), z.array(z.number()).length(3)]).describe('The id of a light, or [x, y, z] in metres')
const sheet = z.enum(['plan', 'front', 'side', '3d']).describe('From above, from the front, from the side, or in 3D')
const laserNumber = (what: keyof typeof LASER_RANGES, about: string) => z.number().min(LASER_RANGES[what].min).max(LASER_RANGES[what].max).optional().describe(about)
const lightNumber = (what: keyof typeof LIGHT_RANGES, about: string) => z.number().min(LIGHT_RANGES[what].min).max(LIGHT_RANGES[what].max).optional().describe(about)
const READS = { readOnlyHint: true, openWorldHint: false }, CHANGES = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }

export function addTools(server: McpServer) {
  // ---- With the app ----
  server.registerTool('start_app', { description: 'Starts the packaged app on this computer and lets agents in. If the app is open already but cannot be reached, do not start a second one: ask the person to press Control and D for developer mode, if it is off, and then Control and K in its window.', annotations: CHANGES },
    () => answer(async () => say(await start())))
  server.registerTool('restart_app', {
    description: 'Asks for a restart of the open app, for example because pnpm bundle has made a new one, which then takes the place of the old one. Never close an app that a person has opened: use this. It works also if agents have no access to the app, and does not give them any. A box in the app shows your name and reason with the buttons "Restart now" and "Later". It restarts by itself after a countdown of a minute once nobody has touched the app for 5 minutes, but never while light data arrives or somebody plays live. It comes back with the same view, time of day, light demo and settings; colours from set_light_colours are lost. The answer comes after 50 seconds at most. If it still waits then, the question stays in the app: go on with other work and call this again to see how it went. After the restart call begin_work again.',
    inputSchema: z.object({
      name: z.string().min(1).max(40).describe('Who you are, for the person, such as "Plan mode agent"').optional(), why: z.string().min(1).max(160).describe('Why, in a few plain words, such as "The new build with the cats is ready"').optional(),
      cancel: z.boolean().optional().describe('Takes your question back instead'),
    }), annotations: { ...CHANGES, idempotentHint: false },
  }, ({ name, why, cancel: back }) => answer(async () => {
    if (back) return say(await cancel())
    if (!name || !why) throw new Error('Say who you are and why the app has to restart.')
    const { over, text } = await restart({ name, why }, 50_000); return { ...say(text), isError: over === 'failed' }
  }))
  server.registerTool('get_status', { description: 'The version of the app and what it shows now: light demo or live light data, whether it arrives and who sent the last of it, for how many seconds all of it has been at zero and whether that may be a blackout that MadMapper\'s demo makes by itself, frames a second, CPU and GPU, mode of the window, who runs the lights, camera and which way it looks on the compass, time of day, laser, light settings, playing live, video on the tent, theme, people, animals, whether the opening plays, how many seconds the app took from its start until the stage was drawn (secondsToStart), demo flight, sandworms, fire, lyrics in the sky, whether there is a newer version, whether an agent asks for a restart, pause, which agent controls the app and what it does, and the names of all views and light demos.', annotations: READS },
    () => answer(async () => say(await ask('status'))))
  server.registerTool('begin_work', {
    description: 'Takes control of the app. Needed before anything that changes what the app shows. Only one agent has it at a time: if another one does, wait or ask the person. A box in the app shows the person your name, goal and step. If you are silent for two minutes, another agent may take over. Call it again for a new goal, and finish_work when you are done.',
    inputSchema: z.object({
      name: z.string().min(1).max(40).describe('Who you are, for the person who watches, such as "Plan mode agent"'), goal: z.string().min(1).max(160).describe('What you want to find out or do, in a few words'),
      steps: z.array(z.string().min(1).max(160)).max(20).optional().describe('What you are about to do, one short line each, such as "Check that the card of M2 opens". The box starts with the first'),
    }), annotations: CHANGES,
  }, input => answer(async () => { await ask('begin', input); return say('You control the app now. Call next_step whenever you go on to another step, and finish_work at the end.') }))
  server.registerTool('next_step', {
    description: 'Shows the person in the app that you have gone on to another of the steps from begin_work. What you do within a step shows by itself.',
    inputSchema: z.object({ step: z.number().int().min(1).describe('Counted from 1') }), annotations: CHANGES,
  }, input => answer(async () => { await ask('step', input); return say('Shown.') }))
  server.registerTool('finish_work', { description: 'Gives up control of the app, so that other agents can use it. Leave the app as you would like to find it.', annotations: CHANGES },
    () => answer(async () => { await ask('end'); return say('Done.') }))
  server.registerTool('take_picture', {
    description: 'A picture of the stage from the app. With a view, or with at and look, the camera goes there first and stays there, and a pause or plan mode ends. Without them it shows what the window shows now, also the drawing if plan mode is open, and do not need begin_work.',
    inputSchema: z.object({ ...camera, buttons: z.boolean().optional().describe('With the buttons and panels of the app, to see how those look'), wait: z.number().min(0).max(20).optional().describe('Seconds until the picture is taken, 1.5 without it. Light and shadows need a moment after a change') }), annotations: CHANGES,
  }, input => answer(async () => {
    const { jpeg, wide, high } = await ask('picture', input)
    return { content: [{ type: 'image', data: jpeg, mimeType: 'image/jpeg' }, { type: 'text', text: `${wide} x ${high}` }] }
  }))
  server.registerTool('set_camera', {
    description: 'Moves the camera of the app to one of its views, or to any place. Ends a pause.',
    inputSchema: z.object({ ...camera, at_once: z.boolean().optional().describe('Jump instead of flying there') }), annotations: CHANGES,
  }, ({ at_once: atOnce, ...input }) => answer(async () => { await ask('camera', { ...input, atOnce }); return say('Done.') }))
  server.registerTool('set_mode', {
    description: 'Goes to one of the three modes of the window, as a person does with Command (Control on Windows) and 1, 2 or 3. Stage: the picture, with the tabs Lights and Scene in the panel at the right. Planning: the measured drawing, which plan_mode controls further. DMX: which light data arrives, universe by universe and channel by channel, and finding and checking a light, as check_light does. This changes only what people see round the picture, so other tools do not need it. windowMode in get_status says where the window is. What is left out stays as it is.',
    inputSchema: z.object({ mode: z.enum(['Stage', 'Planning', 'DMX']).optional(), tab: z.enum(['Lights', 'Scene']).optional().describe('Opens this tab of the stage'), views: z.boolean().optional().describe('Opens or closes the list of all views above their numbers, in Stage and DMX, as the button All views does. Picking a view closes it. set_camera flies to a view without it'), help: z.boolean().optional().describe('Opens or closes the help with the keys and the settings, as the key H does, in Stage and DMX'), panel: z.boolean().optional().describe('false closes the panel of the stage, so that the picture has more room'), interface: z.boolean().optional().describe('false hides everything but the picture, as the key Z does: buttons, panels, compass and messages, and in Planning everything round the drawing, also from take_picture with buttons. true brings it all back, and so do Escape and whatever opens a mode, a tab or the help. The box about an agent at work and the question for a restart always show. windowMode in get_status says how it is'), incoming: z.boolean().optional().describe('Shows or hides the view of the incoming light data at the left in DMX. light_data gives you the same as text') }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('mode', input))))
  server.registerTool('run_lights', {
    description: 'Says who runs the lights, always exactly one. Live: somebody plays by hand, see play_live. Autopilot: the lights follow music, and play_live says with listen and link from where. Demo: the light programs of the app, see play_demo and demo_flight. MadMapper: light data from outside, whose last light stays while none arrives. Light data takes the lights by itself when it arrives, unless let_data_take is false. Whoever chooses another one while data arrives refuses it, and it comes back by itself only after it was away for a minute. Do not take the lights from MadMapper or from somebody who plays without asking the person. lightsRunBy in get_status says who has them, light says it in the words of the window. This changes only the picture: nothing is sent to real lights.',
    inputSchema: z.object({ who: z.enum(['Live', 'Autopilot', 'Demo', 'MadMapper']).optional(), take_back: z.literal(true).optional().describe('Gives the lights back to who had them before the light data came'), let_data_take: z.boolean().optional().describe('Whether light data may take the lights by itself. True when the app starts') }), annotations: CHANGES,
  }, ({ who, take_back: takeBack, let_data_take: letDataTake }) => answer(async () => {
    if (who !== undefined && takeBack) throw new Error('Name who is to run the lights, or give them back, not both')
    return say(await ask('runs', { runner: who, takeBack, letDataTake }))
  }))
  server.registerTool('play_demo', {
    description: 'Plays one of the light demos that get_status lists. "off" shows every light in its planned colour. The demo runs the lights then, also if light data arrives or somebody plays, so ask the person before you take the lights from them. Light data that arrives later takes over. The demos also project a video on the inner side of the tent, which shows when it is dark. What is left out stays as it is.',
    inputSchema: z.object({ name: z.string().optional(), tent_video: z.number().min(TENT_RANGE.min).max(TENT_RANGE.max).optional().describe('How bright the video on the tent is: 0 for none, 1 as the demo wants it') }), annotations: CHANGES,
  }, ({ name, tent_video: brightness }) => answer(async () => {
    if (name === undefined && brightness === undefined) throw new Error('Name a light demo, or say how bright the video on the tent is to be')
    if (name !== undefined) await ask('demo', { name }); return say(brightness === undefined ? 'Done.' : await ask('tent', { brightness }))
  }))
  server.registerTool('set_light_settings', {
    description: 'Changes how all light demos look in the app: brightness, speed, the pattern that runs along the wire of the flowers and of the pyramid legs, and the pattern of the Why Not sign. They count for every demo until someone changes them, but not for live light data. During the demo flight only the brightness counts; a new pattern or direction ends the flight, and also playing live. Ends a pause or plan mode. What is left out stays as it is. Put back what you changed: everything 1, in_turn 0.5, all patterns "With the program", logo clockwise, edge not, flashes 3. This only changes the picture: nothing is sent to real lights.',
    inputSchema: z.object({
      brightness: lightNumber('bright', 'Of all LEDs of the stage. 1 is full. The laser, the video on the tent and what people wear stay as they are'), speed: lightNumber('speed', 'Of everything that moves with the lights, also the laser, the mirror balls, the video on the tent and the dancers. 1 is usual, 0 stands still'),
      flowers: z.enum(PATTERN_MODES).optional(), pyramids: z.enum(PATTERN_MODES).optional(), wire_speed: lightNumber('wires', 'How fast the patterns of flowers and pyramids run'), in_turn: lightNumber('turn', 'How far each flower and each leg is behind the one before. 0 runs all of them together'),
      logo: z.enum(SIGN_MODES).optional().describe('The inner part of the sign'), edge: z.enum(SIGN_MODES).optional().describe('Its outer edge'), logo_clockwise: z.boolean().optional(), edge_clockwise: z.boolean().optional(), sign_speed: lightNumber('sign', 'How fast the patterns of the sign run'),
      flashes: z.number().int().min(FLASHES.min).max(FLASHES.max).optional().describe('The most flashes in a second that any part of the stage may have, whatever a light demo does. It cannot be turned off. The laser, the fires and live light data are not limited'),
    }), annotations: CHANGES,
  }, ({ wire_speed: wireSpeed, in_turn: inTurn, logo_clockwise: logoClockwise, edge_clockwise: edgeClockwise, sign_speed: signSpeed, ...input }) => answer(async () => say(await ask('looks', { ...input, wireSpeed, inTurn, logoClockwise, edgeClockwise, signSpeed }))))
  server.registerTool('play_live', {
    description: 'Plays the lights of the app live, to the beat of music, like somebody at a light desk, or lets them listen to music and follow it by themselves. This takes the lights from whoever runs them, also from light data that arrives: ask the person first, see run_lights. get_status lists the levels with their looks, the moments and the accents under playLive. A level is how strong the light is; its looks are made for playing live and not in the list of light demos. The beat moves how bright the light is, never its colour: three colours hold until colours names another set, or on their own for minutes. Each look has one movement across the whole stage, such as from left to right or from the ground to the roof, and only the legs of the pyramid keep the beat. The show also runs the laser, in the same colours and dark in calm parts, until set_laser changes it. build gathers the light in the legs of the pyramid over 16 beats and waits, drop lets it go at the highest level. With listen the app finds tempo and the chapters of a song (rest, groove, lift, peak, break) by itself and moves lights with bass, middle and treble; get_status says under playLive.listening what arrives and why the lights changed last, and under chaptersSoFar how long each chapter lasted and with which look (a refrain that comes back has the same one again, and the first two colours change places with each chapter), and under laser what the beams show now (shows, showsColour). A level, look or moment holds until follow true. Begins with the first thing that changes the light, and ends the demo flight, a pause or plan mode. play false, a light demo, a new pattern or light data from outside end it. This only changes the picture: nothing is sent to real lights.',
    inputSchema: z.object({
      play: z.boolean().optional().describe('true begins on the second level, by hand. false gives the lights to the demo'),
      level: z.string().optional(), look: z.string().optional().describe('One of the looks of a level, such as "Lanterns"'), colours: z.string().optional().describe('One of setsOfColours, such as "Ocean". It holds until another is named, or until change_looks or follow is set to true'), moment: z.string().optional().describe('A named moment, such as "Sunrise"'), accent: z.string().optional().describe('Comes once on top of the look, such as "Pulse"'),
      build: z.boolean().optional().describe('false calls it off'), drop: z.literal(true).optional(), blackout: z.boolean().optional().describe('true: everything is dark, also the laser, while the show goes on unseen, until false brings the light back. People hold a button for it. So bring it back yourself. It also ends with Live, with finish_work, and when the app has heard nothing from you for 30 seconds'), safe: z.boolean().optional().describe('Steady light to walk and work by, and nothing else. false goes back to what was there'),
      tempo: z.number().min(TEMPO.min).max(TEMPO.max).optional().describe(`Beats a minute, ${TEMPO.opens} until somebody sets it`), times: z.union([z.literal(.5), z.literal(2)]).optional().describe('Half or twice the tempo'),
      tap: z.literal(true).optional().describe('One tap on the beat, now. A single one sets where the bar begins, three or more in a row set the tempo'), change_looks: z.boolean().optional().describe('The look changes by itself every 256 beats, on the same level'),
      listen: z.enum(['computer', 'microphone', 'test beat', 'nothing']).optional().describe('computer: what this computer plays. microphone: only if the person wants it. The system may ask the person to allow either. test beat: a made-up song that nobody hears, to try it out; it finds the beat after about ten seconds. Nothing is saved or sent. nothing ends it, and the lights go on with the last beat. Listening is the autopilot'),
      link: z.boolean().optional().describe('true: tempo and beat come from the music programs that share them over Ableton Link, such as rekordbox, beside any sound that the app listens to. tempo and times then do nothing, and a tap only says where the bar begins. The app only reads Link and never changes the tempo there. get_status says under playLive.abletonLink whether a program was found'),
      follow: z.boolean().optional().describe('true: the music picks the level, the break, build and drop, and new colours in a quiet part after some minutes. false: they stay'), debug_view: z.boolean().optional().describe('Shows or hides the view of what the app hears and what the lights do, at the left of the window. It shows only while the autopilot runs the lights, in the mode Stage. Pictures show it with the buttons'),
    }), annotations: { ...CHANGES, idempotentHint: false },
  }, ({ change_looks: changeLooks, debug_view: debug, ...input }) => answer(async () => {
    if (!Object.values({ ...input, changeLooks, debug }).some(v => v !== undefined)) throw new Error('Say what to play. get_status lists the levels, looks, moments and accents')
    await ask('live', { ...input, changeLooks, debug }); await new Promise(r => setTimeout(r, 250)) // the light answers a few frames later
    return say((await ask('status')).playLive ?? 'Done.')
  }))
  server.registerTool('demo_flight', {
    description: 'Runs the demo flight: one whole day in about three and a half minutes without a cut, with the camera, the time of day, a light demo and a laser pattern for each part, which get_status lists. Ends a pause or plan mode. Meanwhile set_camera takes only the camera, set_laser only the laser, and play_demo, a new time of day or a new pattern from set_light_settings end the flight. For a picture of one place: play, second and still, then take_picture without a view. What is left out stays as it is.',
    inputSchema: z.object({
      play: z.boolean().optional().describe('true starts it, or goes on where it was stopped. false stops it and leaves everything as it is'), part: z.number().int().min(1).optional().describe('Flies to the beginning of a part, counted from 1'),
      second: z.number().min(0).optional().describe('Is there at once'), still: z.boolean().optional().describe('Flight, day, light demo and laser stand still. The camera can still move'), follow: z.boolean().optional().describe('Whether the camera flies along'),
    }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('flight', input))))
  server.registerTool('play_opening', {
    description: 'Plays how the app opens when somebody starts it: the lights of the stage come on one after the other, and with arrive the camera flies in from the plain to the first view meanwhile, in about 6 seconds. Without arrive it takes 2 seconds in the view that shows. The buttons are hidden meanwhile, and any key or click of a person ends it. Ends the demo flight, playing live, a pause or plan mode. Refused while light data arrives, while no light demo plays, and when the computer is set to less motion. opening in get_status says whether it still plays. It is over once a picture of a view is taken.',
    inputSchema: z.object({ play: z.boolean().optional().describe('false ends it: all lights are on and the camera is where it was going. Default: true'), arrive: z.boolean().optional().describe('true, the default: as at the very first start. false: as at every later start') }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('opening', input))))
  server.registerTool('developer_mode', {
    description: 'Turns developer mode of the app on or off, and says what this build and computer are. Developer mode shows people a bar with the debug view, the speed, the log of slow frames and more, and lets the keys X and Control and R, G, K and L work. You do not need it: every one of those tools has a tool here too. It stays as you leave it when the app opens again, so put it back. start_over makes the app forget everything it remembers of this person (last view, light demo, favourites, what is hidden, the flash limit, developer mode) and plays the first start: ask the person before, because it cannot be undone. The sizes and corrections of plan mode stay.',
    inputSchema: z.object({ on: z.boolean().optional(), start_over: z.boolean().optional().describe('true: as if the app had never been opened on this computer') }), annotations: CHANGES,
  }, ({ on, start_over }) => answer(async () => say(await ask('developer', { on, startOver: start_over }))))
  server.registerTool('show_guide', {
    description: 'Shows the guide that greets people once: a light card with a ring round what it speaks of. Step 1: go anywhere. 2: three modes. 3: who runs the lights. 4: help. A step is tried when the camera, the mode or who runs the lights has changed since it came, also by you, and get_status says so under guide. It goes to Stage, for step 3 to the tab Lights, and ends the demo flight and a pause. A person who has not seen it to its end sees it again at the next start, also after show: false.',
    inputSchema: z.object({ show: z.boolean().optional().describe('false takes it away. Default: true'), step: z.number().int().min(1).max(4).optional().describe('Begins there. Default: 1') }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('guide', input))))
  server.registerTool('go_to_stage', {
    description: 'Goes to another stage in the app, as the buttons Play and Grove under Fun do, or back with "Why Not". People see these two only after typing up, up, down, down, left, left, right, right on the arrow keys, or once the app has been at one of them, until it is closed: underFun in get_status says whether they are there. This tool works either way, and brings the buttons. They are a surprise, so do not go there or speak of them unless the person asks. get_status lists the others under stage, such as "Playground", a party in the courtyard of a finca, and "Prayer grove", a tent of prayer flags between trees with drums. Each has its own views, light demos, parts and demo flight, so call get_status again afterwards. Only Why Not has themes, Live and Autopilot, the laser, the tent video, sandworms, animals, fire, the opening, the guide and plan mode, and check_light and set_light_colours know only its lights. The app loads the other stage, which takes some seconds, and this waits until it is there. Going away takes off the theme.',
    inputSchema: z.object({ name: z.string().describe('"Why Not" or one of the others that get_status lists') }), annotations: CHANGES,
  }, ({ name }) => answer(async () => { const { stage } = await ask('place', { name }); return say({ stage: stage.goingTo ? await arrival(stage.goingTo) : stage }) }))
  server.registerTool('play_drum', {
    description: 'Hits one of the drums of the prayer grove in the app, as its keys 1 to 6 do. It sounds on this computer while the window of the app is in front, and sends a ring of light in its colour out through the trees, in every light demo but "Lights off". Without a light demo, as with light data or the planned colours, it only sounds. Go there first with go_to_stage. Ends a pause. get_status counts the beats under stage. This only changes the picture: nothing is sent to real lights.',
    inputSchema: z.object({ number: z.number().int().min(1).max(NOTES.length).describe('1 and 3 are the big ones in front') }), annotations: CHANGES,
  }, ({ number }) => answer(async () => say(await ask('drum', { number }))))
  server.registerTool('play_dune', {
    description: 'Brings sandworms to the plain around the stage, a joke from the stage page, or sends them away. One is beside the stage: it stands up between second 5 and 11, leaps between 17 and 22, and begins again after 26. A herd is further out. The camera flies there and drifts past them until somebody moves it. Ends the demo flight, a theme such as Thai, and a pause or plan mode; the demo flight sends the worms away. For a picture of one moment: play, second, then set the camera or take_picture with a view or a place.',
    inputSchema: z.object({ play: z.boolean().optional().describe('true lets them come, false sends them away'), second: z.number().min(0).optional().describe('Is there at once, and goes on from there') }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('dune', input))))
  server.registerTool('set_fire', {
    description: 'Lights or puts out the two fires of the app: four huge symbols that burn in the sky (Eye of Horus, pentagram, hamsa and two characters of a neon sign), and a wooden heart, 3 metres high, that burns in the middle of the playa, 455 metres from the stage. Both burn at first; one that is put out stays out when the app opens again, so light again what you put out only for a picture. For people they are under Show and hide. The views "Burning sky" and "Burning heart" show them; with at and look, the camera can go anywhere within 60 metres of the heart, whose place get_status has. Ends a pause or plan mode. What is left out stays as it is.',
    inputSchema: z.object({ symbols: z.boolean().optional().describe('The four in the sky'), heart: z.boolean().optional().describe('false takes its wood away too') }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('fire', input))))
  server.registerTool('burn_lyrics', {
    description: 'Writes with fire in the sky of the app. on: true lets the words of the song that Spotify plays on this computer burn word by word while they are sung, as if a hand wrote them; people have the switch in developer mode. The app then asks Spotify for the song and where in it, never changes anything there and does not start it, and sends title and artist to lrclib.net, which has the words. The first time, macOS asks the person whether the app may ask Spotify. get_status says under lyrics what it does, which song plays, where in it, how many lines are known, which one burns, and with wordsHaveTimes whether the time of each word is known. If only the lines have times, when a word burns is a guess. later moves the words of this one song. say burns any words once, without a song, for tests and pictures: they need about two seconds, in which they are drawn and the symbols go out, and are written stroke by stroke, about as fast as people usually sing. They hang where the camera looks when they begin, above the ground, and the four symbols go out meanwhile. The words of songs belong to somebody: use words of your own for a picture that others will see. say ends a pause or plan mode. The switch stays when the app opens again only in developer mode. Not in a released version.',
    inputSchema: z.object({ on: z.boolean().optional().describe('The lyrics of the song that plays'), later: z.number().min(-15).max(15).optional().describe('Seconds that the words of the song that plays now come later than written, less than 0 for earlier. 0: as written'), say: z.string().min(1).max(120).optional().describe('Words to burn once. Long ones get two rows'), seconds: z.number().min(1).max(12).optional().describe('How long say burns. Default: 8') }).refine(v => v.on !== undefined || v.later !== undefined || v.say !== undefined, 'Say what to do: on, later or say').refine(v => v.seconds === undefined || v.say !== undefined, 'seconds belongs to say'), annotations: CHANGES,
  }, input => answer(async () => say(await ask('lyrics', input))))
  server.registerTool('use_saved_chapters', {
    description: 'Lets the beat and the parts that rekordbox has saved for a song lead the lights of the app while Spotify plays that song on this computer, so that a chapter changes on time and the app knows the next one. People have the switch in developer mode; it is not in a released version. The app asks Spotify which song plays and where in it, and reads the files that rekordbox keeps, but changes nothing in either and sends nothing away. The first time, macOS asks the person whether the app may ask Spotify. Only on a Mac: Windows does not say which number a song has. It works while the app runs as Autopilot and listens to the computer or the microphone, see run_lights and play_live. Songs that rekordbox has not analysed stay with the ear. get_status says under savedChapters what it does, whether it leads, how many chapters the song has, and which one comes next in how many bars.',
    inputSchema: z.object({ on: z.boolean() }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('saved', input))))
  server.registerTool('look_for_update', {
    description: 'Lets the app ask GitHub whether there is a newer release than itself. The answer takes a moment: get_status has it under newVersion, with the addresses of the file and of the page that says what is new. The app also asks by itself when it starts. If there is one, the app shows a message with buttons, but not while light data arrives or somebody plays live. Nothing is downloaded or changed without go. An agent cannot open the browser with this, so give the person the address.',
    inputSchema: z.object({ hide: z.boolean().optional().describe('true only takes the message away until the next start, and does not ask'), go: z.boolean().optional().describe('Only if the person wants the update, and newVersion says canReplaceItself: the first time it loads the new version, which get_status follows, and once that is done, it closes the app and starts the new one. Not while light data arrives or somebody plays live') }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('update', input))))
  server.registerTool('stop_usage_numbers', {
    description: 'Turns off that the app sends usage numbers (which modes, themes and kinds of light are used, how fast the app runs, and on what kind of computer) to PostHog, as the switch in the help does. An agent cannot turn it on: only the person can say yes, so never press Yes in the question or that switch for them. get_status says under usageNumbers whether it is on, whether the app is asking just now, and which events it has sent since the start. While agents may control the app nothing is sent and nobody is asked, unless it was started with -StageUsage=<address of a test server>.',
    inputSchema: z.object({}), annotations: CHANGES,
  }, () => answer(async () => say(await ask('usage', { on: false }))))
  server.registerTool('set_time_of_day', {
    description: 'Changes the time of day in the app with sun, moon and sky, and the clouds and the haze in the air. Ends a pause or plan mode. What is left out stays as it is.',
    inputSchema: z.object({
      time: z.string().optional().describe('A clock time such as 18:30, or one of the moments that get_status lists, such as Sunset'),
      clouds: z.number().min(0).max(100).optional().describe('Percent'), haze: z.number().min(0).max(100).optional().describe('Percent. The light of the LEDs shows in it at night'),
    }), annotations: CHANGES,
  }, ({ time, clouds, haze }) => answer(async () => say(await ask('sky', { ...(time === undefined ? {} : timeOf(time)), clouds: clouds === undefined ? undefined : clouds / 100, haze: haze === undefined ? undefined : haze / 100 }))))
  server.registerTool('set_people', {
    description: 'Changes how many people are around the stage in the app. By itself there are as many as the time of day brings, most at night. They come from the plain and leave the same way, so it takes a while until as many are there; get_status says how many. Only with 0 all are gone at once. Ends a pause or plan mode.',
    inputSchema: z.object({ percent: z.number().min(0).max(100).describe('Of those who would be out at this time of day') }), annotations: CHANGES,
  }, ({ percent }) => answer(async () => say(await ask('people', { share: percent / 100 }))))
  server.registerTool('set_animals', {
    description: 'Changes how many animals are about between the people in the app: cats that fly with a rainbow behind them, and bunnies that hop on the ground, or happy coconuts with the theme Thai, and carps and lucky cats with Japanese (set_theme). By itself most are out at night. They come from the plain and leave the same way, so it takes a while until as many are there. Only with 0 all are gone at once. get_status says where every one is, as [x, y, z] in metres, with y as the height above the ground. Ends a pause or plan mode.',
    inputSchema: z.object({ percent: z.number().min(0).max(100).describe('Of those that would be out at this time of day') }), annotations: CHANGES,
  }, ({ percent }) => answer(async () => say(await ask('animals', { share: percent / 100 }))))
  server.registerTool('set_theme', {
    description: 'Changes what the stage wears: "Why Not" is the stage as it is. "Thai" puts it on a small island with palm trees, with a sea instead of the plain and its streets, and another sky. It also puts two dancers into the main pyramid, turns the cats and bunnies into happy coconuts, gives carpets and round seats patterns as from Isan (Thailand\'s north-east), takes off the containers, umbrellas, clouds, hanging stars, flowers, light trees, couches and candles (their lights are dark in the picture then, also when light data comes for them; get_status lists them under parts as notInThisTheme), and puts long-tail boats, huts for a massage, barbecues, a durian cart, sleeping dogs and a huge green pot of yadom (herbs to smell at) on the beach, beer towers and tissue boxes on the tables, and woven chairs, racks of rice baskets, bamboo lamps under the tent, paper lanterns along its edge, sky lanterns that fly up, neon wheels and fans, and a small shop in their place and around the stage. It gives the light demos, playing live, the laser and the video on the tent the red, white and blue of the Thai flag. For people it is under Fun in the tab Scene. The sandworms (play_dune) and a theme never go together: each ends the other. The views from high above are other ones on the island. "Japanese" is a bay below Mount Fuji with cherry trees, lanterns and a torii gate in the water, flying carps and lucky cats, and red, white and pink. The demos "Pixel test" and "Safe light", a colour picked for the laser by hand and light data from outside keep their own colours. get_status lists the themes under theme, with island (whether the stage stands in the sea) and dancers (how many). It stays when the app opens again, so go back to the one from before if you only wanted a picture. Ends a pause or plan mode.',
    inputSchema: z.object({ name: z.string().describe('One of the themes that get_status lists, such as "Thai"') }), annotations: CHANGES,
  }, ({ name }) => answer(async () => say(await ask('theme', { name }))))
  server.registerTool('set_laser', {
    description: 'Changes the laser in the app: on or off, its pattern, its colour and how it moves. Ends a pause or plan mode. What is left out stays as it is. It is dark while live light data arrives and while play_live shows the safe light or a blackout. While somebody plays live or the demo flight is on, the show runs it: on and brightness still count, and anything else takes the laser away from the show until that ends, or until follow_the_show gives it back. followsTheShow under laser in get_status says how it is. This only changes the picture: nothing is sent to a real laser.',
    inputSchema: z.object({
      on: z.boolean().optional(), pattern: z.string().optional().describe('One of the patterns that get_status lists, such as "Cone"'), colour: z.string().optional().describe('One of the colours that get_status lists, such as "Rainbow"'),
      beams: laserNumber('beams', 'How many. Liquid sky and Tunnel are one sheet of light and take no notice'), spread: laserNumber('spread', 'Degrees from the first beam to the last'), tilt: laserNumber('tilt', 'Degrees up, or down if negative'), rotation: laserNumber('turn', 'Degrees a second that the pattern turns round its middle: clockwise as the audience sees it, the other way round if negative, 0 is off. Until somebody sets it, Cone and Cross turn and the others do not'),
      speed: laserNumber('speed', 'How fast it moves apart from its rotation. 0 stands still'), brightness: laserNumber('bright', '1 is full'),
      follow_the_show: z.boolean().optional().describe('true: the live show or the demo flight runs the laser again. false: it does what is set here. Only counts while one of them is on'),
    }), annotations: CHANGES,
  }, ({ follow_the_show: follow, ...input }) => answer(async () => say(await ask('laser', { ...input, follow }))))
  server.registerTool('set_light_colours', {
    description: 'Gives lights in the app a fixed colour, until a demo or light data takes over. Later entries go over earlier ones. This only changes the picture: nothing is sent to real lights.',
    inputSchema: z.object({
      colours: z.array(z.object({
        lights: z.string().describe('"all", a zone, or words that find_lights understands, such as "pyramid leg" or the id of a light'),
        colour: z.string().regex(COLOUR).describe('Such as #ff8800. #000000 is off'),
        first_pixel: z.number().int().min(1).optional().describe('Only a part of each strip: its first pixel, counted from 1'), last_pixel: z.number().int().min(1).optional(),
      })).min(1),
      others_off: z.boolean().optional().describe('Turn all other lights off. Otherwise they keep the colour they have now'),
    }), annotations: CHANGES,
  }, ({ colours, others_off }) => answer(async () => {
    const { runs, size, count } = colourRuns(await stage(), colours); await ask('colours', { runs, size, keep: !others_off }); return say(`${count} lights have a new colour.`)
  }))
  server.registerTool('check_light', {
    description: 'Chooses one light in the app, as the mode DMX does, to check the patch: shows it alone, runs a white pixel along it, turns the camera to it, and says where its address begins and ends, what its channels do, and whether light data arrives for its universes. A line marks it in the window, which take_picture shows only with the buttons. Give no light to change the check of the one that is chosen. The check lies on top of the demo or the light data until light is "none". Showing it alone and the pixel open the mode DMX: in another mode they pause, and come back with DMX, which waitsForDmx in the answer says. This only changes the picture: nothing is sent to real lights.',
    inputSchema: z.object({
      light: z.string().optional().describe('The id of a light, or words that fit only one, as for find_lights. "none" ends the check'),
      alone: z.enum(['nothing', 'light', 'group']).optional().describe('What stays on while everything else is dark. nothing: no light goes dark'),
      chase: z.boolean().optional().describe('Runs one white pixel along the light, or along its group while that shows alone'), pixels_per_second: z.number().min(CHASE.min).max(CHASE.max).optional().describe(`How fast it runs, ${CHASE.usual} at first`),
      look: z.boolean().optional().describe('Turns the camera to it from where it stands'),
    }).refine(o => Object.values(o).some(v => v !== undefined), 'Say what to check'), annotations: CHANGES,
  }, ({ light, alone, chase, pixels_per_second: pace, look }) => answer(async () => say(await ask('fixture', { light: light === undefined ? undefined : light.trim().toLowerCase() === 'none' ? '' : oneLight(await stage(), light).id, alone, chase, pace, look }))))
  server.registerTool('light_data', {
    description: 'The light data (DMX over sACN or Art-Net) that really arrives at this computer, to find out why a light does not do what MadMapper or a desk sends. Without universe and light: who sends which universes, how many packets a second, what was missing, came twice or late in the last 10 seconds, and warnings, such as two programs that send the same universe or lights that get no data. With a universe or a light also the values now, light by light, and which channels changed in the last seconds: move one control in the sending program and look which channel moves. Use find_lights for the address of a light. It shows what reaches this computer, not what a controller passes on to a lamp. sACN for universes that no light of the stage uses may not get here at all. Changes nothing and does not need begin_work.',
    inputSchema: z.object({ universe: z.number().int().min(0).max(63999).optional(), light: z.string().optional().describe('The id of a light, or words that fit only one, as for find_lights'), changed_within: z.number().min(.1).max(600).optional().describe('Seconds to look back for channels that changed, 3 without it') }), annotations: READS,
  }, ({ universe, light, changed_within: within = 3 }) => answer(async () => {
    const st = await stage(), one = light === undefined ? undefined : oneLight(st, light), wanted = one ? channelsOf(one).map(c => c.universe) : universe === undefined ? [] : [universe], input = await ask('input', { light: wanted }) as unknown as Input
    return say({ ...inputSays(input), ...(wanted.length ? { values: wanted.map(n => lightOf(st, input, n, within, one)) } : {}) })
  }))
  server.registerTool('record_light_data', {
    description: 'Writes down every packet of light data that arrives for some seconds, and says what was missing, came twice or came late, and when. For something that light_data cannot show because it passes too fast, such as a flicker: let the person make it happen meanwhile. The table with every packet is in the file that the answer names; the next recording replaces it. With universes or a light, it also has the light of those, and the answer describes these one by one, with the channels that changed. Without any, it describes the 8 with the most trouble. The others are added up. Changes nothing and does not need begin_work.',
    inputSchema: z.object({ seconds: z.number().min(.5).max(30), universes: z.array(z.number().int().min(0).max(63999)).max(8).optional().describe('Whose light to write down too'), light: z.string().optional().describe('The same for the universes of one light') }), annotations: { ...READS, idempotentHint: false },
  }, ({ seconds, universes = [], light }) => answer(async () => {
    const wanted = [...new Set([...universes, ...(light === undefined ? [] : channelsOf(oneLight(await stage(), light)).map(c => c.universe))])]
    await ask('record', { seconds, light: wanted }); await new Promise(r => setTimeout(r, seconds * 1000 + 150)); const { file } = await ask('record')
    return say({ ...recordingInShort(recordingSays(fs.readFileSync(file, 'utf8')), wanted), file })
  }))
  server.registerTool('mark_favourite', {
    description: 'Marks a view or a light demo of the app as a favourite, or takes the mark away. Favourites come first: light demos the next time their list opens, views when somebody turns to more views and back. They stay when the app opens again. They belong to the person at the computer: change them only when asked to. get_status lists them.',
    inputSchema: z.object({ view: z.string().optional().describe('Name of a view'), demo: z.string().optional().describe('Name of a light demo'), on: z.boolean().default(true).describe('false: no longer a favourite') }).refine(o => o.view || o.demo, 'Name a view or a light demo'), annotations: CHANGES,
  }, input => answer(async () => say(await ask('favourite', input))))
  server.registerTool('show_parts', {
    description: 'Hides parts of the stage in the app, or shows them again: people, trees, tent, containers and so on, by the names under "parts" in get_status, one by one or a whole group. The fire has its own tool, set_fire. Hidden LEDs still light what is round them, but a hidden tent gives no light. A view can hide a part itself, such as the tent from above, and shows it again when the camera goes to another view. What you hide stays hidden when the app opens again, as with the checkboxes under Show and hide, so show again what you hid only for a picture.',
    inputSchema: z.object({ show: z.array(z.string()).optional().describe('Names of parts or groups, or ["all"]'), hide: z.array(z.string()).optional().describe('Names of parts or groups, or ["all"]. Goes over show: show ["all"] and hide ["Tent"] hides only the tent') }).refine(o => o.show?.length || o.hide?.length, 'Name a part to show or to hide'), annotations: CHANGES,
  }, input => answer(async () => say(await ask('parts', input))))
  server.registerTool('pause', { description: 'Pauses the scene, so that the graphics chip has nothing to do, or goes on.', inputSchema: z.object({ on: z.boolean().describe('true pauses, false goes on') }), annotations: CHANGES },
    input => answer(async () => { await ask('pause', input); return say(input.on ? 'Paused.' : 'Goes on.') }))
  server.registerTool('log_slow_frames', {
    description: 'Starts or ends the log of frames that took much longer than usual. Ending it gives back the slow frames with the likely reason of each. Use the app for a while in between.',
    inputSchema: z.object({ on: z.boolean().describe('true starts the log, false ends it') }), annotations: { ...CHANGES, idempotentHint: false },
  }, input => answer(async () => {
    const { file, slowFrames: count } = await ask('log', input); if (input.on) return say(`The log is on: ${file}`)
    return say(file ? `${count} slow frames. The whole log: ${file}\n${slowFrames(fs.readFileSync(file, 'utf8'))}` : 'There was no log.')
  }))
  server.registerTool('engine_setting', {
    description: 'Reads an Unreal engine setting such as r.ScreenPercentage, or changes it until the app ends. stage.LedShader is 1 for one shader for all LEDs and 0 for Unreal\'s own lights. Put a changed setting back when you are done.',
    inputSchema: z.object({ name: z.string(), value: z.string().optional().describe('Leave it out to only read') }), annotations: CHANGES,
  }, input => answer(async () => say(await ask('setting', input))))

  server.registerTool('plan_mode', {
    description: 'Opens plan mode in the app, the measured drawing for the builders, or closes it. take_picture then shows it. The stage stands still behind it. It opens on the 3d sheet, from the place where the camera of the stage is, with everything at the same place in the picture: so set_camera first chooses what it shows. get_status says where it is seen from. If the 3d sheet has been dragged or zoomed since, the camera of the stage stays there when this closes; with whole it does not move.',
    inputSchema: z.object({ open: z.boolean(), sheet: sheet.optional(), whole: z.boolean().optional().describe('Shows the whole sheet, as the button Fit does. The 3d sheet is then no longer seen from the camera'), code: z.string().optional().describe('Opens the card of a size, such as M2, on a sheet that has it. Empty closes the card. list_sizes has the codes') }), annotations: CHANGES,
  }, input => answer(async () => { await ask('plan', input); return say(input.open ? 'Plan mode is open.' : 'The stage is back.') }))
  server.registerTool('draw_measurement', {
    description: 'Draws a measurement between two places into plan mode and says how long it is, or removes one by its number. They stay on this computer until someone removes them. get_status lists them; do not remove any that you did not draw unless the person asks. To only know a distance, use measure_distance.',
    inputSchema: z.object({ from: place('One end').optional(), to: place('The other end').optional(), sheet: sheet.optional().describe('3d without it. On a flat sheet only the part that can be seen there counts'), remove: z.number().int().optional().describe('The number of the measurement to remove, instead of from and to') }), annotations: { ...CHANGES, idempotentHint: false },
  }, input => answer(async () => say(await ask('measure', input))))
  server.registerTool('correct_size', {
    description: 'Writes down the real size of something in plan mode, as someone measured it, and gives back the text to send. Only for a number that a person gave you, never for a guess. It does not change the model: AGENTS.md says how a fact gets into the repo.',
    inputSchema: z.object({ code: z.string().describe('Such as M2, see list_sizes'), metres: z.number().gt(0).lt(100).optional().describe('Leave it out to take the correction away') }), annotations: { ...CHANGES, destructiveHint: true },
  }, input => answer(async () => say(await ask('correct', input))))

  // ---- As with a hand, to test the app itself ----
  server.registerTool('press_key', {
    description: 'Presses a key in the app, to test its keys. For anything that has a tool of its own, use that. Control and K takes your own access away.',
    inputSchema: z.object({ key: z.string().describe('A letter, a digit, or a name such as Escape, Enter, Delete, Comma or Up'), ...HELD }), annotations: { ...CHANGES, idempotentHint: false },
  }, ({ key, ...held }) => answer(() => byHand('key', { key: keyName(key), ...held }, 'Pressed.')))
  server.registerTool('click', {
    description: 'Clicks or drags in the window of the app, to test its buttons and plan mode. Take a picture with buttons first and name pixels in it.',
    inputSchema: z.object({
      at: pixel, to: pixel.optional().describe('Drags to this pixel'), right: z.boolean().optional().describe('With the right button'),
      only_point: z.boolean().optional().describe('Moves the pointer there without pressing'), ...HELD,
    }), annotations: { ...CHANGES, idempotentHint: false },
  }, ({ only_point: onlyPoint, ...input }) => answer(() => byHand('click', { ...input, onlyPoint }, 'Done. Take a picture to see what it did.')))
  server.registerTool('type_text', {
    description: 'Types into the field of the app that has been clicked, such as the real size on a card in plan mode. Press Enter afterwards with press_key.',
    inputSchema: z.object({ text: z.string().min(1) }), annotations: { ...CHANGES, idempotentHint: false },
  }, input => answer(async () => { await ask('type', input); return say('Typed.') }))

  // ---- Without the app ----
  server.registerTool('find_lights', {
    description: 'Finds lights of the stage by name, group, id, zone, or address ("u12" for a universe, "12.100" for a channel in it). Says where they are, what they are, how many pixels they have, where their DMX address begins and ends, and what their channels do in order (of a strip: the channels of every pixel). channels counts all of them; if it is more than channelUse names, the rest is not decided. A machine without light, such as a smoke machine, has 0 pixels. The addresses are placeholders until the controllers are chosen. Works without the app.',
    inputSchema: z.object({ search: z.string().describe('"all" for every light') }), annotations: READS,
  }, ({ search }) => answer(async () => {
    const st = await stage(), found = lightsFor(st, search)
    return say({ zones: [...new Set(st.fixtures.flatMap(f => f.zone || []))], count: found.length, lights: found.map(f => ({ id: f.id, name: f.label, group: f.group, zone: f.zone, about: aboutLight(f), pixels: f.px, address: channelText(f), from: { universe: f.universe, channel: f.address }, to: { universe: f.lastUniverse, channel: channelsOf(f).at(-1)!.to }, channels: f.channels, channelUse: usesOf(f), at: [f.pts[0].x, f.pts[0].y, f.pts[0].z].map(v => round(v)) })) })
  }))
  server.registerTool('list_sizes', {
    description: 'Sizes of the stage from the measured drawing, in metres, each with how sure it is and where it comes from. Always pass that on: most are assumed. Works without the app.',
    inputSchema: z.object({ search: z.string().optional().describe('A code such as M2, or words from the name') }), annotations: READS,
  }, ({ search }) => answer(async () => say(sizes(await stage(), search))))
  server.registerTool('measure_distance', {
    description: 'The distance in the model between two lights or places. A light counts with its nearest point. The model is only as exact as the sizes it was built from, see list_sizes. Works without the app.',
    inputSchema: z.object({ from: spot, to: spot }), annotations: READS,
  }, ({ from, to }) => answer(async () => say(distance(await stage(), from, to))))
}
