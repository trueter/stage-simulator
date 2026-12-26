// Asks what rekordbox knows about a music file. Only `pnpm dev` on the computer with rekordbox can tell, see tools/rekordbox/serve.ts.
import type { SongParts } from '@stage/lights'

/** The beats and parts of the song, or nothing if nobody knows them. */
export async function askRekordbox(file: string): Promise<SongParts | null> {
  try {
    const answer = await fetch(`/rekordbox?file=${encodeURIComponent(file)}`); if (!answer.ok || !answer.headers.get('content-type')?.includes('json')) return null
    const song = await answer.json() as SongParts | null; return song?.parts.length ? song : null
  } catch { return null }
}
