// The planning drawing: the bare structure with its measurements, for the people who build it.
// It opens at #plan (also #plan-front, #plan-side, #plan-3d, #plan-list). It always shows the shared sizes, whatever the Setup sliders say.
import * as T from 'three';
import type { Vector3 } from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { buildStage, defaults, V } from '@stage/core';
import type { DrawingRow, StageDefinition } from '@stage/core';
import { measuring } from './measure.ts';
import type { SnapPoint } from './measure.ts';
import { esc } from './page.ts';

const SHEETS = { plan: 'Plan', front: 'Front', side: 'Side', '3d': '3D', list: 'List' }, KIND = { given: 'From the plan', est: 'Estimate', clash: 'Sources differ' };
type Sheet = keyof typeof SHEETS;
type Spot = [x: number, y: number];
interface Place { k: number; x: number; y: number; moved?: boolean }
interface Dim { code: string; name: string; part: string; kind: keyof typeof KIND | 'own'; why: string; at: Partial<Record<Sheet, [Vector3, Vector3, Vector3]>>; v: number; text: string; id?: number }

/** Turns a stage's list of measurements into numbers with their labels. */
function readings(rows: DrawingRow[]) {
  let part = ''; const D: Dim[] = [];
  for (const [code, name, kind, why = '', at = {}, fixed, alt] of rows) { if (!kind) { part = name; continue; } const q = Object.values(at)[0], v = fixed ?? q[0].distanceTo(q[1]); D.push({ code, name, part, kind, why, at, v, text: typeof alt === 'string' ? alt : (kind === 'est' ? '≈' : '') + v.toFixed(2) + (alt ? ' ≠ ' + alt.toFixed(2) : '') }); }
  return D;
}

/** Fills the drawing pages of one stage. */
export function drawingPage(def: StageDefinition, title: string, key: string) {
  const plan = def.drawing!, KEY = def.storage?.fixes ?? key, $ = (id: string) => document.getElementById(id) as any, root = document.documentElement;
  let sheet: Sheet = 'plan', ready = false;

  // ---- The drawing ----
  const DIRS: Partial<Record<Sheet, Vector3[]>> = { plan: [V(1, 0, 0), V(0, 0, -1)], front: [V(1, 0, 0), V(0, 1, 0)], side: [V(0, 0, 1), V(0, 1, 0)] };
  const view: Partial<Record<Sheet, Place>> = {}, turn = { az: -.62, el: .5 }; let shifted: [Place, number] | null = null, gl: T.WebGLRenderer, scene: T.Scene, cam: T.OrthographicCamera, dims: Dim[], parts: { o: T.Object3D; x?: number; only?: Sheet[]; points?: SnapPoint[] }[], size = [1, 1], drawn = 0, open: Dim | null = null, fixes: Record<string, number> = {}, tool: ReturnType<typeof measuring>;
  try { fixes = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  const axes = () => { const flat = DIRS[sheet]; if (flat) return flat; const { az, el } = turn, r = V(Math.cos(az), 0, Math.sin(az)), f = V(-Math.sin(az) * -Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)); return [r, r.clone().cross(f)]; };
  function make() {
    const S = defaults(def), st = buildStage(def, S); dims = readings(plan.measure(st, S)); scene = new T.Scene(); scene.background = new T.Color(0xffffff); cam = new T.OrthographicCamera(-1, 1, 1, -1, .1, 300);
    gl = new T.WebGLRenderer({ canvas: $('pc'), antialias: true }); parts = [];
    const tint = (n: string, c: number) => { const m = new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, toneMapped: false }); m.name = n; return m; };
    const mats = Object.fromEntries(Object.entries(plan.tones).map(([name, color]) => [name, tint(name, color)]));
    const line = (pts: ArrayLike<number>, width: number, color: number, dash?: number) => { const g = new LineSegmentsGeometry(); g.setPositions(pts as Float32Array); const o = new LineSegments2(g, new LineMaterial({ color, linewidth: width, dashed: !!dash, dashSize: dash || 1, gapSize: dash ? dash * .7 : 1, toneMapped: false })); if (dash) o.computeLineDistances(); o.frustumCulled = false; scene.add(o); return o; };
    // where a measurement by hand can snap to: the ends of every edge, and the middle of the longer ones
    const ends = (pts: ArrayLike<number>) => { const out: SnapPoint[] = []; for (let i = 0; i < pts.length; i += 6) { const a = V(pts[i], pts[i + 1], pts[i + 2]), b = V(pts[i + 3], pts[i + 4], pts[i + 5]); out.push({ p: a, kind: 'corner' }, { p: b, kind: 'corner' }); if (a.distanceTo(b) > .3) out.push({ p: a.clone().lerp(b, .5), kind: 'middle' }); } return out; };
    const solid = (geo: T.BufferGeometry, mat: string, x: number, width = 1.3) => { const m = new T.Mesh(geo, mats[mat]); m.frustumCulled = false; scene.add(m); const edges = new T.EdgesGeometry(geo, 28).attributes.position.array; parts.push({ o: m, x }, { o: line(edges, width, 0x20262c), x, points: ends(edges) }); };
    for (const { geo, tone, side, width } of plan.solids?.(st, S) ?? []) solid(geo, tone, side ?? 0, width);
    for (const m of st.meshes) { const part = plan.parts.find(([name]) => name.test(m.name)); if (!part) continue; m.geo.computeBoundingBox(); const b = m.geo.boundingBox!; solid(m.geo, part[1], b.max.x < -.3 && part[2] !== 'whole' ? -1 : b.min.x > .3 ? 1 : 0); }
    // ground grid: one square is one metre
    const grid: number[] = [], bold: number[] = []; for (let i = -14; i <= 14; i++) (i % 5 ? grid : bold).push(i, 0, -14, i, 0, 14, -14, 0, i, 14, 0, i);
    parts.push({ o: line(grid, .6, 0xe3e9ee), only: ['plan', '3d'] }, { o: line(bold, .9, 0xcdd7df), only: ['plan', '3d'] }, { o: line([-40, 0, 0, 40, 0, 0], 1.6, 0x20262c), only: ['front'] }, { o: line([0, 0, -40, 0, 0, 40], 1.6, 0x20262c), only: ['side'] }, { o: line([0, .01, -13, 0, .01, 12.4], .9, 0x7f8d99, .35), only: ['plan'] });
    for (const { points, width, color, dash } of plan.lines?.(st, S) ?? []) parts.push({ o: line(points, width, color, dash), points: ends(points) });
    const shown = (at: Sheet) => parts.filter(p => inSheet(p, at));
    tool = measuring({ el: $('ps'), key: KEY + '-measured', redraw: draw, solids: at => shown(at).flatMap(p => p.o instanceof T.Mesh && !(p.o instanceof LineSegments2) ? [p.o] : []), points: at => [...shown(at).flatMap(p => p.points ?? []), ...dims.flatMap(d => d.at[at]?.slice(0, 2).map((p): SnapPoint => ({ p, kind: 'mark' })) ?? [])] });
    gestures(); ready = true;
  }
  const inSheet = (p: { x?: number; only?: Sheet[] }, at: Sheet) => (!p.only || p.only.includes(at)) && !(at === 'side' && p.x === -1); // the side view is cut down the middle
  const place = (): Place => { const b = plan.box[sheet === 'list' ? 'plan' : sheet], [w, h] = size; return view[sheet] ??= { k: Math.min(w / (b[1] - b[0]), h / (b[3] - b[2])), x: (b[0] + b[1]) / 2, y: (b[2] + b[3]) / 2 }; };
  const draw = () => { if (!drawn) drawn = requestAnimationFrame(() => { drawn = 0; paint(); }); };
  function paint() {
    if (!ready || !root.classList.contains('planning') || sheet === 'list' && innerWidth < 900) return; const r = $('pc').parentElement!.getBoundingClientRect(), W = r.width, H = r.height; if (W < 2 || H < 2) return;
    if (W !== size[0] || H !== size[1]) { size = [W, H]; for (const k of Object.keys(view) as Sheet[]) if (!view[k]!.moved) delete view[k]; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 3)); gl.setSize(W, H, false); }
    const at: Sheet = sheet === 'list' ? 'plan' : sheet, keep = sheet; sheet = at; const v = place(), [R, U] = axes(), F = U.clone().cross(R), hw = W / 2 / v.k, hh = H / 2 / v.k; sheet = keep;
    cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.position.copy(R).multiplyScalar(v.x).addScaledVector(U, v.y).addScaledVector(F, -120); cam.up.copy(U); cam.lookAt(cam.position.clone().add(F)); cam.updateProjectionMatrix();
    for (const p of parts) p.o.visible = inSheet(p, at);
    gl.render(scene, cam); const P = (p: Vector3): Spot => [(p.dot(R) - v.x) * v.k + W / 2, H / 2 - (p.dot(U) - v.y) * v.k]; notes(at, P, W, H, v.k); tool.seen({ at: at as Exclude<Sheet, 'list'>, R, U, F, x: v.x, y: v.y, k: v.k, W, H });
  }
  const f1 = (v: number) => v.toFixed(1);
  function notes(at: Sheet, P: (p: Vector3) => Spot, W: number, H: number, k: number) { // dimension lines and their labels, always the same size on the screen
    const z = $('pzoom').getBoundingClientRect(), c0 = $('ps').getBoundingClientRect(), zx = z.left - c0.left - 8, zy = z.top - c0.top - 8, m0 = $('pm').getBoundingClientRect(), mx = m0.left - c0.left - 8, my = m0.bottom - c0.top + 8, inside = (c: Spot[]) => c.every(([x, y]) => x > 9 && x < W - 9 && y > (x < 260 ? 48 : 9) && y < H - 9 && !(x > zx && y > zy) && !(x > mx && y < my) && !(x < 110 && y > H - 40));
    const taken: Spot[] = [], out: string[] = [], tags: string[] = [], hits = (x: number, y: number, ux: number, uy: number, w: number) => { const c: Spot[] = []; for (let t = -w / 2 + 7; t <= w / 2 - 7 + .1; t += Math.max(6, (w - 14) / 5)) c.push([x + ux * t, y + uy * t]); return c; }, free = (c: Spot[]) => c.every(([x, y]) => taken.every(q => Math.hypot(q[0] - x, q[1] - y) > 15));
    const own = tool.made.map(({ id, at: sheet, a, b }): Dim => ({ id, code: '', name: '', part: '', why: '', kind: 'own', at: { [sheet]: [a, b, V(0, 0, 0)] }, v: 0, text: a.distanceTo(b).toFixed(2) }));
    const list = [...own, ...dims].filter(d => d.at[at]).map(d => { const [a, b, o] = d.at[at]!, A0 = P(a), B0 = P(b), A = P(a.clone().add(o)), B = P(b.clone().add(o)); return { d, A0, B0, A, B, len: Math.hypot(B[0] - A[0], B[1] - A[1]) }; }).sort((x, y) => +(y.d === open) - +(x.d === open) || +(y.d.kind === 'own') - +(x.d.kind === 'own') || x.len - y.len);
    let hidden = 0; const lines = list.flatMap(({ d, A, B, len }) => { const n = Math.ceil(len / 7) || 1; return Array.from({ length: n + 1 }, (_, i): [number, number, Dim] => [A[0] + (B[0] - A[0]) * i / n, A[1] + (B[1] - A[1]) * i / n, d]); });
    const clear = (c: Spot[], d: Dim) => c.every(([x, y]) => lines.every(q => q[2] === d || Math.hypot(q[0] - x, q[1] - y) > 9)); // a label never sits on another measurement's line
    for (const { d, A0, B0, A, B, len } of list) {
      if (len < 3) continue; const ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, fix = fixes[d.code], txt = fix ? '→ ' + (+fix).toFixed(2) : d.text, w = 15 + d.code.length * 7 + txt.length * 6.6 + (d.id ? 20 : 0);
      let tx = ux, ty = uy; if (tx < -.02 || Math.abs(tx) <= .02 && ty > 0) { tx = -tx; ty = -ty; }
      const tries = len > w + 14 ? [.5, .35, .65, .22, .78].map(t => t * len).filter(t => t > w / 2 + 5 && t < len - w / 2 - 5) : [len + w / 2 + 7, -w / 2 - 7]; let best: [number, number, Spot[], number] | undefined;
      // on the line first, then beside it
      if (len <= w + 14) tries.unshift(len / 2, len * .15, len * .85); const short = len <= w + 14;
      const o = (A[0] - A0[0]) * -uy + (A[1] - A0[1]) * ux < -1 ? -14 : 14; for (const q of short ? [o, -o, 0] : [0, o, -o]) { for (const t of tries) { if (short && !q === (t >= 0 && t <= len)) continue; const x = A[0] + ux * t - uy * q, y = A[1] + uy * t + ux * q, c = hits(x, y, tx, ty, w); if (free(c) && inside(c) && clear(c, d)) { best = [x, y, c, t]; break; } } if (best) break; }
      if (!best && d.id) best = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, hits((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, tx, ty, w), len / 2]; // what someone just measured always shows its number
      const cls = `${d.kind}${d === open ? ' on' : ''}${fix ? ' fix' : ''}`, tick = ([x, y]: Spot) => `M${f1(x - 4 * (ux - uy) * .8)} ${f1(y - 4 * (uy + ux) * .8)}L${f1(x + 4 * (ux - uy) * .8)} ${f1(y + 4 * (uy + ux) * .8)}`;
      const ext = (a: Spot, b: Spot) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < 8 ? '' : `M${f1(a[0] + (b[0] - a[0]) * 4 / l)} ${f1(a[1] + (b[1] - a[1]) * 4 / l)}L${f1(b[0] + (b[0] - a[0]) * 5 / l)} ${f1(b[1] + (b[1] - a[1]) * 5 / l)}`; };
      const E = best && best[3] > len ? [B[0] + ux * 7, B[1] + uy * 7] : B, S0 = best && best[3] < 0 ? [A[0] - ux * 7, A[1] - uy * 7] : A, vis = best && best[0] > 4 && best[0] < W - 4 && best[1] > 4 && best[1] < H - 4;
      let g = `<g class="dim ${cls}" data-c="${d.code}"><path class="e" d="${ext(A0, A)}${ext(B0, B)}"/><path class="l" d="M${S0.map(f1).join(' ')}L${E.map(f1).join(' ')}"/><path class="t" d="${tick(A)}${tick(B)}"/><path class="h" d="M${A.map(f1).join(' ')}L${B.map(f1).join(' ')}"/>`;
      if (best) { taken.push(...best[2]); tags.push(`<g class="dim ${cls}" data-c="${d.code}"><g transform="translate(${f1(best[0])} ${f1(best[1])}) rotate(${f1(Math.atan2(ty, tx) * 57.2958)})"><rect x="${-w / 2}" y="-8.500" width="${w}" height="17" rx="2"/>${d.id ? `<text x="-10" y="4.500">${txt} m</text><path class="t" d="M${w / 2 - 17} -3.500l7 7m0 -7l-7 7"/><rect class="x" data-x="${d.id}" x="${w / 2 - 26}" y="-14" width="28" height="28"><title>Remove this measurement</title></rect>` : `<text y="4.500"><tspan class="c">${d.code}</tspan> ${txt}</text>`}</g></g>`); }
      else if (A[0] + B[0] > 0 && A[0] + B[0] < 2 * W && A[1] + B[1] > 0 && A[1] + B[1] < 2 * H) hidden++; out.push(g + '</g>');
    }
    for (const [t, x, y, z] of (at === 'list' ? undefined : plan.names[at]) ?? []) { const [X, Y] = P(V(x, y, z)), c = hits(X, Y, 1, 0, t.length * 7 + 10); if (free(c)) { taken.push(...c); out.unshift(`<text class="n" x="${f1(X)}" y="${f1(Y + 4)}">${esc(t)}</text>`); } }
    $('ps').setAttribute('viewBox', `0 0 ${W} ${H}`); $('ps').innerHTML = out.join('') + tags.join('');
    const m = [1, 2, 5, 10].find(m => m * k > 44) ?? 10; $('pbar').style.width = m * k + 'px'; $('pbar').textContent = m + ' m'; $('pmore').hidden = !hidden; $('pmore').textContent = `Zoom in for ${hidden} more`;
  }
  function gestures() {
    const el = $('ps'), on = new Map<number, Spot>(); let last: [number, number[]] | null, moved = 0;
    const zoom = (f: number, x: number, y: number) => { const v = place(), r = el.getBoundingClientRect(), dx = x - r.left - r.width / 2, dy = r.height / 2 - (y - r.top), k = Math.min(400, Math.max(8, v.k * f)); v.x += dx / v.k - dx / k; v.y += dy / v.k - dy / k; v.k = k; v.moved = true; draw(); };
    el.addEventListener('pointerdown', (e: PointerEvent) => { el.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.clientX, e.clientY]); last = null; if (on.size === 1) moved = 0; });
    el.addEventListener('pointermove', (e: PointerEvent) => { const p = on.get(e.pointerId); if (!p) return tool.move(e); const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); on.set(e.pointerId, [e.clientX, e.clientY]); const v = place();
      if (on.size === 1) { if (moved < 5) return; tool.leave(); if (sheet === '3d') { turn.az += dx * .008; turn.el = Math.max(.05, Math.min(1.5, turn.el + dy * .008)); } else { v.x -= dx / v.k; v.y += dy / v.k; v.moved = true; } draw(); }
      else { const [a, b] = [...on.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (last) { v.x -= (m[0] - last[1][0]) / v.k; v.y += (m[1] - last[1][1]) / v.k; zoom(d / last[0], m[0], m[1]); } last = [d, m]; } });
    const up = (e: PointerEvent) => { if (on.delete(e.pointerId) && !on.size && moved < 6 && e.type === 'pointerup') { const hit = document.elementFromPoint(e.clientX, e.clientY), g = hit?.closest?.<SVGElement>('.dim'), measured = tool.tap(e, hit); if (!measured || open) show(g && !measured ? g.dataset.c! : null); } last = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => tool.leave()); el.addEventListener('wheel', (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), e.clientX, e.clientY); }, { passive: false });
    $('pin').onclick = $('pout').onclick = (e: any) => { const r = el.getBoundingClientRect(); zoom(e.currentTarget.id === 'pin' ? 1.5 : 1 / 1.5, r.left + r.width / 2, r.top + r.height / 2); }; $('pfit').onclick = () => { delete view[sheet]; if (sheet === '3d') Object.assign(turn, { az: -.62, el: .5 }); draw(); };
    new ResizeObserver(draw).observe(el);
  }

  // ---- One measurement, and what people found on site ----
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(fixes)); } catch {} };
  function show(code: string | null) {
    open = dims.find(d => d.code === code) ?? null; $('pcard').hidden = !open; for (const b of $('plist').querySelectorAll('button[data-c]')) b.setAttribute('aria-pressed', b.dataset.c === code); if (shifted) { shifted[0].y = shifted[1]; shifted = null; } draw(); if (!open) return;
    $('pc-t').textContent = `${open.code} · ${open.part}: ${open.name.toLowerCase().replace('dj', 'DJ')}`; $('pc-v').textContent = open.text + ' m'; $('pc-k').textContent = KIND[open.kind as keyof typeof KIND]; $('pc-k').className = 'tagk ' + open.kind; $('pc-w').textContent = open.why; $('pc-i').value = fixes[open.code] ?? '';
    const at = open.at[sheet]; if (!at || innerWidth >= 900) return; // the card covers the bottom of a phone screen, so slide the drawing up to keep this line in sight
    const v = place(), U = axes()[1], y = Math.min(...[at[0], at[1]].map(p => p.clone().add(at[2]).dot(U))), H = $('ps').getBoundingClientRect().height, lift = H / 2 - (y - v.y) * v.k + 24 - (H - $('pcard').offsetHeight); if (lift > 0) { shifted = [v, v.y]; v.y -= lift / v.k; draw(); }
  }
  function fixed() { const n = Object.keys(fixes).length; $('pcopy').hidden = !n; $('pcopy').textContent = n === 1 ? 'Copy 1 correction' : `Copy ${n} corrections`; for (const e of $('plist').querySelectorAll('[data-f]')) { const v = fixes[e.dataset.f]; e.textContent = v ? '→ ' + (+v).toFixed(2) : ''; } draw(); }
  function list() {
    const row = (d: Dim, first?: unknown) => `<li><button data-c="${d.code}"><b>${d.code}</b><span>${esc(first === true ? `${d.part}: ${d.name.toLowerCase()}` : d.name)}</span><span class="v ${d.kind}">${d.text}<i data-f="${d.code}"></i></span></button></li>`, parts = [...new Set(dims.map(d => d.part))];
    $('plist').innerHTML = `<h2>Please check these first</h2><p>They are estimates that decide the most, or sources that differ.</p><ul>${plan.first.map(c => row(dims.find(d => d.code === c)!, true)).join('')}</ul>` + parts.map(p => `<h2>${esc(p)}</h2><ul>${dims.filter(d => d.part === p).map(row).join('')}</ul>`).join('');
    $('plist').onclick = (e: any) => { const b = e.target.closest('button[data-c]'); if (!b) return; const d = dims.find(q => q.code === b.dataset.c)!, other = Object.keys(d.at)[0] as Sheet | undefined; if (innerWidth >= 900 && !d.at[sheet] && other) location.hash = name(other); show(b.dataset.c); };
  }
  $('pc-x').onclick = () => show(null);
  $('pc-i').oninput = (e: any) => { const v = parseFloat(e.target.value.replace(',', '.')); if (v > 0 && v < 100) fixes[open!.code] = v; else delete fixes[open!.code]; save(); fixed(); };
  $('pc-i').onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') show(null); };
  $('pcopy').onclick = async () => { const text = `Corrections to the ${title} stage drawing of ${plan.date}\n` + dims.filter(d => fixes[d.code]).map(d => `${d.code} (${d.part}: ${d.name.toLowerCase().replace('dj', 'DJ')}) is ${(+fixes[d.code]).toFixed(2)} m. The drawing says ${d.text} m.`).join('\n'); let ok = true; try { await navigator.clipboard.writeText(text); } catch { ok = false; } $('ptext').hidden = ok; $('ptext').value = text; if (!ok) $('ptext').select(); $('pcopy').textContent = ok ? 'Copied, paste it in a message' : 'Select the text above and copy it'; setTimeout(fixed, 3000); };

  // ---- Opening and closing ----
  const name = (s: string) => s === 'plan' ? 'plan' : 'plan-' + s;
  function route() {
    const h = location.hash.slice(1), s = (h === 'plan' ? 'plan' : h.startsWith('plan-') && h.slice(5) in SHEETS ? h.slice(5) : null) as Sheet | null, was = root.classList.contains('planning'); root.classList.toggle('planning', !!s);
    if (!s) { if (was) dispatchEvent(new Event('stage-shown')); return; }
    sheet = s; root.dataset.sheet = s; for (const a of $('psheets').children) a.setAttribute('aria-current', a.dataset.s === s ? 'page' : 'false');
    $('phint').textContent = { plan: 'From above, audience at the bottom', front: 'Seen from the audience', side: 'Cut down the middle, audience on the right', '3d': 'Drag to turn', list: '' }[s];
    if (!ready) { try { make(); list(); fixed(); } catch (e) { console.error(e); $('phint').textContent = 'The drawing could not start on this device.'; return; } } if (open && !open.at[s] && s !== 'list') show(null); draw();
  }
  $('psheets').innerHTML = Object.entries(SHEETS).map(([k, t]) => `<a href="#${name(k)}" data-s="${k}">${t}</a>`).join(''); $('pdate').textContent = plan.date;
  addEventListener('hashchange', route); route(); document.fonts?.ready.then(draw);
  Object.assign(window, { drawing: { paint, show, dims: () => dims, view, turn, measured: () => tool?.made } });
}
