// The lighting that is worked out once per corner of every surface:
// how much of the sky each point sees, and how strongly each light zone reaches it.
import { hitBlock } from '@stage/core';
import type { Stage } from '@stage/core';

export type Bake = (x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Float32Array, fabric?: boolean) => void;
export function baker(st: Stage, lights: number[][]): Bake {
  const L = new Float32Array(lights.flat()), nL = lights.length, blocks = st.blocks.map(b => ({ ...b, inv: b.m.clone().invert().elements }));
  const T3 = st.shades.map(([a, b, c]) => [a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z]);
  const dirs = Array.from({ length: 20 }, (_, i) => { const z = 1 - (i + .5) / 10, a = i * 2.39996, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; });
  const blocked = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
    for (const t of T3) { const px = dy * t[8] - dz * t[7], py = dz * t[6] - dx * t[8], pz = dx * t[7] - dy * t[6], det = t[3] * px + t[4] * py + t[5] * pz; if (Math.abs(det) < 1e-7) continue; const sx = x - t[0], sy = y - t[1], sz = z - t[2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue; const qx = sy * t[5] - sz * t[4], qy = sz * t[3] - sx * t[5], qz = sx * t[4] - sy * t[3], v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; if ((t[6] * qx + t[7] * qy + t[8] * qz) / det > .02) return true; }
    for (const b of blocks) if (hitBlock(b, x, y, z, dx, dy, dz) < 40) return true;
    return false;
  };
  return (x, y, z, nx, ny, nz, o, tent) => { // o: 8 zone strengths, the share of open sky, then candle light
    o.fill(0);
    for (let i = 0, k = 0; i < nL; i++, k += 5) {
      const dx = L[k] - x, dy = L[k + 1] - y, dz = L[k + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 110) continue;
      const c = dx * nx + dy * ny + dz * nz, cc = tent ? Math.abs(c) : c; if (cc <= 0) continue; const s = d2 + .035; o[L[k + 4]] += L[k + 3] * cc / (s * Math.sqrt(s));
    }
    for (const l of st.lamps) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 14) continue; const c = dx * nx + dy * ny + dz * nz; if (c > 0) { const s = d2 + .03; o[9] += .1 * c / (s * Math.sqrt(s)); } }
    if (tent) { o[8] = .55; return; }
    let vis = 0, sum = 0; x += nx * .04; y += ny * .04; z += nz * .04;
    for (const [dx, dy, dz] of dirs) { const c = dx * nx + dy * ny + dz * nz; if (c <= 0) continue; sum += c; if (dy < 0) vis += c * .35; else if (!blocked(x, y, z, dx, dy, dz)) vis += c; }
    o[8] = sum ? vis / sum : .4;
  };
}
