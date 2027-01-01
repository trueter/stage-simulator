// What Windows shows about a program: its name in the Task Manager and in the firewall's question, and its version in the properties. Unreal writes its own name and version there.
import fs from 'node:fs'

const VERSION = 16, LANGUAGE = 0x0409, UNICODE = 0x04b0 // RT_VERSION, US English

/** Where a program keeps its version info: for every language the place of the entry, and of the info itself. */
function infoOf(exe: Buffer) {
  const pe = exe.readUInt32LE(0x3c); if (exe.toString('latin1', 0, 2) !== 'MZ' || exe.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('This is not a program of Windows')
  const more = pe + 24, lists = more + (exe.readUInt16LE(more) === 0x20b ? 112 : 96), sections = more + exe.readUInt16LE(pe + 20) // 64 or 32 bit
  const list = (n: number) => ({ at: exe.readUInt32LE(lists + n * 8), size: exe.readUInt32LE(lists + n * 8 + 4) })
  const signed = list(4), signature = lists + 4 * 8 // Unreal's small starter names a place for one, but other bytes stand there (seen with 5.9), and Windows calls it not signed
  if (signed.size && signed.at + 8 <= exe.length && exe.readUInt32LE(signed.at + 4) === 0x00020200) throw new Error('It is signed, and a change would break that')
  const inFile = (address: number) => {
    for (let i = 0, at = sections; i < exe.readUInt16LE(pe + 6); i++, at += 40) {
      const from = exe.readUInt32LE(at + 12), size = exe.readUInt32LE(at + 16); if (address >= from && address < from + size) return address - from + exe.readUInt32LE(at + 20)
    }
    throw new Error('Its resources lie outside the file')
  }
  const found: { entry: number; at: number; size: number }[] = [], { at: root, size } = list(2); if (!size) return { found, signature, checksum: more + 64 }
  const start = inFile(root)
  const walk = (folder: number, depth: number) => { // kind, then number, then language
    for (let i = 0, at = folder + 16; i < exe.readUInt16LE(folder + 12) + exe.readUInt16LE(folder + 14); i++, at += 8) {
      const to = exe.readUInt32LE(at + 4), next = start + (to & 0x7fffffff)
      if (depth === 0 && exe.readUInt32LE(at) !== VERSION) continue
      if (to >>> 31) walk(next, depth + 1); else found.push({ entry: next, at: inFile(exe.readUInt32LE(next)), size: exe.readUInt32LE(next + 4) })
    }
  }
  walk(start, 0); return { found, signature, checksum: more + 64 }
}

const padded = (bytes: Buffer) => Buffer.concat([bytes, Buffer.alloc(-bytes.length & 3)])
/** One block of a version info: its length, the length of its value, whether that is text, its name, the value and the blocks inside. */
function block(name: string, value: Buffer | string, inside: Buffer[] = []) {
  const text = typeof value === 'string', bytes = text ? Buffer.from(value && `${value}\0`, 'utf16le') : value, head = Buffer.alloc(6)
  const all = inside.reduce((before, one) => Buffer.concat([padded(before), one]), Buffer.concat([padded(Buffer.concat([head, Buffer.from(`${name}\0`, 'utf16le')])), bytes]))
  all.writeUInt16LE(all.length, 0); all.writeUInt16LE(text ? bytes.length / 2 : bytes.length, 2); all.writeUInt16LE(text ? 1 : 0, 4); return all
}

export function versionInfo(version: string, words: Record<string, string>) {
  const [a, b, c] = version.split('.').map(Number), number = [(a << 16 | b) >>> 0, (c << 16) >>> 0]
  const fixed = Buffer.alloc(52); [0xfeef04bd, 0x10000, ...number, ...number, 0x3f, 0, 0x40004, 1].forEach((n, i) => fixed.writeUInt32LE(n, i * 4)) // a program for Windows NT
  const language = Buffer.alloc(4); language.writeUInt16LE(LANGUAGE, 0); language.writeUInt16LE(UNICODE, 2)
  const strings = Object.entries({ ...words, FileVersion: version, ProductVersion: version }).map(([name, text]) => block(name, text))
  return block('VS_VERSION_INFO', fixed, [block('StringFileInfo', '', [block('040904b0', '', strings)]), block('VarFileInfo', '', [block('Translation', language)])])
}

/** Writes name and version into a program, in the place of what is there. */
export function writeInfo(file: string, version: string, words: Record<string, string>) {
  const exe = fs.readFileSync(file), info = versionInfo(version, words), { found, signature, checksum } = infoOf(exe); if (!found.length) throw new Error(`${file} has no version info`)
  for (const { entry, at, size } of found) {
    if (info.length > size) throw new Error(`The version info of ${file} has only ${size} bytes, and ${info.length} are needed`)
    exe.fill(0, at, at + size); info.copy(exe, at); exe.writeUInt32LE(info.length, entry + 4)
  }
  exe.fill(0, signature, signature + 8)
  exe.writeUInt32LE(0, checksum) // none, which Windows takes for a program. The old one would be wrong now
  fs.writeFileSync(file, exe)
}
