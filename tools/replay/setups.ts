// What a picture or a video shows: where the camera is, which light, at what time. Everything that is left out is as on the page when it opens.
import type { EventDefinition, Placement } from '@stage/core'
import { createSky } from '@stage/core'
import { EVENING } from '@stage/lights'

export interface Setup {
  name: string;
  view?: string;
  /** A light program by its name. */
  light?: string;
  /** Plays live instead: a level or a moment, one of the level's looks, and a set of colours, by their names. */
  live?: string; look?: string; mood?: string; bpm?: number;
  /** What the stage wears, by the name of the theme. */
  theme?: string;
  /** The hour of the day, 0 to 24. */
  hour?: number;
  /** Seconds that the lights and the people have played before the picture, or before the video begins. */
  at?: number;
  /** The demo flight from this second on. It brings its own camera, light and hour. */
  demo?: number;
  /** Parts of the stage that are hidden, such as Crowd. */
  hide?: string[];
}
/** at: seconds. hour: night, when the lights count. bpm: a usual one for house. */
export const USUAL = { at: 10, hour: 22, bpm: 126 }

/** Pictures that share a page: they differ only in what does not depend on what the page showed before. */
export type Batch = Setup[]

/** The pictures that are compared after every change: all views, all light programs, the times of day, and what can be played live. */
export function standard(event: EventDefinition, { stage, heading }: Placement): Batch[] {
  const views = Object.entries(stage.views ?? {}), names = views.length ? views.map(([n]) => n) : ['Front'], first = names[0], wide = names.includes('Outside') ? 'Outside' : first, programs = stage.show?.programs ?? EVENING, live = stage.show?.live
  return [[
    ...names.map((view): Setup => ({ name: `View ${view}`, view, hour: stage.views?.[view]?.hour })),
    ...programs.slice(1).map((p): Setup => ({ name: `Light ${p.name}`, view: first, light: p.name })),
    ...createSky(event.site, heading).moments.map(([hour, name]): Setup => ({ name: `Time ${name}`, view: wide, hour })),
  ], ...live ? [...live.levels.flatMap(l => l.looks.map((k): Setup => ({ name: `Live ${l.name}, ${k.name}`, view: first, live: l.name, look: k.name }))), ...live.moments.map((m): Setup => ({ name: `Live ${m.name}`, view: first, live: m.name }))].map(s => [s]) : [], ...(stage.show?.themes ?? []).slice(1).map(({ name }): Batch => [{ name: `Theme ${name}`, view: first, theme: name }])]
}

/** Says what is wrong with a setup, or nothing. */
export function mistake({ stage }: Placement, s: Setup): string {
  const wrong = (what: string, name: string | undefined, all: string[]) => name === undefined || all.includes(name) ? '' : `There is no ${what} "${name}". There are: ${all.join(', ')}.`, live = stage.show?.live, level = live?.levels.find(l => l.name === s.live)
  if (s.live !== undefined && !live) return 'This stage has nothing to play live.'
  if ((s.look ?? s.mood) !== undefined && s.live === undefined) return 'A look and a mood need --live.'
  if (s.demo !== undefined && !stage.show?.flight) return 'This stage has no demo flight.'
  if (s.demo !== undefined && (s.view ?? s.light ?? s.live ?? s.hour) !== undefined) return 'The demo flight brings its own camera, light and hour.'
  if (s.look !== undefined && live?.moments.some(m => m.name === s.live)) return `${s.live} has no looks to choose from.`
  return wrong('theme', s.theme, stage.show?.themes?.map(t => t.name) ?? []) || wrong('view', s.view, Object.keys(stage.views ?? { Front: 0 })) || wrong('light program', s.light, (stage.show?.programs ?? EVENING).map(p => p.name)) || wrong('level or moment', s.live, [...live?.levels ?? [], ...live?.moments ?? []].map(l => l.name)) || wrong('look', s.look, level?.looks.map(l => l.name) ?? []) || wrong('mood', s.mood, live?.moods.map(m => m.name) ?? [])
}
