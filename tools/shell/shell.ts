// Puts the frame of the page and a picture of the stage into index.html, so that people see both before any script arrives.
import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { page } from '../../packages/viewer/src/page.ts'
import { EVENTS, loadEvent } from '../events/src/index.ts'

/** The poster lies in the event's folder, once for wide and once for upright pictures. `pnpm poster <event>` makes both. */
export const POSTERS = { wide: { file: 'poster-wide.webp', width: 1440, height: 720 }, tall: { file: 'poster-tall.webp', width: 800, height: 1280 } }
/** The same moment for the Unreal app, which shows it while it starts. Unreal reads no webp. Only for a stage that opens, see show.ts. */
export const APP_POSTER = { file: 'poster-app.jpg', width: 1920, height: 1080 }

const HEAD = `<script>
if(/^#plan(-|$)/.test(location.hash))document.documentElement.classList.add('planning');
addEventListener('error',e=>{if(e.target.tagName==='SCRIPT'){document.getElementById('wait').className='failed';document.getElementById('doing').textContent='The stage could not be loaded. Check the connection and reload the page.'}},true);
</script>`

export function shell(): Plugin {
  let dir = ''
  return {
    name: 'stage-shell',
    configResolved(config) { dir = config.root },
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
