// Takes light data from tools/bridge. It only listens: nothing on this page is ever sent to the bridge or to a light.
//
// The bridge speaks first, in text: hello (which stage it runs for, and the key of its patch), then twice a second source (what arrives from the
// network). Frames are binary and come only after new packets. So an open connection is not taken for light: source says whether any arrives.

export const PORT = 8090
/** off, connecting, waiting for the first packet, live, dark (all light went to zero, perhaps because MadMapper's demo does that by itself), quiet (the source has stopped; the last light stays), mismatch (another stage or patch), lost (no connection; it tries again). */
export type LiveState = 'off' | 'connecting' | 'waiting' | 'live' | 'dark' | 'quiet' | 'mismatch' | 'lost'
export interface Patch { event: string; stage: string; key: string; size: number }
export interface Source { artnet: number; sacn: number; seen: number; used: number; quiet: number | null; /** Milliseconds since the last light went to zero while data goes on arriving. */ dark?: number | null; /** The data may come from MadMapper. */ madmapper?: boolean }
interface Socket { binaryType: string; onopen: unknown; onmessage: unknown; onclose: unknown; close(): void }
export interface LiveOptions {
  patch: Patch;
  /** Called when something to show has changed. */
  changed(): void;
  open?(url: string): Socket;
  page?: { protocol: string; hostname: string; origin: string };
  later?(f: () => void, ms: number): unknown; cancel?(timer: any): void;
}
const WAITS = [1, 2, 4, 8], SILENT = 3000, DARK = 500, DEMO = 25000 /* its blackouts take 9 or 20 seconds, see README.md. The same numbers are in LightReceiver.h */ // seconds between tries; milliseconds without a word from the bridge until the connection counts as lost
const isLocal = (host: string) => /^(localhost|127(\.\d+){3}|\[::1\]|.+\.localhost)$/.test(host)

export function createLive({ patch, changed, open = url => new WebSocket(url), page = globalThis.location, later = (f, ms) => setTimeout(f, ms), cancel = t => clearTimeout(t) }: LiveOptions) {
  let state: LiveState = 'off', port = PORT, socket: Socket | undefined, frame: Uint8Array | null = null, hello: Patch | undefined, source: Source | undefined, tries = 0, wait = 0, retry: unknown, watch: unknown, blocked = false, everOpen = false
  const go = (s: LiveState) => { state = s; changed() }
  const drop = () => { cancel(retry); cancel(watch); if (socket) { socket.onopen = socket.onmessage = socket.onclose = null; socket.close(); socket = undefined } frame = null; hello = source = undefined }
  const lose = () => { drop(); wait = WAITS[Math.min(tries++, WAITS.length - 1)]; retry = later(connect, wait * 1000); go('lost') }
  const alive = () => { cancel(watch); watch = later(lose, SILENT) }
  function fits() { return !!hello && hello.event === patch.event && hello.stage === patch.stage && hello.key === patch.key && hello.size === patch.size }
  function judge() { if (!hello) return; if (!fits()) { frame = null; return go('mismatch') } go(!frame || !source || source.quiet === null ? 'waiting' : source.quiet > 2000 ? 'quiet' : source.madmapper && (source.dark ?? 0) >= DARK && source.dark! < DEMO ? 'dark' : 'live') }
  function connect() {
    drop(); go('connecting'); blocked = false; let s: Socket
    try { s = socket = open(`ws://localhost:${port}/page`) } catch { blocked = true; return lose() } // a secure page may not be allowed to use a connection that is not
    s.binaryType = 'arraybuffer'; alive()
    s.onopen = () => { everOpen = true; alive() }
    s.onclose = lose
    s.onmessage = ({ data }: { data: unknown }) => {
      alive()
      if (typeof data !== 'string') { if (fits() && (data as ArrayBuffer).byteLength === patch.size) { const first = !frame; frame = new Uint8Array(data as ArrayBuffer); if (first) judge() } return }
      let m: any; try { m = JSON.parse(data) } catch { return }
      if (m?.type === 'hello') { tries = 0; hello = m; judge() } else if (m?.type === 'source') { source = m; judge() }
    }
  }
  return {
    get state() { return state }, get source() { return source }, get port() { return port },
    /** The light to show now, or null while the page's own program runs. */
    get frame() { return state === 'live' || state === 'dark' || state === 'quiet' ? frame : null },
    start(p = port) { port = p; tries = 0; everOpen = false; connect() },
    stop() { if (state === 'off') return; drop(); go('off') },
    /** The stage has been built again, perhaps with other sizes. */
    setPatch(p: Patch) { const fitted = fits(); patch = p; if (state === 'off') return; if (hello && !fitted && fits()) connect(); /* the bridge greets again with its last light */ else judge() },
    /** One or two sentences about the state, and what to do about it. */
    text(): string {
      const run = `pnpm bridge ${patch.event} ${patch.stage}`, names = source && [source.sacn && 'sACN', source.artnet && 'Art-Net'].filter(Boolean).join(' and ')
      switch (state) {
        case 'off': return 'Off. The page plays its own programs.'
        case 'connecting': return 'Connecting to the bridge…'
        case 'waiting': return 'Connected, but no light data has arrived yet. Until then the page plays its own program.'
        case 'dark': return 'All light data is at zero. MadMapper\'s demo does this by itself, for up to 20 seconds at a time. If you have a license, it is your show.'
        case 'live': return (source!.dark ?? 0) >= DARK ? `Live, but all light data has been at zero for ${Math.floor(source!.dark! / 1000)} seconds.` : `${names || 'Light data'} from ${source!.seen} of ${source!.used} universes, ${source!.sacn + source!.artnet} packets a second.`
        case 'quiet': return `No light data for ${Math.round(source!.quiet! / 1000)} seconds. The last light stays on.`
        case 'mismatch': return hello!.event !== patch.event || hello!.stage !== patch.stage ? `The bridge runs for ${hello!.event} / ${hello!.stage}. Start it for this stage: ${run}` : 'The bridge has other addresses than this page, so its light would land on the wrong pixels. If you changed sizes under Setup, go back to the original ones. Otherwise start the bridge again.'
        case 'lost': {
          const again = ` Trying again in ${wait} second${wait === 1 ? '' : 's'}.`; if (blocked) return `This browser does not let a page from ${page.origin} connect to a program on this computer. Open the stage with pnpm dev instead.`
          if (everOpen) return 'The bridge has stopped answering.' + again
          return `No bridge answers on port ${port}. Start it with: ${run}` + (isLocal(page.hostname) ? '' : ` --allow ${page.origin}`) + `.${again}`
        }
      }
    },
  }
}
export type Live = ReturnType<typeof createLive>
