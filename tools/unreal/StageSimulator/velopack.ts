// Fetches the library of Velopack, which replaces the app with a newer version. Its own releases are the only source, and only this very file counts.
//   node velopack.ts [folder]     into ThirdParty/Velopack, or into another folder. Does nothing if it is there already
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { inflateRawSync } from 'node:zlib'

/** The packer, vpk, has to be of the same version. */
export const VELOPACK = '1.2.161'
const SHA256 = '31de8f2cf05a47bd5328a9f98b0c41aec1582156f6075f1058b26941f7f17c20', WANTED = { 'include/Velopack.h': 'Velopack.h', 'lib/velopack_libc_win_x64_msvc.dll': 'velopack.dll', 'lib/velopack_libc_osx.dylib': 'velopack.dylib', 'lib/velopack_libc_linux_x64_gnu.so': 'velopack.so' }

/** The files of a zip, by name, or only some of them. Enough for what we fetch: no zip64, no encryption. */
export function unzip(zip: Buffer, wanted: (name: string) => boolean = () => true) {
  const files = new Map<string, Buffer>(), end = zip.lastIndexOf('PK\u0005\u0006'), count = zip.readUInt16LE(end + 10)
  for (let i = 0, at = zip.readUInt32LE(end + 16); i < count; i++) {
    const way = zip.readUInt16LE(at + 10), size = zip.readUInt32LE(at + 20), [name, extra, comment] = [28, 30, 32].map(o => zip.readUInt16LE(at + o)), from = zip.readUInt32LE(at + 42)
    const body = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28), packed = zip.subarray(body, body + size)
    const its = zip.toString('utf8', at + 46, at + 46 + name); if (wanted(its)) files.set(its, way ? inflateRawSync(packed) : packed); at += 46 + name + extra + comment
  }
  return files
}

export async function fetchVelopack(folder = path.join(import.meta.dirname, 'ThirdParty', 'Velopack')) {
  const note = path.join(folder, 'version.txt'); if (fs.existsSync(note) && fs.readFileSync(note, 'utf8') === VELOPACK) return folder
  const answer = await fetch(`https://github.com/velopack/velopack/releases/download/${VELOPACK}/velopack_libc_${VELOPACK}.zip`); if (!answer.ok) throw new Error(`Velopack cannot be fetched: GitHub answers with ${answer.status}`)
  const zip = Buffer.from(await answer.arrayBuffer()), hash = createHash('sha256').update(zip).digest('hex'); if (hash !== SHA256) throw new Error(`This is not the Velopack that was checked: sha256 ${hash}`)
  const files = unzip(zip); fs.mkdirSync(folder, { recursive: true })
  for (const [from, to] of Object.entries(WANTED)) fs.writeFileSync(path.join(folder, to), files.get(from) ?? (() => { throw new Error(`Velopack has no ${from}`) })())
  fs.writeFileSync(note, VELOPACK); return folder // last, so that it is only there when all went well
}
if (import.meta.main) console.log(await fetchVelopack(process.argv[2]))
