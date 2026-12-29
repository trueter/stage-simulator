// Puts the frame of the page and a picture of the stage into index.html, so that people see both before any script arrives.
import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { page } from '../../packages/viewer/src/page.ts'
import { EVENTS, loadEvent } from '../events/src/index.ts'

/** The poster lies in the event's folder, once for wide and once for upright pictures. `pnpm poster <event>` makes both. */
export const POSTERS = { wide: { file: 'poster-wide.webp', width: 1440, height: 720 }, tall: { file: 'poster-tall.webp', width: 800, height: 1280 } }

/** With ?place= the page goes to another event at once, so the picture and the title of this one stay hidden. */
const HEAD = `<style>.away :is(#view picture,h1){visibility:hidden}</style>
<script>
if(new URLSearchParams(location.search).has('place'))document.documentElement.classList.add('away');
if(/^#(plan|wiring)(-|$)/.test(location.hash))document.documentElement.classList.add('planning');
addEventListener('error',e=>{if(e.target.tagName==='SCRIPT'){document.getElementById('wait').className='failed';document.getElementById('doing').textContent='The stage could not be loaded. Check the connection and reload the page.'}},true);
</script>`

export function shell(): Plugin {
  let dir = ''
  return {
    name: 'stage-shell',
    configResolved(config) { dir = config.root },
    /** The icons in the page may be shared only with their license beside them. */
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'icons-license.txt', source: fs.readFileSync(path.join(import.meta.dirname, '../../packages/viewer/src/icons-license.txt')) }) },
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        if (path.dirname(dir) !== EVENTS) return; const event = await loadEvent(path.basename(dir)), { stage } = event.stages[0], { wide, tall } = POSTERS
        const poster = [wide, tall].every(p => fs.existsSync(path.join(dir, p.file))) ? `<picture><source media="(max-aspect-ratio:11/20)" srcset="./${tall.file}"><img src="./${wide.file}" alt=""></picture>` : ''
        return html.replace('</head>', () => `${HEAD}\n</head>`).replace(/<body([^>]*)>/, (_, rest) => `<body${rest} class="loading" data-stage="${event.id}/${stage.id}">\n${page(event, stage, poster)}`)
      },
    },
  }
}
