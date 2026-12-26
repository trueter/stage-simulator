// Passes on to the page what programs share over Ableton Link. A page can't listen on the network itself, but `pnpm dev`, which serves it, can.
import type { ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { listenToLink } from './link.ts'
import type { LinkNow, LinkOptions } from './link.ts'

/** Where the page asks, see packages/viewer/src/link.ts. */
export const WHERE = '/link'

/** Listens only while a page wants to know. */
export function linkDesk(options: Partial<LinkOptions> = {}) {
  const pages = new Set<ServerResponse>(); let link: ReturnType<typeof listenToLink> | null = null
  const line = (n: LinkNow) => `data: ${JSON.stringify(n)}\n\n`
  return {
    get listens() { return link !== null },
    add(res: ServerResponse) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); pages.add(res); res.on('close', () => { pages.delete(res); if (!pages.size) { link?.stop(); link = null } })
      link ??= listenToLink({ ...options, says(n) { for (const p of pages) p.write(line(n)) } }); res.write(line(link.now()))
    },
  }
}
export function link(): Plugin {
  return { name: 'stage-link', apply: 'serve', configureServer(server) { const desk = linkDesk(); server.middlewares.use(WHERE, (_, res) => { desk.add(res) }) } }
}
