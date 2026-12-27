// Hears what music programs share over Ableton Link. A page can't listen on the network itself: `pnpm dev`, which serves this page, does it and passes it on, see tools/link/serve.ts.
import type { LinkSays } from '@stage/lights'

export interface LinkOptions {
  /** What Link says, and the second of performance.now() at which it was so. */
  says(now: LinkSays & { problem: string }, at: number): void;
  /** Nobody passes it on any more. why: in words. */
  lost(why: string): void;
}
export function hearLink({ says, lost }: LinkOptions) {
  const from = new EventSource('/link'); let ever = false
  from.onmessage = ({ data }) => { ever = true; const n = JSON.parse(data), ago = Math.max(0, Math.min(1, (Date.now() - n.at) / 1000)); says(n, performance.now() / 1000 - ago) }
  from.onerror = () => { from.close(); lost(ever ? 'The connection to pnpm dev has ended. Start it again, then press Ableton Link.' : 'Ableton Link only works in the app, or on a page that pnpm dev runs on your own computer.') }
  return { stop() { from.close() } }
}
