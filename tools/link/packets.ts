// Writes what a program with Ableton Link sends, so that the tests need none. They were compared with real ones, which Ableton's own library sent (LinkPython-extern 1.3.0, on 26 December 2026).
import type { Timeline } from './link.ts'

const word = (name: string, data: Buffer) => { const b = Buffer.alloc(8); b.write(name, 'latin1'); b.writeUInt32BE(data.length, 4); return Buffer.concat([b, data]) }
const longs = (...all: number[]) => { const b = Buffer.alloc(all.length * 8); all.forEach((v, i) => b.writeBigInt64BE(BigInt(Math.round(v)), i * 8)); return b }
/** id and session: 16 hex digits. port: where the program answers for its clock. */
export function tell({ id, session, timeline: { long, beat, at }, port, kind = 1, lasts = 5 }: { id: string; session: string; timeline: Timeline; port: number; kind?: number; lasts?: number }) {
  const head = Buffer.concat([Buffer.from('_asdp_v\u0001', 'latin1'), Buffer.from([kind, lasts, 0, 0]), Buffer.from(id, 'hex')]); if (kind === 3) return head
  const door = Buffer.from([127, 0, 0, 1, port >> 8, port & 255]); return Buffer.concat([head, word('tmln', longs(long, beat, at)), word('sess', Buffer.from(session, 'hex')), word('stst', Buffer.alloc(17)), word('mep4', door)])
}
/** The answer to a question for the clock. asked: the question as it came. */
export const answerClock = (asked: Buffer, session: string, theirs: number) => Buffer.concat([Buffer.from('_link_v\u0001\u0002', 'latin1'), word('sess', Buffer.from(session, 'hex')), word('__gt', longs(theirs)), asked.subarray(9)])
