// The files a stage hands to other programs.
import type { Vector3 } from 'three'
import { outline, pixelsAlong } from './geometry.ts'
import { channelsOf, usesOf } from './find.ts'
import type { Fixture, Stage, StageDefinition } from './types.ts'

const rgb = (c: number) => '#' + c.toString(16).padStart(6, '0'), n3 = (v: number) => (Math.round(v * 1000) / 1000).toString()

const channelUse = (f: Fixture) => { const uses = usesOf(f), all = uses.join(' '); return f.kind === 'line' ? `${all} for every pixel` : uses.length < f.channels ? `${all} and ${f.channels - uses.length} not decided`.replace(/^ and /, '') : all }
export function csv(st: Stage) {
  const head = 'id,name,group,type,x_m,y_m,z_m,end_x_m,end_y_m,end_z_m,length_m,pixels,channels,universe,address,last_universe,last_channel,channel_use,colour'
  return [head, ...st.fixtures.map(f => {
    const a = f.pts[0], b = f.closed ? a : f.pts[f.pts.length - 1]
    return [f.id, `"${f.label}"`, f.group, f.spiral ? 'pixel spiral, centre to rim' : f.wrap ? f.note ?? `pixel strip, ${f.wrap} turns round the leg` : f.kind === 'line' ? (f.closed ? 'pixel line, closed' : 'pixel line') : f.kind === 'laser' ? `laser, ${f.channels} channels reserved` : f.note ?? (f.kind === 'machine' ? 'machine without light' : 'single RGB light'), ...[a.x, a.y, a.z, b.x, b.y, b.z, f.len].map(n3), f.px, f.channels, f.universe, f.address, f.lastUniverse, channelsOf(f).at(-1)!.to, `"${channelUse(f)}"`, rgb(f.color)].map((v, i) => i === 3 ? `"${v}"` : v).join(',')
  })].join('\n') + '\n'
}

export function svg(st: Stage) { // unfolded front layout, 100 units per metre
  const lights = st.fixtures.filter(f => f.px), all = lights.flatMap(f => f.flatPaths ? f.flatPaths.flat() : f.flat), m = 60, xs = all.map(p => p[0] * 100), ys = all.map(p => -p[1] * 100)
  const x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m, w = Math.max(...xs) + m - x0, h = Math.max(...ys) + m - y0, r1 = (v: number) => (Math.round(v * 10) / 10)
  const groups = [...new Set(lights.map(f => f.group))]
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(w)} ${r1(h)}" width="${r1(w)}" height="${r1(h)}">\n` + groups.map(g => `<g id="${g.replace(/\W+/g, '_')}" fill="none" stroke-width="3">\n` + lights.filter(f => f.group === g).map(f => {
    if (f.flatPaths) return `<g id="${f.id}" stroke="${rgb(f.color)}">` + f.flatPaths.map(q => `<path d="M${q.map(([x, y]) => r1(x * 100 - x0) + ' ' + r1(-y * 100 - y0)).join(' L')}"/>`).join('') + '</g>'
    const p = f.flat.map(([x, y]) => [r1(x * 100 - x0), r1(-y * 100 - y0)])
    return f.kind === 'line' ? `<path id="${f.id}" stroke="${rgb(f.color)}" d="M${p.map(v => v.join(' ')).join(' L')}${f.closed ? ' Z' : ''}"/>` : `<circle id="${f.id}" stroke="${rgb(f.color)}" cx="${p[0][0]}" cy="${p[0][1]}" r="${r1(Math.max(4, (f.size ?? 0) * 100))}"/>`
  }).join('\n') + '\n</g>').join('\n') + '\n</svg>\n'
}

export function surfacesObj(st: Stage) { // only the projection surfaces, sharing one texture through the atlas
  let out = '# Mapping surfaces in metres, y up. All parts share one texture layout (see the texture guide).\n', n = 1
  for (const m of st.meshes.filter(m => m.surface)) {
    const [u0, v0, w, h] = st.def.atlas![m.surface!].at, p = m.geo.attributes.position, u = m.geo.attributes.uv, k = m.geo.attributes.normal
    out += `o ${m.surface}\n`
    for (let i = 0; i < p.count; i++) out += `v ${n3(p.getX(i))} ${n3(p.getY(i))} ${n3(p.getZ(i))}\n`
    for (let i = 0; i < p.count; i++) out += `vt ${(u0 + u.getX(i) * w).toFixed(5)} ${(v0 + u.getY(i) * h).toFixed(5)}\n`
    for (let i = 0; i < p.count; i++) out += `vn ${n3(k.getX(i))} ${n3(k.getY(i))} ${n3(k.getZ(i))}\n`
    for (let i = 0; i < p.count; i += 3) out += 'f ' + [0, 1, 2].map(j => { const q = n + i + j; return `${q}/${q}/${q}` }).join(' ') + '\n'
    n += p.count
  }
  return out
}

export function atlasSvg(atlas: NonNullable<StageDefinition['atlas']>) {
  const S = 4096
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" font-family="sans-serif" fill="#fff"><rect width="${S}" height="${S}" fill="#111"/>` + Object.entries(atlas).map(([k, { at: [x, y, w, h], color }]) => {
    const X = x * S, Y = (1 - y - h) * S, W = w * S, H = h * S; let g = ''
    for (let i = 1; i < 8; i++) g += `<path d="M${X + W * i / 8} ${Y}v${H}M${X} ${Y + H * i / 8}h${W}" stroke="#fff" stroke-opacity=".3" stroke-width="3"/>`
    return `<rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="${color}"/>${g}<text x="${X + W / 2}" y="${Y + H / 2}" font-size="${150}" text-anchor="middle" dominant-baseline="middle">${k.replace('_', ' ')}</text><text x="${X + 24}" y="${Y + 80}" font-size="64">top left</text>`
  }).join('') + '</svg>\n'
}

// Every pixel's position, for a game engine or a pixel mapper. Metres, y up, right-handed (as in glTF; flip x for Unity).
export function layout(st: Stage): string {
  const at3 = (p: Vector3) => [p.x, p.y, p.z].map(v => Math.round(v * 1000) / 1000)
  return JSON.stringify({
    units: 'metres', up: 'y', towardsAudience: '+z', handedness: 'right', sizes: st.sizes,
    fixtures: st.fixtures.map(f => {
      const base: Record<string, any> = { id: f.id, name: f.label, group: f.group, kind: f.kind === 'line' ? 'pixels' : f.kind === 'laser' || f.kind === 'machine' ? f.kind : 'single', colour: rgb(f.color), universe: f.universe, address: f.address, channels: f.channels }
      if (f.uses) base.uses = f.uses; if (f.strength) base.strength = f.strength; if (f.run) base.strip = f.run; if (f.wrap) base.turns = f.wrap; if (f.facing) base.facing = at3(f.facing); if (f.spiral) Object.assign(base, { shape: 'spiral, centre to rim', centre: at3(f.spiral.centre), radius: f.spiral.r, turns: f.spiral.turns })
      if (f.kind !== 'line') return { ...base, position: at3(f.pts[0]), ...(f.paths ? { outlines: f.paths.map(p => p.map(at3)) } : {}) }
      const p = outline(f)
      return { ...base, length: Math.round(f.len * 1000) / 1000, path: p.map(at3), ...(f.copy ? { copy: outline({ pts: f.copy, closed: f.closed }).map(at3) } : {}), pixels: pixelsAlong(p, f.px, f.len).map(at3) }
    }),
  })
}
