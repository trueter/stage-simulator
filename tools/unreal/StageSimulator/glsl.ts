// Shaders that the page and the app share are written once, for Unreal, in Shaders/. This translates them for the page: node tools/unreal/StageSimulator/glsl.ts
// A const inside of a function goes, because WebGL wants it to be known beforehand. It knows only what those files use. Whole numbers become numbers with a point, except in loops, in lines that begin with an int, beside something that was declared as an int, and in the last argument of a function whose last one is an int.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Which file of the page has which shaders of the app. */
const PAGE = [{ to: '../../../events/afrikaburn-2027/extras/fire-shader.ts', from: ['Fire', 'Wood'] }, { to: '../../../events/afrikaburn-2027/extras/animal-shader.ts', from: ['Animals'] }, { to: '../../../packages/renderer/src/sea-shader.ts', from: ['Sea'] }]

/** From where to where the last argument of a call goes. from: its first bracket. */
function lastArgument(code: string, from: number): [number, number] {
  let deep = 0, start = from + 1
  for (let i = from; i < code.length; i++) if (code[i] === '(') deep++; else if (code[i] === ')' && !--deep) return [start, i]; else if (code[i] === ',' && deep === 1) start = i + 1
  return [start, start]
}

export function glsl(hlsl: string): string {
  const body = hlsl.slice(hlsl.indexOf('#pragma once') + '#pragma once'.length).trim(), ints = [...new Set([...body.matchAll(/\bint (\w+)(?!\w*\()|^\s*const int .*/gm)].flatMap(m => m[1] ?? [...m[0].matchAll(/(\w+) = /g)].map(n => n[1])))].join('|'), last = [...body.matchAll(/^\w+ (\w+)\([^)]*\bint \w+\)/gm)].map(m => m[1])
  const keep = (c: string) => c.replace(/(?<![\w.])(\d+)(?![\w.])/g, '$1\0') // marks whole numbers that stay so
  return body.split('\n').map(line => {
    const cut = line.search(/\/\/|\/\*\*/), remark = cut < 0 ? '' : line.slice(cut); let code = cut < 0 ? line : line.slice(0, cut)
    code = code.replace(/, (?:SamplerState )?\w+Sampler\b/g, '').replace(/\bTexture2DSample\(/g, 'texture2D(').replace(/\batan2\(/g, 'atan(').replace(/^(\s+(?:for \()?)const /, '$1').replace(/\bstatic const\b/g, 'const').replace(/\bfloat([234])\b/g, 'vec$1').replace(/\bint([234])\b/g, 'ivec$1').replace(/\blerp\(/g, 'mix(').replace(/\bfrac\(/g, 'fract(').replace(/\bTexture2D\b/g, 'sampler2D').replace(/\b(\w+)\.Load\(ivec3\((.*), 0\)\)/g, 'texelFetch($1, ivec2($2), 0\0)')
    code = code.replace(/(?<![\w.])(\d+e-?\d+|\d*\.\d+(?:e-?\d+)?|\d+\.)f\b/g, '$1').replace(/(?<![\w.])(\d+)f\b/g, '$1.')
    for (const name of last) for (let from = code.indexOf(`${name}(`); from >= 0; from = code.indexOf(`${name}(`, from + 1)) { const [start, end] = lastArgument(code, from + name.length); code = code.slice(0, start) + keep(code.slice(start, end)) + code.slice(end) }
    if (ints) code = code.replace(new RegExp(`(?<![\\w.])(?:${ints})(?: (?:[-+*/%<>]|[=!<>]=) \\d+(?![\\w.]))+`, 'g'), keep)
    code = code.replace(/ % \d+(?: [=!]= \d+)?/g, keep)
    const loop = /for \([^)]*\)/.exec(code)?.[0], whole = /^\s*(const )?int /.test(code), dot = (c: string) => c.replace(/(?<![\w.]|\de-)(\d+)(?![\w.\0])/g, '$1.')
    if (!whole) code = loop ? code.split(loop).map(dot).join(loop) : dot(code)
    return code.replaceAll('\0', '') + remark
  }).join('\n')
}

/** The files of the page, with what belongs into them. */
export function glslFiles(): [file: string, text: string][] {
  return PAGE.map(({ to, from }) => {
    const parts = from.map(name => `\nexport const ${name.toUpperCase()}_GLSL = \`${glsl(fs.readFileSync(new URL(`Shaders/${name}.ush`, import.meta.url), 'utf8'))}\`\n`)
    return [fileURLToPath(new URL(to, import.meta.url)), `// Made by tools/unreal/StageSimulator/glsl.ts from ${from.map(n => `Shaders/${n}.ush`).join(' and ')} of the Unreal app. Change it there and run that again.\n${parts.join('')}`]
  })
}

if (import.meta.main) for (const [file, text] of glslFiles()) { fs.writeFileSync(file, text); console.log(file) }
