// Receives Art-Net and sACN light data and forwards it to Unreal, to the stage page and to a test page.
// Run: pnpm bridge [event] [stage] [--interface 192.168.1.20] [--http 8090] [--allow https://stage.example.com]   Then open http://localhost:8090
import { parseArgs } from 'node:util';
import { lightList } from './light-list.ts';
import { startBridge } from './server.ts';

const { values: { http, interface: iface, allow }, positionals: [event, stage] } = parseArgs({ allowPositionals: true, options: { http: { type: 'string', default: '8090' }, interface: { type: 'string' }, allow: { type: 'string', multiple: true, default: [] } } });
const list = await lightList(event, stage);
const bridge = await startBridge({ list, http: Number(http), interface: iface, allow: allow.map((a) => a.toLowerCase().replace(/\/+$/, '')), log: (t) => console.error(t) })
  .catch((e: unknown) => { const { code, message } = e as NodeJS.ErrnoException; console.error(code === 'EADDRINUSE' ? `Port ${http} is taken. Is another bridge running? Choose another port with --http.` : message); process.exit(1); });
console.log(`Lights of ${list.name}. Open http://localhost:${bridge.http}, or the stage page: Fixtures, Live light data.`);
setInterval(() => { const { artnet, sacn, seen, used } = bridge.stats(); console.log(`packets/s  Art-Net ${artnet}  sACN ${sacn}  universes seen ${seen} of ${used}`); }, 1000);
