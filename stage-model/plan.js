// The planning drawing: the bare structure with its measurements, for the people who build it.
// It opens at #plan (also #plan-front, #plan-side, #plan-3d, #plan-list). It always shows the shared sizes, whatever the Setup sliders say.
import * as T from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { build, DEFAULTS as S } from './stage.js';

const $ = id => document.getElementById(id), V = (x, y, z) => new T.Vector3(x, y, z), root = document.documentElement;
const SHEETS = { plan: 'Plan', front: 'Front', side: 'Side', '3d': '3D', list: 'List' }, DATE = '22 Dec 2026';
let G, sheet = 'plan', ready = false;

// ---- The measurements ----
// kind: given = written on the SketchUp plan, or worked out from numbers written there; est = our estimate; clash = two sources disagree
function measure(st) {
  const p = st.plan, fx = S.gapF / 2, bx = S.gapB / 2, dz = p.dz, a = S.aW / 2, top = st.apex, h = S.postH, out = 1.22, yF = .02, st0 = V(p.sx0, S.sH, p.sz), deckF = p.deck1, inner = p.sx0 - p.sB / 2;
  const n = V(Math.cos(p.th), 0, Math.sin(p.th)), w = 2.44, rf = V(fx, 0, 0), rb = V(bx, 0, -dz), off = (v, k) => v.clone().multiplyScalar(k), PLAN = 'Written on the SketchUp plan', NOTES = 'Lights 2k27 notes';
  const M = [
    ['C', 'Containers'],
    ['C1', 'Apart at the audience end', 'given', PLAN + '.', { plan: [V(-fx, 0, 0), V(fx, 0, 0), V(0, 0, 3.4)] }],
    ['C2', 'Apart at the DJ end', 'given', PLAN + '.', { plan: [V(-bx, 0, -dz), V(bx, 0, -dz), V(0, 0, -.75)] }],
    ['C3', 'Length', 'est', 'Assumes standard 20 ft containers. The notes say 6 m.', { plan: [rf, rb, off(n, -.7)] }],
    ['C4', 'Height', 'est', 'Assumes standard 20 ft containers.', { front: [V(bx + n.x * w + .55, 0, -dz), V(bx + n.x * w + .55, S.cH, -dz), V(2.9, 0, 0)], '3d': [V(fx + n.x * w, 0, n.z * w), V(fx + n.x * w, S.cH, n.z * w), V(.5, 0, 0)] }],
    ['C5', 'Width', 'est', 'Assumes standard 20 ft containers.', { plan: [rf, rf.clone().addScaledVector(n, w), V(-Math.sin(p.th) * -.55, 0, Math.cos(p.th) * .55)] }],
    ['C6', 'Corner posts, height above the ground', 'est', 'Read off the perspective of the SketchUp picture. No number is written there. Depends on M2, see L1.', { front: [V(-fx, 0, 0), V(-fx, h, 0), V(-3.2, 0, 0)], side: [V(0, 0, 0), V(0, h, 0), V(0, 0, 3.4)], '3d': [V(-fx, 0, 0), V(-fx, h, 0), V(0, 0, .5)] }],
    ['C7', 'From the front corners back to the rear corners', 'est', 'Worked out from C1, C2 and C3.', { plan: [V(-bx, 0, 0), V(-bx, 0, -dz), V(-5.6, 0, 0)] }],
    ['M', 'Main pyramid'],
    ['M1', 'Base, width', 'given', 'Worked out from the plan: C1 less M3 and M4.', { plan: [V(-a, 0, p.az - a), V(a, 0, p.az - a), V(0, 0, -.75)] }],
    ['M2', 'Height, ground to top', 'est', 'Read off the perspective of the SketchUp picture. No number is written there. The notes point to a taller pyramid or lower posts, see L1.', { front: [V(0, 0, p.az), top, V(-2.15, 0, 0)], side: [V(0, 0, p.az), top, V(0, 0, -2.5)], '3d': [V(0, 0, p.az), top, V(0, 0, 0)] }],
    ['M3', 'Left container to the pyramid foot', 'given', PLAN + '. The plan has the pyramid 2 cm right of the middle. Our model centres it.', { plan: [V(-fx, 0, 0), V(-a, 0, 0), V(0, 0, 1.7)] }, 5.85],
    ['M4', 'Right pyramid foot to the container', 'given', PLAN + '.', { plan: [V(a, 0, 0), V(fx, 0, 0), V(0, 0, 1.7)] }, 5.81],
    ['M5', 'Leg, straight from foot to top', 'est', 'Worked out from M1 and M2, so it changes with M2.', { '3d': [V(-a, 0, p.az + a), top, V(0, 0, 0)] }],
    ['M6', 'Base, depth', 'est', 'Assumes a square base.', { side: [V(0, 0, p.az - a), V(0, 0, p.az + a), V(0, -.8, 0)] }],
    ['M7', 'Middle of the pyramid behind the line between the front corners', 'est', 'Read off the SketchUp picture.', { plan: [V(0, 0, 0), V(0, 0, p.az), V(2.9, 0, 0)] }],
    ['M8', 'Legs, thickness', 'est', 'Our guess, no source.', {}, .11],
    ['B', 'DJ booth'],
    ['B1', 'Width', 'given', PLAN + '.', { plan: [V(-S.bW / 2, 0, p.bz), V(S.bW / 2, 0, p.bz), V(0, 0, 1.7 - p.bz)] }],
    ['B2', 'Height', 'est', 'Our guess, no source.', { front: [V(S.bW / 2, 0, p.bz), V(S.bW / 2, S.bH, p.bz), V(.3, 0, 0)], side: [V(0, 0, p.bz), V(0, S.bH, p.bz), V(0, 0, 1)] }],
    ['B3', 'Depth', 'est', 'Our guess, no source.', { side: [V(0, S.bH, p.bz - p.bd), V(0, S.bH, p.bz), V(0, .45, 0)] }],
    ['B4', 'Booth front ahead of the line between the front corners', 'est', 'Read off the SketchUp picture.', { side: [V(0, 0, 0), V(0, 0, p.bz), V(0, -.8, 0)] }],
    ['K', 'Speakers'],
    ['K1', 'Stacks apart, middle to middle', 'est', 'Placed by eye after the pictures. The plan hangs its speakers from a beam instead.', { front: [V(-p.spx, 0, -.35), V(p.spx, 0, -.35), V(0, -.8, 0)] }],
    ['K2', 'Stack, height', 'est', 'Placed by eye after the pictures.', { front: [V(p.spx + .435, 0, -.35), V(p.spx + .435, p.stack, -.35), V(.35, 0, 0)] }],
    ['D', 'Front deck'],
    ['D1', 'Booth front to the deck', 'given', PLAN + '.', { plan: [V(0, 0, p.bz), V(0, 0, p.deck0), V(-3.1, 0, 0)], side: [V(0, 0, p.bz), V(0, 0, p.deck0), V(0, -.8, 0)] }],
    ['D2', 'Depth', 'given', PLAN + '.', { plan: [V(0, 1, p.deck0), V(0, 1, deckF), V(0, 0, 0)], side: [V(0, 0, p.deck0), V(0, 0, deckF), V(0, -.8, 0)] }],
    ['D3', 'Width', 'given', PLAN + '.', { plan: [V(-p.hw, 0, deckF), V(p.hw, 0, deckF), V(0, 0, 2.7)] }],
    ['D4', 'Height', 'est', 'Read off the pictures.', { front: [V(p.hw, 0, deckF), V(p.hw, S.deckH, deckF), V(.35, 0, 0)], side: [V(0, 0, deckF), V(0, S.deckH, deckF), V(0, 0, .5)], '3d': [V(p.hw, 0, deckF), V(p.hw, S.deckH, deckF), V(.3, 0, 0)] }],
    ['S', 'Small pyramids'],
    ['S1', 'Gap between the two, foot to foot', 'given', PLAN + '.', { plan: [V(-inner, 0, p.sz + p.sB / 2), V(inner, 0, p.sz + p.sB / 2), V(0, 0, .95)] }],
    ['S2', 'Base, width', 'est', 'Read off the SketchUp picture. Taken as square.', { plan: [V(inner, 0, p.sz + p.sB / 2), V(inner + p.sB, 0, p.sz + p.sB / 2), V(0, 0, .95)] }],
    ['S3', 'Height, ground to top', 'est', 'Read off the perspective of the SketchUp picture. No number is written there.', { front: [V(-p.sx0, 0, p.sz), V(-p.sx0, S.sH, p.sz), V(-2.35, 0, 0)], side: [V(0, 0, p.sz), V(0, S.sH, p.sz), V(0, 0, 2.7)], '3d': [V(p.sx0, 0, p.sz), st0, V(0, 0, 0)] }],
    ['S4', 'Tops apart', 'est', 'Worked out from S1 and S2. The notes say 6 m.', { front: [V(-p.sx0, S.sH, p.sz), st0, V(0, -S.sH - 1.6, 0)] }],
    ['S5', 'Leg, straight from foot to top', 'est', 'Worked out from S2 and S3.', { '3d': [V(-inner - p.sB, 0, p.sz + p.sB / 2), V(-p.sx0, S.sH, p.sz), V(0, 0, 0)] }],
    ['T', 'Tent'],
    ['T1', 'Rear sheet, from the rear corners to the ground edge', 'est', 'Read off the SketchUp picture, measured flat along the ground.', { plan: [V(bx, 0, -dz), V(bx, 0, -dz - 6), V(2.6, 0, 0)] }],
    ['T2', 'Rear sheet, width on the ground', 'est', 'Read off the SketchUp picture.', { plan: [st.flap[2], st.flap[3], V(0, 0, -.7)] }],
    ['W', 'Why Not sign'],
    ['W1', 'Diameter', 'clash', 'The production sheet says 0.80 m. The model draws it bigger, at 1.40 m.', { front: [V(-S.signD / 2, p.sunY, p.zs), V(S.signD / 2, p.sunY, p.zs), V(0, S.signD / 2 + .75, 0)] }, , '1.40 or 0.80'],
    ['W2', 'Middle of the sign above the ground', 'est', 'Placed by eye below the top of the pyramid.', { front: [V(0, 0, p.zs), V(0, p.sunY, p.zs), V(-.95, 0, 0)] }],
    ['L', 'Lines between the tops, straight'],
    ['L1', 'Pyramid top to a rear container post', 'clash', 'The notes say 6.50 m. That needs the pyramid top about 3.6 m above the posts. We drew 1.2 m, so M2 or C6 is probably wrong.', { '3d': [top, V(bx, h, -dz), V(0, 0, 0)] }, , 6.5],
    ['L2', 'Pyramid top to a front container post', 'clash', 'The notes say 8.50 m, which points the same way as L1.', { '3d': [top, V(fx, h, 0), V(0, 0, 0)] }, , 8.5],
    ['L3', 'Pyramid top to a small pyramid top', 'est', 'Worked out from our heights. The notes say 11.70 m.', { '3d': [top, V(-p.sx0, S.sH, p.sz), V(0, 0, 0)] }],
    ['L4', 'Front container post to a small pyramid top', 'est', 'Worked out from our heights. The notes say 10 m.', { '3d': [V(fx, h, 0), st0, V(0, 0, 0)] }],
  ];
  let part; const D = [];
  for (const [code, name, kind, why, at, fixed, alt] of M) { if (!kind) { part = name; continue; } const q = Object.values(at)[0], v = fixed ?? q[0].distanceTo(q[1]); D.push({ code, name, part, kind, why, at, v, text: typeof alt === 'string' ? alt : (kind === 'est' ? '≈' : '') + v.toFixed(2) + (alt ? ' ≠ ' + alt.toFixed(2) : '') }); }
  return D;
}
const FIRST = ['M2', 'C6', 'S3', 'D4', 'B2', 'W1'], KIND = { given: 'From the plan', est: 'Estimate', clash: 'Sources differ' };
const NAMES = { plan: [['Container', -7, 0, -2], ['Container', 7, 0, -2], ['Booth', 0, 2, .1], ['Deck', -3, 2, 8.4], ['Audience', 0, 0, 5]], front: [], side: [['Audience', 0, 1, 4.6]], '3d': [['Audience', 0, 0, 4.6]], list: [] };

// ---- The drawing ----
const DIRS = { plan: [V(1, 0, 0), V(0, 0, -1)], front: [V(1, 0, 0), V(0, 1, 0)], side: [V(0, 0, 1), V(0, 1, 0)] };
const BOX = { plan: [-10.4, 10.4, -14, 13.4], front: [-11.2, 11.4, -2.6, 6.5], side: [-11.6, 13, -2, 5.9], '3d': [-10.6, 10.6, -9, 9.5] }; // what a sheet shows at first
const view = {}, turn = { az: -.62, el: .5 }; let shifted = null, gl, scene, cam, dims, parts, size = [1, 1], drawn = 0, open = null, fixes = {};
try { fixes = JSON.parse(localStorage.getItem('stage-plan-fixes-1') || '{}') || {}; } catch {}
const axes = () => { if (DIRS[sheet]) return DIRS[sheet]; const { az, el } = turn, r = V(Math.cos(az), 0, Math.sin(az)), f = V(-Math.sin(az) * -Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)); return [r, r.clone().cross(f)]; };
function make() {
  const st = build(T, S); G = st.plan; dims = measure(st); scene = new T.Scene(); scene.background = new T.Color(0xffffff); cam = new T.OrthographicCamera(-1, 1, 1, -1, .1, 300);
  gl = new T.WebGLRenderer({ canvas: $('pc'), antialias: true }); parts = [];
  const tint = (n, c) => { const m = new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, toneMapped: false }); m.name = n; return m; };
  const mats = { wood: tint('wood', 0xf3e6d2), box: tint('box', 0xe6edf3), deck: tint('deck', 0xf8efe0), gear: tint('gear', 0xe4e2e6), sign: tint('sign', 0xffe3b3) };
  const line = (pts, width, color, dash) => { const g = new LineSegmentsGeometry(); g.setPositions(pts); const o = new LineSegments2(g, new LineMaterial({ color, linewidth: width, dashed: !!dash, dashSize: dash || 1, gapSize: dash ? dash * .7 : 1, toneMapped: false })); if (dash) o.computeLineDistances(); o.frustumCulled = false; scene.add(o); return o; };
  const solid = (geo, mat, x, width = 1.3) => { const m = new T.Mesh(geo, mats[mat]); m.frustumCulled = false; scene.add(m); parts.push({ o: m, x }, { o: line(new T.EdgesGeometry(geo, 28).attributes.position.array, width, 0x20262c), x }); };
  for (const sx of [-1, 1]) { const a = V(sx * S.gapF / 2, 0, 0), b = V(sx * S.gapB / 2, 0, -G.dz), n = V(sx * Math.cos(G.th), 0, Math.sin(G.th)), sh = new T.Shape([a, b, b.clone().addScaledVector(n, 2.44), a.clone().addScaledVector(n, 2.44)].map(p => new T.Vector2(p.x, -p.z))); solid(new T.ExtrudeGeometry(sh, { depth: S.cH, bevelEnabled: false }).rotateX(-Math.PI / 2), 'box', sx, 1.6); }
  const pick = [[/^container_.*_post/, 'wood'], [/^(main|small)_pyramid.*(pole|cap)/, 'wood'], [/^front_deck|^deck_edge|^deck_leg/, 'deck'], [/^booth_body/, 'wood'], [/^speaker_(sub|top)_/, 'gear'], [/^why_not_(back|fills)/, 'sign']];
  for (const m of st.meshes) { const k = pick.find(([r]) => r.test(m.name)); if (!k) continue; m.geo.computeBoundingBox(); const b = m.geo.boundingBox; solid(m.geo, k[1], b.max.x < -.3 && !m.name.startsWith('main') ? -1 : b.min.x > .3 ? 1 : 0); }
  // ground grid: one square is one metre
  const grid = [], bold = []; for (let i = -14; i <= 14; i++) (i % 5 ? grid : bold).push(i, 0, -14, i, 0, 14, -14, 0, i, 14, 0, i);
  parts.push({ o: line(grid, .6, 0xe3e9ee), only: ['plan', '3d'] }, { o: line(bold, .9, 0xcdd7df), only: ['plan', '3d'] }, { o: line([-40, 0, 0, 40, 0, 0], 1.6, 0x20262c), only: ['front'] }, { o: line([0, 0, -40, 0, 0, 40], 1.6, 0x20262c), only: ['side'] }, { o: line([0, .01, -13, 0, .01, 12.4], .9, 0x7f8d99, .35), only: ['plan'] });
  // the tent's edges, and the lines from the pyramid top to its corners, which also carry the light garland
  const tent = [], R = st.rim, F = st.flap, seg = (a, b) => tent.push(...a.toArray(), ...b.toArray()); R.forEach((p, i) => { seg(p, R[(i + 1) % 6]); seg(st.apex, p); }); seg(F[0], F[2]); seg(F[1], F[3]); seg(F[2], F[3]); seg(F[0], F[1]); parts.push({ o: line(tent, 1.1, 0x5f7486, .22) });
  gestures(); ready = true;
}
const place = () => { const b = BOX[sheet], [w, h] = size; return view[sheet] ??= { k: Math.min(w / (b[1] - b[0]), h / (b[3] - b[2])), x: (b[0] + b[1]) / 2, y: (b[2] + b[3]) / 2 }; };
const draw = () => { if (!drawn) drawn = requestAnimationFrame(() => { drawn = 0; paint(); }); };
function paint() {
  if (!ready || !root.classList.contains('planning') || sheet === 'list' && innerWidth < 900) return; const r = $('pc').parentElement.getBoundingClientRect(), W = r.width, H = r.height; if (W < 2 || H < 2) return;
  if (W !== size[0] || H !== size[1]) { size = [W, H]; for (const k in view) if (!view[k].moved) delete view[k]; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 3)); gl.setSize(W, H, false); }
  const at = sheet === 'list' ? 'plan' : sheet, keep = sheet; sheet = at; const v = place(), [R, U] = axes(), F = U.clone().cross(R), hw = W / 2 / v.k, hh = H / 2 / v.k; sheet = keep;
  cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.position.copy(R).multiplyScalar(v.x).addScaledVector(U, v.y).addScaledVector(F, -120); cam.up.copy(U); cam.lookAt(cam.position.clone().add(F)); cam.updateProjectionMatrix();
  for (const p of parts) p.o.visible = (!p.only || p.only.includes(at)) && !(at === 'side' && p.x === -1); // the side view is cut down the middle
  gl.render(scene, cam); const P = p => [(p.dot(R) - v.x) * v.k + W / 2, H / 2 - (p.dot(U) - v.y) * v.k]; notes(at, P, W, H, v.k);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), f1 = v => v.toFixed(1);
function notes(at, P, W, H, k) { // dimension lines and their labels, always the same size on the screen
  const z = $('pzoom').getBoundingClientRect(), c0 = $('ps').getBoundingClientRect(), zx = z.left - c0.left - 8, zy = z.top - c0.top - 8, inside = c => c.every(([x, y]) => x > 9 && x < W - 9 && y > (x < 260 ? 48 : 9) && y < H - 9 && !(x > zx && y > zy) && !(x < 110 && y > H - 40));
  const taken = [], out = [], tags = [], hits = (x, y, ux, uy, w) => { const c = []; for (let t = -w / 2 + 7; t <= w / 2 - 7 + .1; t += Math.max(6, (w - 14) / 5)) c.push([x + ux * t, y + uy * t]); return c; }, free = c => c.every(([x, y]) => taken.every(q => Math.hypot(q[0] - x, q[1] - y) > 15));
  const list = dims.filter(d => d.at[at]).map(d => { const [a, b, o] = d.at[at], A0 = P(a), B0 = P(b), A = P(a.clone().add(o)), B = P(b.clone().add(o)); return { d, A0, B0, A, B, len: Math.hypot(B[0] - A[0], B[1] - A[1]) }; }).sort((x, y) => (y.d === open) - (x.d === open) || x.len - y.len);
  let hidden = 0; const lines = list.flatMap(({ d, A, B, len }) => { const n = Math.ceil(len / 7) || 1; return Array.from({ length: n + 1 }, (_, i) => [A[0] + (B[0] - A[0]) * i / n, A[1] + (B[1] - A[1]) * i / n, d]); });
  const clear = (c, d) => c.every(([x, y]) => lines.every(q => q[2] === d || Math.hypot(q[0] - x, q[1] - y) > 9)); // a label never sits on another measurement's line
  for (const { d, A0, B0, A, B, len } of list) {
    if (len < 3) continue; const ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, fix = fixes[d.code], txt = fix ? '→ ' + (+fix).toFixed(2) : d.text, w = 15 + d.code.length * 7 + txt.length * 6.6;
    let tx = ux, ty = uy; if (tx < -.02 || Math.abs(tx) <= .02 && ty > 0) { tx = -tx; ty = -ty; }
    const tries = len > w + 14 ? [.5, .35, .65, .22, .78].map(t => t * len).filter(t => t > w / 2 + 5 && t < len - w / 2 - 5) : [len + w / 2 + 7, -w / 2 - 7]; let best;
    // on the line first, then beside it
    if (len <= w + 14) tries.unshift(len / 2, len * .15, len * .85); const short = len <= w + 14;
    const o = (A[0] - A0[0]) * -uy + (A[1] - A0[1]) * ux < -1 ? -14 : 14; for (const q of short ? [o, -o, 0] : [0, o, -o]) { for (const t of tries) { if (short && !q === (t >= 0 && t <= len)) continue; const x = A[0] + ux * t - uy * q, y = A[1] + uy * t + ux * q, c = hits(x, y, tx, ty, w); if (free(c) && inside(c) && clear(c, d)) { best = [x, y, c, t]; break; } } if (best) break; }
    const cls = `${d.kind}${d === open ? ' on' : ''}${fix ? ' fix' : ''}`, tick = ([x, y]) => `M${f1(x - 4 * (ux - uy) * .8)} ${f1(y - 4 * (uy + ux) * .8)}L${f1(x + 4 * (ux - uy) * .8)} ${f1(y + 4 * (uy + ux) * .8)}`;
    const ext = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < 8 ? '' : `M${f1(a[0] + (b[0] - a[0]) * 4 / l)} ${f1(a[1] + (b[1] - a[1]) * 4 / l)}L${f1(b[0] + (b[0] - a[0]) * 5 / l)} ${f1(b[1] + (b[1] - a[1]) * 5 / l)}`; };
    const E = best && best[3] > len ? [B[0] + ux * 7, B[1] + uy * 7] : B, S0 = best && best[3] < 0 ? [A[0] - ux * 7, A[1] - uy * 7] : A, vis = best && best[0] > 4 && best[0] < W - 4 && best[1] > 4 && best[1] < H - 4;
    let g = `<g class="dim ${cls}" data-c="${d.code}"><path class="e" d="${ext(A0, A)}${ext(B0, B)}"/><path class="l" d="M${S0.map(f1).join(' ')}L${E.map(f1).join(' ')}"/><path class="t" d="${tick(A)}${tick(B)}"/><path class="h" d="M${A.map(f1).join(' ')}L${B.map(f1).join(' ')}"/>`;
    if (best) { taken.push(...best[2]); tags.push(`<g class="dim ${cls}" data-c="${d.code}"><g transform="translate(${f1(best[0])} ${f1(best[1])}) rotate(${f1(Math.atan2(ty, tx) * 57.2958)})"><rect x="${-w / 2}" y="-8.500" width="${w}" height="17" rx="2"/><text y="4.500"><tspan class="c">${d.code}</tspan> ${txt}</text></g></g>`); }
    else if (A[0] + B[0] > 0 && A[0] + B[0] < 2 * W && A[1] + B[1] > 0 && A[1] + B[1] < 2 * H) hidden++; out.push(g + '</g>');
  }
  for (const [t, x, y, z] of NAMES[at]) { const [X, Y] = P(V(x, y, z)), c = hits(X, Y, 1, 0, t.length * 7 + 10); if (free(c)) { taken.push(...c); out.unshift(`<text class="n" x="${f1(X)}" y="${f1(Y + 4)}">${t}</text>`); } }
  $('ps').setAttribute('viewBox', `0 0 ${W} ${H}`); $('ps').innerHTML = out.join('') + tags.join('');
  const m = [1, 2, 5, 10].find(m => m * k > 44) ?? 10; $('pbar').style.width = m * k + 'px'; $('pbar').textContent = m + ' m'; $('pmore').hidden = !hidden; $('pmore').textContent = `Zoom in for ${hidden} more`;
}
function gestures() {
  const el = $('ps'), on = new Map(); let last, moved = 0;
  const zoom = (f, x, y) => { const v = place(), r = el.getBoundingClientRect(), dx = x - r.left - r.width / 2, dy = r.height / 2 - (y - r.top), k = Math.min(400, Math.max(8, v.k * f)); v.x += dx / v.k - dx / k; v.y += dy / v.k - dy / k; v.k = k; v.moved = true; draw(); };
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.clientX, e.clientY]); last = null; if (on.size === 1) moved = 0; });
  el.addEventListener('pointermove', e => { const p = on.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); on.set(e.pointerId, [e.clientX, e.clientY]); const v = place();
    if (on.size === 1) { if (moved < 5) return; if (sheet === '3d') { turn.az += dx * .008; turn.el = Math.max(.05, Math.min(1.5, turn.el + dy * .008)); } else { v.x -= dx / v.k; v.y += dy / v.k; v.moved = true; } draw(); }
    else { const [a, b] = [...on.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (last) { v.x -= (m[0] - last[1][0]) / v.k; v.y += (m[1] - last[1][1]) / v.k; zoom(d / last[0], ...m); } last = [d, m]; } });
  const up = e => { if (on.delete(e.pointerId) && !on.size && moved < 6 && e.type === 'pointerup') { const g = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.dim'); show(g ? g.dataset.c : null); } last = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), e.clientX, e.clientY); }, { passive: false });
  $('pin').onclick = $('pout').onclick = e => { const r = el.getBoundingClientRect(); zoom(e.currentTarget.id === 'pin' ? 1.5 : 1 / 1.5, r.left + r.width / 2, r.top + r.height / 2); }; $('pfit').onclick = () => { delete view[sheet]; if (sheet === '3d') Object.assign(turn, { az: -.62, el: .5 }); draw(); };
  new ResizeObserver(draw).observe(el);
}

// ---- One measurement, and what people found on site ----
const save = () => { try { localStorage.setItem('stage-plan-fixes-1', JSON.stringify(fixes)); } catch {} };
function show(code) {
  open = dims.find(d => d.code === code) ?? null; $('pcard').hidden = !open; for (const b of $('plist').querySelectorAll('button[data-c]')) b.setAttribute('aria-pressed', b.dataset.c === code); if (shifted) { shifted[0].y = shifted[1]; shifted = null; } draw(); if (!open) return;
  $('pc-t').textContent = `${open.code} · ${open.part}: ${open.name.toLowerCase().replace('dj', 'DJ')}`; $('pc-v').textContent = open.text + ' m'; $('pc-k').textContent = KIND[open.kind]; $('pc-k').className = 'tagk ' + open.kind; $('pc-w').textContent = open.why; $('pc-i').value = fixes[open.code] ?? '';
  const at = open.at[sheet]; if (!at || innerWidth >= 900) return; // the card covers the bottom of a phone screen, so slide the drawing up to keep this line in sight
  const v = place(), U = axes()[1], y = Math.min(...[at[0], at[1]].map(p => (p.clone().add(at[2]).dot(U)))), H = $('ps').getBoundingClientRect().height, lift = H / 2 - (y - v.y) * v.k + 24 - (H - $('pcard').offsetHeight); if (lift > 0) { shifted = [v, v.y]; v.y -= lift / v.k; draw(); }
}
function fixed() { const n = Object.keys(fixes).length; $('pcopy').hidden = !n; $('pcopy').textContent = n === 1 ? 'Copy 1 correction' : `Copy ${n} corrections`; for (const e of $('plist').querySelectorAll('[data-f]')) { const v = fixes[e.dataset.f]; e.textContent = v ? '→ ' + (+v).toFixed(2) : ''; } draw(); }
function list() {
  const row = (d, first) => `<li><button data-c="${d.code}"><b>${d.code}</b><span>${esc(first === true ? `${d.part}: ${d.name.toLowerCase()}` : d.name)}</span><span class="v ${d.kind}">${d.text}<i data-f="${d.code}"></i></span></button></li>`, parts = [...new Set(dims.map(d => d.part))];
  $('plist').innerHTML = `<h2>Please check these first</h2><p>They are estimates that decide the most, or sources that differ.</p><ul>${FIRST.map(c => row(dims.find(d => d.code === c), true)).join('')}</ul>` + parts.map(p => `<h2>${p}</h2><ul>${dims.filter(d => d.part === p).map(row).join('')}</ul>`).join('');
  $('plist').onclick = e => { const b = e.target.closest('button[data-c]'); if (!b) return; const d = dims.find(q => q.code === b.dataset.c); if (innerWidth >= 900 && !d.at[sheet] && Object.keys(d.at)[0]) location.hash = name(Object.keys(d.at)[0]); show(b.dataset.c); };
}
$('pc-x').onclick = () => show(null);
$('pc-i').oninput = e => { const v = parseFloat(e.target.value.replace(',', '.')); if (v > 0 && v < 100) fixes[open.code] = v; else delete fixes[open.code]; save(); fixed(); };
$('pc-i').onkeydown = e => { if (e.key === 'Enter') show(null); };
$('pcopy').onclick = async () => { const text = `Corrections to the Why Not 2027 stage drawing of ${DATE}\n` + dims.filter(d => fixes[d.code]).map(d => `${d.code} (${d.part}: ${d.name.toLowerCase().replace('dj', 'DJ')}) is ${(+fixes[d.code]).toFixed(2)} m. The drawing says ${d.text} m.`).join('\n'); let ok = true; try { await navigator.clipboard.writeText(text); } catch { ok = false; } $('ptext').hidden = ok; $('ptext').value = text; if (!ok) $('ptext').select(); $('pcopy').textContent = ok ? 'Copied, paste it in a message' : 'Select the text above and copy it'; setTimeout(fixed, 3000); };

// ---- Opening and closing ----
const name = s => s === 'plan' ? 'plan' : 'plan-' + s;
function route() {
  const h = location.hash.slice(1), s = h === 'plan' ? 'plan' : h.startsWith('plan-') && SHEETS[h.slice(5)] ? h.slice(5) : null, was = root.classList.contains('planning'); root.classList.toggle('planning', !!s);
  if (!s) { if (was) dispatchEvent(new Event('stage-shown')); return; }
  sheet = s; root.dataset.sheet = s; for (const a of $('psheets').children) a.setAttribute('aria-current', a.dataset.s === s ? 'page' : 'false');
  $('phint').textContent = { plan: 'From above, audience at the bottom', front: 'Seen from the audience', side: 'Cut down the middle, audience on the right', '3d': 'Drag to turn', list: '' }[s];
  if (!ready) { try { make(); list(); fixed(); } catch (e) { console.error(e); $('phint').textContent = 'The drawing could not start on this device.'; return; } } if (open && !open.at[s] && s !== 'list') show(null); draw();
}
$('psheets').innerHTML = Object.entries(SHEETS).map(([k, t]) => `<a href="#${name(k)}" data-s="${k}">${t}</a>`).join(''); $('pdate').textContent = DATE;
addEventListener('hashchange', route); route(); document.fonts?.ready.then(draw);
window.drawing = { paint, show, dims: () => dims, view, turn };
