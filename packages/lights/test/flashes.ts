// Counts flashes on its own, to check the limiter: the most often that a value rises by a tenth and falls again within any one second. It knows nothing of how the limiter works.
export function mostFlashes(values: { t: number; v: number }[], rise = .1) {
  let most = 0
  for (let a = 0; a < values.length; a++) {
    let low = values[a].v, high = low, up = false, n = 0
    for (let b = a; b < values.length && values[b].t < values[a].t + 1; b++) {
      const { v } = values[b]
      if (up) { high = Math.max(high, v); if (high - v >= rise) { up = false; low = v } } else { low = Math.min(low, v); if (v - low >= rise) { up = true; high = v; n++ } }
    }
    most = Math.max(most, n)
  }
  return most
}

/** Watches every colour of every group of pixels, and of all together. groups: which pixels belong to each. */
export function watcher(groups: number[][], weight: (i: number) => number) {
  const seen = groups.map(() => [[], [], []] as { t: number; v: number }[][])
  return {
    see(buf: Uint8Array, t: number) { groups.forEach((g, n) => { const all = g.reduce((s, i) => s + weight(i), 0) || 1; for (let c = 0; c < 3; c++) seen[n][c].push({ t, v: g.reduce((s, i) => s + (buf[i * 4 + c] / 255) ** 2 * weight(i), 0) / all }) }) },
    most: () => Math.max(...seen.flat().map(v => mostFlashes(v))),
    brightest: () => Math.max(...seen.flat().flat().map(s => s.v)),
  }
}
