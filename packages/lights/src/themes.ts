// A theme gives the lights other colours, see Theme in packages/core. The programs paint themselves, in run.ts, live-play.ts and tent.ts. This is for what has a colour of its own.
import type { Theme } from '@stage/core'

/** The colour of a laser, as in LASER_COLORS, in those of the theme. A rainbow has no colour that could be painted, so it becomes what the theme makes of white. */
export function paintWeb(web: string, theme: Theme | undefined): string {
  if (!theme?.paint) return web; const o = web === 'rainbow' ? [1, 1, 1] : [1, 3, 5].map(i => parseInt(web.slice(i, i + 2), 16) / 255); theme.paint(o); return '#' + o.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
}
