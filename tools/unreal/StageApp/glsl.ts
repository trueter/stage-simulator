// Shaders that the page and the app share are written once, for Unreal, in Shaders/. This translates them for the page: node tools/unreal/StageApp/glsl.ts
// A const inside of a function goes, because WebGL wants it to be known beforehand. It knows only what those files use. Whole numbers become numbers with a point, except in loops and in lines that begin with an int.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Which file of the page has which shaders of the app. */
const PAGE = [{ to: '../../../events/afrikaburn-2027/extras/fire-shader.ts', from: ['Fire', 'Wood'] }]

export function glsl(hlsl: string): string {
  const body = hlsl.slice(hlsl.indexOf('#pragma once') + '#pragma once'.length).trim()
  return body.split('\n').map(line => {
    const cut = line.search(/\/\/|\/\*\*/), remark = cut < 0 ? '' : line.slice(cut); let code = cut < 0 ? line : line.slice(0, cut)
    code = code.replace(/^(\s+(?:for \()?)const /, '$1').replace(/\bstatic const\b/g, 'const').replace(/\bfloat([234])\b/g, 'vec$1').replace(/\bint([234])\b/g, 'ivec$1').replace(/\blerp\(/g, 'mix(').replace(/\bfrac\(/g, 'fract(')
    code = code.replace(/(?<![\w.])(\d+e-?\d+|\d*\.\d+(?:e-?\d+)?|\d+\.)f\b/g, '$1').replace(/(?<![\w.])(\d+)f\b/g, '$1.')
    const loop = /for \([^)]*\)/.exec(code)?.[0], whole = /^\s*(const )?int /.test(code), dot = (c: string) => c.replace(/(?<![\w.]|\de-)(\d+)(?![\w.])/g, '$1.')
    if (!whole) code = loop ? code.split(loop).map(dot).join(loop) : dot(code)
    return code + remark
  }).join('\n')
}

/** The files of the page, with what belongs into them. */
export function glslFiles(): [file: string, text: string][] {
  return PAGE.map(({ to, from }) => {
    const parts = from.map(name => `\nexport const ${name.toUpperCase()}_GLSL = \`${glsl(fs.readFileSync(new URL(`Shaders/${name}.ush`, import.meta.url), 'utf8'))}\`\n`)
    return [fileURLToPath(new URL(to, import.meta.url)), `// Made by tools/unreal/StageApp/glsl.ts from ${from.map(n => `Shaders/${n}.ush`).join(' and ')} of the Unreal app. Change it there and run that again.\n${parts.join('')}`]
  })
}

if (import.meta.main) for (const [file, text] of glslFiles()) { fs.writeFileSync(file, text); console.log(file) }
