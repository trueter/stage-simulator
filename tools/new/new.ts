// Starts a new stage or event from the starter: pnpm new stage <event> <stage>   or   pnpm new event <event>
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { EVENTS, eventNames, main, ROOT, stop } from '@tools/events';

const camel = (id: string) => id.replace(/-(.)/g, (_, c: string) => c.toUpperCase()), title = (id: string) => id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());
const checkName = (id = '') => /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id) ? id : stop(`"${id}" does not work as a name. Use small letters, digits and hyphens, such as second-stage.`);
const edit = (file: string, change: (text: string) => string) => fs.writeFileSync(file, change(fs.readFileSync(file, 'utf8')));
const rename = (id: string) => (text: string) => text.replace("id: 'starter'", `id: '${id}'`).replace("title: 'Starter'", `title: '${title(id)}'`).replace(/^\/\/ The smallest .*\n/, '');

/** Adds a stage to the text of an event.ts. */
export function register(text: string, id: string) {
  const imports = [...text.matchAll(/^import .*;\n/gm)].at(-1), list = /stages: \[\n([\s\S]*?)^ {2}\],/m.exec(text); if (!imports || !list) return null;
  const after = imports.index + imports[0].length, end = list.index + list[0].length - '  ],'.length;
  return `${text.slice(0, after)}import ${camel(id)} from './stages/${id}/stage.ts';\n${text.slice(after, end)}    { stage: ${camel(id)}, at: [0, 60], heading: 90 }, // metres north and east on the map, and the direction from the stage to the audience\n${text.slice(end)}`;
}

export function newStage(event: string, id: string, events = EVENTS) {
  const dir = path.join(events, event, 'stages', id), file = path.join(events, event, 'event.ts'); if (fs.existsSync(dir)) stop(`${event} already has a stage "${id}".`);
  const text = register(fs.readFileSync(file, 'utf8'), id); if (!text) return stop(`Could not find the list of stages in ${file}.`);
  fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(path.join(EVENTS, 'starter/stages/starter/stage.ts'), path.join(dir, 'stage.ts')); edit(path.join(dir, 'stage.ts'), rename(id)); fs.writeFileSync(file, text);
}

export function newEvent(id: string, events = EVENTS) {
  const dir = path.join(events, id), from = path.join(EVENTS, 'starter'); if (fs.existsSync(dir)) stop(`There already is an event "${id}".`);
  fs.cpSync(from, dir, { recursive: true, filter: f => !['node_modules', 'dist', 'exports'].includes(path.basename(f)) });
  fs.renameSync(path.join(dir, 'stages/starter'), path.join(dir, 'stages/main-stage')); edit(path.join(dir, 'stages/main-stage/stage.ts'), rename('main-stage'));
  edit(path.join(dir, 'event.ts'), s => rename(id)(s).replace("import starter from './stages/starter/stage.ts'", "import mainStage from './stages/main-stage/stage.ts'").replace('stage: starter', 'stage: mainStage'));
  edit(path.join(dir, 'package.json'), s => s.replace('@events/starter', `@events/${id}`)); edit(path.join(dir, 'index.html'), s => s.replace('<title>Starter<', `<title>${title(id)}<`));
}

if (main(import.meta)) {
  const [kind, event, stage] = process.argv.slice(2), run = (command: string, ...args: string[]) => { if (spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' }).status) stop(`This did not work: ${command} ${args.join(' ')}`); };
  if (kind === 'event') { newEvent(checkName(event)); run('pnpm', 'install'); }
  else if (kind === 'stage' && eventNames().includes(event)) newStage(event, checkName(stage));
  else stop(kind === 'stage' ? `There is no event "${event ?? ''}". There are: ${eventNames().join(', ')}.` : 'Use: pnpm new stage <event> <stage>   or   pnpm new event <event>');
  const id = stage ?? 'main-stage'; run(process.execPath, 'tools/export/export.ts', event, id);
  console.log(`\nMade events/${event}/stages/${id}/stage.ts. See it with: pnpm dev ${event}`);
}
