// What rekordbox has found out about a song: its beats, its parts and how loud each part is. It keeps this in the files ANLZ0000.DAT and ANLZ0000.EXT, one pair for each song.
// The format is not official. It is described at https://pyrekordbox.readthedocs.io/en/latest/formats/anlz.html
// Works in a browser too: it takes the bytes, not a path.

export type PartName = 'intro' | 'up' | 'down' | 'verse' | 'bridge' | 'chorus' | 'outro'
/** at, until, fill: seconds. fill: where the part begins to lead into the next one. loud: 0 to 1, against the loudest part of the song. */
export interface Part { at: number; until: number; beats: number; name: PartName; fill?: number; loud?: number }
/** mood: how rekordbox judges the whole song. Only a high one has up and down, the others have verses and bridges. */
export interface Song { name: string; mood?: 'high' | 'mid' | 'low'; /** Seconds. */ beats: number[]; /** For each beat its place in the bar, 1 to 4. */ bar: number[]; bpm: number; parts: Part[] }

const CALM: Record<number, PartName> = { 1: 'intro', 2: 'verse', 3: 'verse', 4: 'verse', 5: 'verse', 6: 'verse', 7: 'verse', 8: 'bridge', 9: 'chorus', 10: 'outro' }
/** What the numbers of the parts mean depends on the mood of the song. */
const KINDS: Record<number, { mood: Song['mood']; parts: Record<number, PartName> }> = {
  1: { mood: 'high', parts: { 1: 'intro', 2: 'up', 3: 'down', 5: 'chorus', 6: 'outro' } },
  2: { mood: 'mid', parts: CALM },
  3: { mood: 'low', parts: CALM },
}
/** Files for a USB stick have their parts hidden behind this, plus the number of parts. Those on the computer don't. */
const MASK = [0xcb, 0xe1, 0xee, 0xfa, 0xe5, 0xee, 0xad, 0xee, 0xe9, 0xd2, 0xe9, 0xeb, 0xe1, 0xe9, 0xf3, 0xe8, 0xe9, 0xf4, 0xe1]
/** The waveform has this many values a second. */
const WAVE = 150

/** The sections of a file by their name. Of two with the same name the first one counts. */
function sections(file: Uint8Array) {
  const all = new Map<string, DataView>(), v = new DataView(file.buffer, file.byteOffset, file.byteLength)
  const name = (o: number) => String.fromCharCode(...file.subarray(o, o + 4))
  if (file.length < 12 || name(0) !== 'PMAI') throw new Error('This is not an analysis file of rekordbox.')
  for (let o = v.getUint32(4); o + 12 <= file.length;) {
    const long = v.getUint32(o + 8); if (long < 12 || o + long > file.length) break
    if (!all.has(name(o))) all.set(name(o), new DataView(file.buffer, file.byteOffset + o, long)); o += long
  }
  return all
}

function text(v: DataView) { let s = ''; for (let o = 16; o + 1 < v.byteLength; o += 2) s += String.fromCharCode(v.getUint16(o)); return s.replace(/\0+$/, '') }

/** dat and ext: the bytes of the two files. Without ext there are beats but no parts. */
export function readSong(dat: Uint8Array, ext?: Uint8Array): Song {
  const d = sections(dat), path = d.get('PPTH'), grid = d.get('PQTZ'), beats: number[] = [], bar: number[] = []; let tempo = 0
  if (grid) for (let i = 0, n = grid.getUint32(20), o = grid.getUint32(4); i < n && o + 8 <= grid.byteLength; i++, o += 8) { bar.push(grid.getUint16(o)); tempo += grid.getUint16(o + 2) / 100; beats.push(grid.getUint32(o + 4) / 1000) }
  const name = path ? text(path).replace(/^\?\//, '') : '', song: Song = { name, beats, bar, bpm: beats.length ? Math.round(tempo / beats.length * 100) / 100 : 0, parts: [] }
  const e = ext ? sections(ext) : undefined, found = e?.get('PSSI'); if (!found || beats.length < 2) return song

  const size = found.getUint32(12), count = found.getUint16(16), raw = new Uint8Array(found.buffer.slice(found.byteOffset + 18, found.byteOffset + found.byteLength))
  if ((raw[0] << 8 | raw[1]) > 3) raw.forEach((b, i) => { raw[i] = b ^ (MASK[i % MASK.length] + count & 255) })
  const s = new DataView(raw.buffer), last = s.getUint16(8), known = KINDS[s.getUint16(0)]; if (!known) return song
  song.mood = known.mood
  /** Beats count from 1. The last part may end behind the last known beat. */
  const time = (beat: number) => beats[beat - 1] ?? beats[beats.length - 1] + (beat - beats.length) * 60 / song.bpm
  const starts: { beat: number; name: PartName; fill?: number }[] = []
  for (let i = 0, o = 14; i < count && o + size <= raw.length; i++, o += size) { const kind = known.parts[s.getUint16(o + 4)]; if (kind) starts.push({ beat: s.getUint16(o + 2), name: kind, ...(raw[o + 21] ? { fill: s.getUint16(o + 22) } : {}) }) }
  song.parts = starts.map((p, i) => { const end = starts[i + 1]?.beat ?? last; return { at: time(p.beat), until: time(end), beats: end - p.beat, name: p.name, ...(p.fill === undefined ? {} : { fill: time(p.fill) }) } })

  const wave = e?.get('PWV3'); if (!wave) return song
  const from = wave.getUint32(4), values = wave.byteLength - from
  const loud = song.parts.map(p => { let sum = 0, n = 0; for (let i = Math.floor(p.at * WAVE); i < Math.min(values, p.until * WAVE); i++, n++) sum += wave.getUint8(from + i) & 31; return n ? sum / n : 0 }), most = Math.max(...loud)
  if (most > 0) song.parts.forEach((p, i) => { p.loud = Math.round(loud[i] / most * 100) / 100 })
  return song
}
