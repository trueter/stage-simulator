// Finds events and stages by name, for the command line tools.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { EventDefinition, Placement } from '@stage/core';

export const ROOT = path.resolve(import.meta.dirname, '../../..'), EVENTS = path.join(ROOT, 'events');
export const stop = (message: string): never => { console.error(message); process.exit(1); };
/** Was this file started from the command line? */
export const main = (meta: ImportMeta) => !!process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(meta.url);

export const eventNames = () => fs.readdirSync(EVENTS).filter(n => fs.existsSync(path.join(EVENTS, n, 'event.ts'))).sort();
export async function loadEvent(name: string): Promise<EventDefinition> {
  if (!eventNames().includes(name)) stop(`There is no event "${name}". There are: ${eventNames().join(', ')}.`);
  return (await import(pathToFileURL(path.join(EVENTS, name, 'event.ts')).href)).default;
}

export interface Found { event: EventDefinition; placement: Placement; dir: string; exportsDir: string }
const found = (event: EventDefinition, placement: Placement): Found => { const dir = path.join(EVENTS, event.id, 'stages', placement.stage.id); return { event, placement, dir, exportsDir: path.join(dir, 'exports') }; };

/** The stage with these names. Without a name: the first stage, and the first event that is not the starter. */
export async function findStage(eventName = eventNames().find(n => n !== 'starter') ?? 'starter', stageName?: string): Promise<Found> {
  const event = await loadEvent(eventName), placement = stageName ? event.stages.find(p => p.stage.id === stageName) : event.stages[0];
  return placement ? found(event, placement) : stop(`${eventName} has no stage "${stageName ?? ''}". It has: ${event.stages.map(p => p.stage.id).join(', ')}.`);
}

/** Every stage of one event, or of all events. */
export async function allStages(eventName?: string): Promise<Found[]> {
  const out: Found[] = []; for (const n of eventName ? [eventName] : eventNames()) { const event = await loadEvent(n); out.push(...event.stages.map(p => found(event, p))); } return out;
}
