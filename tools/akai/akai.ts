// An Akai APC mini mk2 on the screen, to practise with before there is a real one.
// Run: pnpm akai [event] [stage] [--http 8091] [--name "APC mini mk2 Control"]   Then open http://localhost:8091
import { parseArgs } from 'node:util'
import { stop } from '@tools/events'
import { lightList } from '../bridge/light-list.ts'
import { plugIn } from './cable.ts'
import { startAkai } from './server.ts'

const { values: { http, name }, positionals: [event, stage] } = parseArgs({ allowPositionals: true, options: { http: { type: 'string', default: '8091' }, name: { type: 'string' } } })
const list = await lightList(event, stage)
const akai = await startAkai({ list, http: Number(http), name, plug: plugIn })
  .catch((e: unknown) => { const { code, message } = e as NodeJS.ErrnoException; return stop(code === 'EADDRINUSE' ? `Port ${http} is taken. Is another virtual Akai running? Choose another port with --http.` : message) })
console.log(`The virtual Akai plays ${list.name}. Open http://localhost:${akai.http}`)
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { void akai.close().then(() => process.exit(0)) })
