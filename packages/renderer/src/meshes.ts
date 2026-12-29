// The stage as the page draws it: one mesh per group and material, with the LED light worked out for every corner.
import * as T from 'three'
import { SPIRAL_START } from '@stage/core'
import type { Fixture, Mesh, Stage } from '@stage/core'
import type { Bake } from './bake.ts'

const rimPixel = (f: Fixture, p: T.Vector3) => { const { turns } = f.spiral!, a = (Math.atan2(p.y, p.x) / 6.28318 + 1) % 1, u = (Math.floor(turns - a) + a) / turns, r = SPIRAL_START; return Math.min(f.px - 1, Math.floor((r * u + (1 - r) * u * u / 2) / (r + (1 - r) / 2) * f.px)) } // the outermost LED next to a point on the rim

/** Materials that throw a shadow on every stage. */
const SHADOWS = ['tent', 'wood', 'wood_dark', 'speaker', 'person', 'skin', 'deck', 'cloud', 'steel', 'gear']

const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

/** Adds the meshes one by one. It stops now and then to say which share of the corners is done, so that a page can stay awake meanwhile. */
export function* addMeshes(root: T.Group, st: Stage, bake: Bake, M: (name: string) => T.Material, shadows: string[] = []): Generator<number, void> {
  const casts = new Set([...SHADOWS, ...shadows])
  const by = Object.fromEntries(st.fixtures.map(f => [f.id, f])), parts: Record<string, Mesh[]> = {}, o = new Float32Array(10), v = new T.Vector3()
  for (const m of st.meshes) {
    if (m.exportOnly || m.puffs || m.mat === 'mirror_ball') continue; const mat = m.draw?.material ?? m.mat, geo = m.draw?.shape ?? m.geo;
    (parts[m.group + '|' + mat] ??= []).push({ ...m, geo })
  }
  const N = 150, all = (N + 1) ** 2 + Object.values(parts).flat().reduce((a, m) => a + m.geo.attributes.position.count, 0); let done = 0
  for (const k in parts) {
    const list = parts[k], [group, mat] = k.split('|'), material = M(mat), n = list.reduce((a, m) => a + m.geo.attributes.position.count, 0), g = new T.BufferGeometry(), seen = new Map<string, Float32Array>(), widths = { position: 3, normal: 3, uv: 2, aE0: 4, aE1: 4, aSky: 2, aPx: 1, ...(material.userData.kind === 'petal' ? { aSp: 1 } : {}) }, A: Record<string, T.BufferAttribute> = {}
    for (const [a, w] of Object.entries(widths)) A[a] = new T.BufferAttribute(new Float32Array(n * w), w); let i = 0
    for (const m of list) {
      const { position: p, normal: q, uv: u } = m.geo.attributes, fx = by[m.fixture ?? ''], f = fx ? fx.first! : -1, rim = m.rim && fx?.spiral, small = m.flatLight || (m.fixture && !m.pixels), wood = mat === 'wood'
      if (small) {
        m.geo.computeBoundingSphere(); const c = m.geo.boundingSphere!.center
        if (m.thin) { const sum = new Float32Array(10); for (const n of AXES) { bake(c.x, c.y, c.z, n[0], n[1], n[2], o, true); for (let k = 0; k < 10; k++) sum[k] += o[k] / 3 } o.set(sum) } // leaves point everywhere: the light from all sides
        else bake(c.x, c.y, c.z + .15, 0, 0, 1, o)
      }
      for (let j = 0; j < p.count; j++, i++) {
        if (++done % 256 === 0) yield done / all
        const x = p.getX(j), y = p.getY(j), z = p.getZ(j), a = q.getX(j), b = q.getY(j), c = q.getZ(j)
        A.position.setXYZ(i, x, y, z); A.normal.setXYZ(i, a, b, c); A.uv.setXY(i, wood ? u.getX(j) * .3 + (i / 36 | 0) * .13 : u.getX(j), u.getY(j))
        if (!small) { const thin = m.thin || mat === 'tent', key = `${x} ${y} ${z} ${a} ${b} ${c} ${thin}`, known = seen.get(key); if (known) o.set(known); else { bake(x, y, z, a, b, c, o, thin); seen.set(key, o.slice()) } } // triangles that meet share a corner: work out its light once
        A.aE0.setXYZW(i, o[0], o[1], o[2], o[3]); A.aE1.setXYZW(i, o[4], o[5], o[6], o[7]); A.aSky.setXY(i, o[8], o[9]); A.aPx.setX(i, m.pixels && fx ? f + Math.min(m.pixels[j], fx.px - 1) : rim ? f + rimPixel(fx, v.set(x, y, z).applyMatrix4(rim.inv)) : f); if (A.aSp) A.aSp.setX(i, fx.px)
      }
    }
    for (const a in A) g.setAttribute(a, A[a]); const mesh = new T.Mesh(g, material); mesh.userData.mat = mat; mesh.castShadow = casts.has(mat); mesh.receiveShadow = true; mesh.userData.group = group; root.add(mesh); yield done / all
  }
  // ground: fine near the stage, coarse out to the hills
  { const g = new T.PlaneGeometry(2, 2, N, N), p = g.attributes.position, u = g.attributes.uv, E0 = new Float32Array(p.count * 4), E1 = new Float32Array(p.count * 4), S = new Float32Array(p.count * 2), Q = new Float32Array(p.count).fill(-1), w = (t: number) => { const a = Math.abs(t); return Math.sign(t) * (a < .86 ? a / .86 * 15 : 15 + ((a - .86) / .14) ** 3 * 330) }
    for (let i = 0; i < p.count; i++) { if (++done % 256 === 0) yield done / all; const x = w(p.getX(i)), z = w(p.getY(i)) + 2, far = Math.hypot(x, z) > 24; p.setXYZ(i, x, 0, z); u.setXY(i, x / 5, z / 5); if (far) { o.fill(0); o[8] = 1 } else bake(x, 0, z, 0, 1, 0, o); E0.set(o.subarray(0, 4), i * 4); E1.set(o.subarray(4, 8), i * 4); S[i * 2] = o[8]; S[i * 2 + 1] = o[9] }
    { const ix = g.index!.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t } } g.computeVertexNormals(); g.setAttribute('aE0', new T.BufferAttribute(E0, 4)); g.setAttribute('aE1', new T.BufferAttribute(E1, 4)); g.setAttribute('aSky', new T.BufferAttribute(S, 2)); g.setAttribute('aPx', new T.BufferAttribute(Q, 1)); g.computeBoundingSphere()
    const mesh = new T.Mesh(g, M('floor')); mesh.userData.mat = 'floor'; mesh.receiveShadow = true; mesh.userData.group = 'Floor'; root.add(mesh) }
  // clouds: soft puffs
  const cl = st.meshes.filter(m => m.puffs), n = cl.reduce((a, m) => a + m.puffs!.balls.length, 0); if (n) { const g = new T.IcosahedronGeometry(1, 1), c = new T.InstancedMesh(g, M('cloud'), n), E0: number[] = [], E1: number[] = [], S: number[] = [], Q: number[] = [], mm = new T.Matrix4(); let i = 0
    const p = g.attributes.position; for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); const k = 1 + .09 * Math.sin(v.x * 5 + 1) * Math.sin(v.y * 6 + 2) + .06 * Math.sin(v.z * 9 + v.x * 7); p.setXYZ(j, v.x * k, v.y * k, v.z * k) }
    for (const m of cl) { const { centre, balls } = m.puffs!; bake(centre.x, centre.y - .3, centre.z, 0, -.5, .86, o); for (const [x, y, z, r] of balls) { c.setMatrixAt(i++, mm.makeRotationY(i * 1.7).scale(v.set(r, r * .92, r)).setPosition(centre.x + x, centre.y + y, centre.z + z)); E0.push(...o.subarray(0, 4)); E1.push(...o.subarray(4, 8)); S.push(.55, 0); Q.push(by[m.fixture ?? '']?.first ?? -1) } }
    for (const [k, a, s] of [['aE0', E0, 4], ['aE1', E1, 4], ['aSky', S, 2], ['aPx', Q, 1]] as const) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(a), s)); c.castShadow = true; c.userData.group = cl[0].group; root.add(c) }
}
