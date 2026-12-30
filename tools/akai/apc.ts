// The outside of an Akai APC mini mk2, as a program sees it over MIDI: which lamps are on, and what it answers.
// Notes, channels and colours as people with a real one have written them down (https://forum.bome.com/t/new-akai-pro-apc-mini-mk2-initial-led-mapping-summary/4752, https://github.com/tstriker/akai-apc-mini-mk2),
// and as in Akai's document for its sister, the APC Key 25 mk2. Nothing of it was compared with a real APC mini mk2 yet.

/** The 128 colours of the pads, by the number that a note brings. */
const COLOURS = `
000000 1e1e1e 7f7f7f ffffff ff4c4c ff0000 590000 190000 ffbd6c ff5400 591d00 271b00 ffff4c ffff00 595900 191900
88ff4c 54ff00 1d5900 142b00 4cff4c 00ff00 005900 001900 4cff5e 00ff19 00590d 001902 4cff88 00ff55 00591d 001f12
4cffb7 00ff99 005935 001912 4cc3ff 00a9ff 004152 001019 4c88ff 0055ff 001d59 000819 4c4cff 0000ff 000059 000019
874cff 5400ff 190064 0f0030 ff4cff ff00ff 590059 190019 ff4c87 ff0054 59001d 220013 ff1500 993500 795100 436400
033900 005735 00547f 0000ff 00454f 2500cc 7f7f7f 202020 ff0000 bdff2d afed06 64ff09 108b00 00ff87 00a9ff 002aff
3f00ff 7a00ff b21a7d 402100 ff4a00 88e106 72ff15 00ff00 3bff26 59ff71 38ffcc 5b8aff 3151c6 877fe9 d31dff ff005d
ff7f00 b9b000 90ff00 835d07 392b00 144c10 0d5038 15152a 16205a 693c1c a8000a de513d d86a1c ffe126 9ee12f 67b50f
1e1e30 dcff6b 80ffbd 9a99ff 8e66ff 404040 757575 e0ffff a00000 350000 1ad000 074200 b9b000 3f3100 b35f00 4b1502`.trim().split(/\s+/)

/** Pads 0 to 63 from the bottom left, eight small buttons under them, eight at their right from the top, and Shift. Faders from the left. */
export const APC = { pads: 64, under: 100, right: 112, shift: 122, faders: 48, count: 9 } as const
const MAKER = 0x47, MODEL = 0x4f

/** Cuts a stream of MIDI bytes into messages. They may come in any pieces. */
export function midiReader(says: (message: number[]) => void) {
  let now: number[] = [], status = 0
  const long = (s: number) => (s & 0xf0) === 0xc0 || (s & 0xf0) === 0xd0 ? 2 : 3
  return (bytes: Iterable<number>) => {
    for (const b of bytes) {
      if (b >= 0xf8) continue // the clock may come in the middle of anything
      if (b === 0xf7) { if (now[0] === 0xf0) says([...now, b]); now = []; continue }
      if (b >= 0x80) { now = [b]; status = b < 0xf0 ? b : 0; continue }
      if (now[0] === 0xf0) { now.push(b); continue }
      if (!now.length) { if (!status) continue; now = [status] } // the same kind of message again, without saying so
      now.push(b); if (status && now.length === long(status)) { says(now); now = [] }
    }
  }
}

/** A lamp: its colour, how bright it is from 0 to 1, and how it moves. */
export interface Lamp { colour: string; bright: number; moves?: 'pulse' | 'blink' }
const OFF: Lamp = { colour: '000000', bright: 0 }, BRIGHT = [.1, .25, .5, .65, .75, .9, 1]

/** says: what the device answers to the program. */
export function createApc(says: (message: number[]) => void) {
  const lamps = new Map<number, Lamp>(), faders = Array.from({ length: APC.count }, () => 127)
  const button = (note: number) => (note >= APC.under && note < APC.under + 8) || (note >= APC.right && note < APC.right + 8)
  return {
    lamps, faders,
    /** What a program sends to it. */
    hear(m: number[]) {
      const kind = m[0] & 0xf0, channel = m[0] & 15, note = m[1]
      if (kind === 0x90 || kind === 0x80) {
        const v = kind === 0x80 ? 0 : m[2]
        if (note < APC.pads) lamps.set(note, v ? { colour: COLOURS[v], bright: BRIGHT[channel] ?? 1, moves: channel > 10 ? 'blink' : channel > 6 ? 'pulse' : undefined } : OFF)
        else if (button(note)) lamps.set(note, v ? { colour: note < APC.right ? 'ff2010' : '20ff40', bright: 1, moves: v === 2 ? 'blink' : undefined } : OFF)
        return
      }
      if (m[0] !== 0xf0) return
      if (m[1] === 0x7e && m[3] === 6 && m[4] === 1) { says([0xf0, 0x7e, m[2], 6, 2, MAKER, MODEL, 0, 0x19, 1, 0, 0, 0, ...Array.from({ length: 21 }, () => 0), 0xf7]); return } // who are you?
      if (m[1] !== MAKER || m[3] !== MODEL) return
      if (m[4] === 0x60) says([0xf0, MAKER, 0x7f, MODEL, 0x61, 0, APC.count, ...faders, 0xf7]) // hello: it answers with where its faders are
      else if (m[4] === 0x24) for (let i = 7; i + 8 < m.length; i += 8) { // from pad, to pad, and red, green and blue in two pieces each
        const [from, to] = [m[i], m[i + 1]], colour = [2, 4, 6].map(c => ((m[i + c] << 7 | m[i + c + 1]) & 255).toString(16).padStart(2, '0')).join('')
        for (let n = from; n <= Math.min(to, APC.pads - 1); n++) lamps.set(n, { colour, bright: 1 })
      }
    },
  }
}
