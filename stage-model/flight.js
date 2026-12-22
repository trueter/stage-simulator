// The demo: one continuous camera flight from the afternoon to the next morning, without a cut.
// Only the clock and the camera follow this table. The lights, the laser and the disco balls keep their own pace.
import { SUNUP } from './world.js';
const PACE = 1.27, UP = SUNUP + 24; // PACE: how much faster the flight and the day pass than the seconds written below

const WAY = [ // seconds, clock, camera, looking at, lens
  [0, 15.7, [0, 1.6, 8.2], [0, 2.35, -2], 58],
  [8, 16.5, [-1.2, 1.7, 5.2], [.6, 2.5, -2], 58],
  [15, 16.95, [2.6, 1.7, 4.6], [5.5, 2.4, -2], 58],
  [21, 17.35, [7.2, 1.9, 7.2], [8.6, 2.7, -4], 56], // out between the right container and the small pyramid
  [28, 17.72, [10.4, 1.8, 13.5], [10.2, 3.1, 0], 54], // the sun sets behind the stage
  [35, 18.2, [9.6, 1.8, 18.5], [8.6, 3.2, 0], 54],
  [43, 19.05, [3.2, 1.7, 16], [0, 2.6, 0], 56],
  [50, 19.8, [0, 1.75, 10.4], [0, 3, 0], 60], // in again through the front
  [57, 20.5, [-.8, 1.5, 6.2], [.2, 3.5, -1], 62],
  [64, 21.2, [1.2, 1.7, 3.9], [-5.4, 1.9, -2.2], 60],
  [70, 21.9, [-1.3, 1.7, 3.2], [-5.9, 1.9, -2.4], 60],
  [77, 22.8, [-1.5, 1.6, 5], [0, 3.3, -1.5], 60],
  [84, 23.8, [0, 1.9, 3.3], [0, 3.7, -1.4], 60],
  [91, 25, [2.4, 1.6, 5.4], [0, 2.8, -1], 62],
  [98, 26.3, [0, 1.75, 9.6], [0, 2.9, -1], 60],
  [105, 27.8, [6.5, 1.6, 17], [0, 5, 0], 62],
  [112, 29.3, [12.5, 1.4, 20], [0, 15, 0], 68], // up to the Milky Way
  [119, 30.6, [11.5, 1.6, 13.5], [0, 4.5, 2], 64],
  [125, 31.2, [7.2, 1.8, 6.4], [0, 3, 2], 60],
  [131, UP - .22, [2.6, 1.75, 2.8], [-1.5, 2.4, 8], 58],
  [137, UP + .03, [-1.2, 1.7, 1.6], [-.2, 2.35, 9], 58], // the sun comes up along the mountain's edge
  [145, UP + .4, [-1.5, 1.7, 3.2], [.4, 2.5, 10], 56],
  [152, UP + .75, [-.3, 1.75, 8.2], [-.2, 3, 20], 56],
  [159, UP + 1.15, [-2.6, 2.4, 15.5], [-12, 3, 19], 56],
  [167, UP + 1.6, [-9, 3.2, 17], [0, 2.4, 0], 52],
  [173, UP + 1.9, [-10.5, 3.6, 17.5], [0, 2.4, 0], 50],
];
const SHOW = [ // from second, program, laser
  [0, 'Warm-up'], [11, 'Golden hour'], [26, 'Like the picture'], [41, 'Star wakes up'],
  [60, 'Triangles', { pattern: 'Fan', color: '#ff2a6a', beams: 11, spread: 60 }],
  [75, 'Heartbeat', { pattern: 'Scissors', color: '#ff2030', beams: 14, spread: 80 }],
  [88, 'Full power', { pattern: 'Wave', color: 'rainbow', beams: 20, spread: 95 }],
  [103, 'Deep night', { pattern: 'Cone', color: '#20d8c0', beams: 18, spread: 44 }],
  [120, 'First light'], [150, 'Warm-up'],
];
export const LONG = WAY.at(-1)[0] / PACE;

const T = WAY.map(w => w[0]), n = T.length;
// A curve through all points whose speed never jumps (a cubic spline, resting at both ends).
function spline(y) {
  const a = [0], b = [1], c = [0], d = [0], m = Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { const h = T[i] - T[i - 1], k = T[i + 1] - T[i]; a[i] = 1 / h; b[i] = 2 / h + 2 / k; c[i] = 1 / k; d[i] = 3 * ((y[i] - y[i - 1]) / h ** 2 + (y[i + 1] - y[i]) / k ** 2); }
  for (let i = 1; i < n - 1; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
  for (let i = n - 2; i > 0; i--) m[i] = (d[i] - c[i] * m[i + 1]) / b[i];
  return bend(y, m);
}
const bend = (y, m) => t => { let i = 0; while (i < n - 2 && t >= T[i + 1]) i++; const h = T[i + 1] - T[i], u = (t - T[i]) / h, v = 1 - u; return v * v * ((1 + 2 * u) * y[i] + u * h * m[i]) + u * u * ((3 - 2 * u) * y[i + 1] - v * h * m[i + 1]); };
// The same for the clock, but it can never run backwards.
function onward(y) {
  const s = T.slice(1).map((t, i) => (y[i + 1] - y[i]) / (t - T[i])); return bend(y, y.map((_, i) => i === 0 ? s[0] : i === n - 1 ? s[n - 2] : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i])));
}
const col = f => WAY.map(f), away = col(([, , p, l]) => l.map((v, i) => v - p[i])), turn = away.map(v => Math.atan2(v[0], v[2])); // the way it looks is kept as a turn and a tilt, so the camera pans evenly
for (let i = 1; i < n; i++) turn[i] = turn[i - 1] + Math.atan2(Math.sin(turn[i] - turn[i - 1]), Math.cos(turn[i] - turn[i - 1]));
const clock = onward(col(w => w[1])), px = spline(col(w => w[2][0])), py = spline(col(w => w[2][1])), pz = spline(col(w => w[2][2])), pan = spline(turn), tilt = spline(away.map(v => Math.atan2(v[1], Math.hypot(v[0], v[2])))), lens = spline(col(w => w[4]));

export function flight(sec) {
  const t = Math.min(T[n - 1], Math.max(0, sec * PACE)), p = [px(t), py(t), pz(t)], a = pan(t), e = tilt(t), c = SHOW.findLast(s => t >= s[0]);
  return { hour: clock(t), program: c[1], laser: c[2], p, look: [p[0] + 9 * Math.sin(a) * Math.cos(e), p[1] + 9 * Math.sin(e), p[2] + 9 * Math.cos(a) * Math.cos(e)], a, e, fov: lens(t) };
}
