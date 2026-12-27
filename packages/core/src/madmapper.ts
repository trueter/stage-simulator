// Every light as a MadMapper fixture, with its address: File > Import Fixtures... in MadMapper 6.1 or newer.
// The universes are those of the light list. That is right for sACN, where MadMapper counts from 1; for other outputs it counts from 0.
// The rules are at https://docs.madmapper.com/madmapper/6/14.-technical-notes/dmx:-import-export-from-svg
import type { Fixture, Point2, Stage } from './types.ts'

const PIXELS = 170, WIDTH = 1920, HEIGHT = 1080, EDGE = 20 // whole pixels in a universe, and the size of a new MadMapper project

/** The stretch of a line between two shares of its length. */
export function stretch(line: Point2[], from: number, to: number): Point2[] {
  const steps = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1])), length = steps.reduce((a, b) => a + b, 0), a = from * length, b = to * length, out: Point2[] = []; let done = 0
  const at = (i: number, d: number): Point2 => { const k = steps[i] ? d / steps[i] : 0; return [line[i][0] + (line[i + 1][0] - line[i][0]) * k, line[i][1] + (line[i + 1][1] - line[i][1]) * k] }
  steps.forEach((step, i) => {
    const end = done + step
    if (!out.length && (end > a || i === steps.length - 1)) out.push(at(i, a - done))
    if (out.length && done < b) out.push(end <= b ? line[i + 1] : at(i, b - done))
    done = end
  })
  return out
}

/** The parts of a strip that fit in one universe each. MadMapper would otherwise put pixels in the last two channels, which we leave empty. */
export function universeParts(f: Pick<Fixture, 'px' | 'universe' | 'address'>) {
  const parts: { from: number; pixels: number; universe: number; address: number }[] = []
  for (let from = 0, universe = f.universe, address = f.address; from < f.px; universe++, address = 1) { const pixels = Math.min(f.px - from, PIXELS - (address - 1) / 3); if (pixels > 0) parts.push({ from, pixels, universe, address }); from += pixels }
  return parts
}

/** All lights but the laser. It and the machines take no colours, so they are added in MadMapper by hand. A single light is a line with one pixel, on its first three channels. */
export function madmapperSvg(st: Stage) {
  const lights = st.fixtures.filter(f => f.kind !== 'laser' && f.kind !== 'machine'), all = lights.flatMap(f => f.flat), xs = all.map(p => p[0]), ys = all.map(p => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), scale = Math.min((WIDTH - 2 * EDGE) / (x1 - x0 || 1), (HEIGHT - 2 * EDGE) / (y1 - y0 || 1))
  const put = ([x, y]: Point2): Point2 => [WIDTH / 2 + (x - (x0 + x1) / 2) * scale, HEIGHT / 2 - (y - (y0 + y1) / 2) * scale], n2 = (v: number) => Math.round(v * 100) / 100
  const fixture = (id: string, line: Point2[], universe: number, address: number, pixels: number, thickness: number) => {
    const p = line.map(q => q.map(n2)), settings = `universe="${universe}" channel="${address}" fixture_type="${p.length === 2 ? 'fixture_line' : 'fixture_bezier'}" fixture_definition="Generic - LED Strip RGB" strip_length="${pixels}" thickness="${thickness}"`
    return p.length === 2 ? `<line id="${id}" x1="${p[0][0]}" y1="${p[0][1]}" x2="${p[1][0]}" y2="${p[1][1]}" ${settings}/>` : `<polyline id="${id}" points="${p.map(q => q.join(',')).join(' ')}" ${settings}/>`
  }
  const drawn = (f: Fixture) => {
    if (f.kind !== 'line') { const [x, y] = put(f.flat[0]); return [fixture(f.id, [[x - 4, y], [x + 4, y]], f.universe, f.address, 1, 8)] }
    const line = (f.closed ? [...f.flat, f.flat[0]] : f.flat).map(put), parts = universeParts(f)
    return parts.map((p, i) => fixture(f.id + (parts.length > 1 ? `_part_${i + 1}` : ''), parts.length > 1 ? stretch(line, p.from / f.px, (p.from + p.pixels) / f.px) : line, p.universe, p.address, p.pixels, 3))
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">\n` + [...new Set(lights.map(f => f.group))].map(g => `<g id="${g.replace(/\W+/g, '_')}" fill="none" stroke="#000">\n${lights.filter(f => f.group === g).flatMap(drawn).join('\n')}\n</g>`).join('\n') + '\n</svg>\n'
}
