// Writes the files of a stage: pnpm export [event] [stage] [folder]
import fs from 'node:fs';
import path from 'node:path';
import { buildStage, exportFiles } from '@stage/core';
import { findStage, main } from '@tools/events';
import './file-reader.ts';

/** Makes every export file of a stage with its default sizes. */
export const filesOf = async (event?: string, stage?: string) => { const found = await findStage(event, stage); return { ...found, files: await exportFiles(buildStage(found.placement.stage)) }; };

if (main(import.meta)) {
  const [event, stage, folder] = process.argv.slice(2), { files, exportsDir } = await filesOf(event, stage), out = path.resolve(folder ?? exportsDir);
  fs.mkdirSync(out, { recursive: true }); for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(out, name), data);
  console.log(`Wrote ${Object.keys(files).length} files to ${path.relative(process.cwd(), out) || '.'}`);
}
