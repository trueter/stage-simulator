// Writes down what a comparison has found: a page with the pictures side by side, and a short text for GitHub.
import type { RunChange } from './compare.ts'

/** Files are named from where the page is. Without before the picture is new, without after it is gone. */
export interface PictureChange { name: string; share: number; most: number; before?: string; after?: string; difference?: string }
export interface StageChange { stage: string; numbers: { lights: string[]; runs: RunChange[]; same: number } | null; pictures: { changes: PictureChange[]; same: number } }

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const howMuch = (p: PictureChange) => !p.before ? 'new' : !p.after ? 'gone' : !p.difference ? 'another size' : `${p.share < .001 ? 'under 0.1' : (p.share * 100).toFixed(1)} % of the points differ, by up to ${p.most} of 255`
const STYLE = 'body{margin:0;padding:24px;background:#14110f;color:#eee;font:16px/1.5 system-ui}h1,h2{font-weight:600}h3{margin:32px 0 8px;font-weight:600}small{color:#b5aca4;font-size:14px;font-weight:400}.three{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:12px}figure{margin:0}img{display:block;width:100%;height:auto}figcaption{color:#b5aca4;font-size:14px}li{margin:6px 0}'

export function report(stages: StageChange[]): { page: string; summary: string } {
  const page: string[] = [], summary: string[] = []
  for (const { stage, numbers, pictures: { changes, same } } of stages) {
    page.push(`<h1>${esc(stage)}</h1>`); summary.push(`### ${stage}`, '')
    if (numbers) {
      const { lights, runs } = numbers, all = [...lights, ...runs.map(r => `${r.name}: ${r.what.join('; ')}`)], line = all.length ? `Lights: ${count(runs.length, 'run')} changed, ${numbers.same} the same` : `Lights: all ${count(numbers.same, 'run')} the same`
      page.push(`<h2>${line}</h2>`, all.length ? `<ul>${all.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''); summary.push(`**${line}**`, '', ...all.map(t => `- ${esc(t)}`), '')
    }
    if (changes.length || same) {
      const line = changes.length ? `Pictures: ${changes.length} changed, ${same} the same` : `Pictures: all ${same} the same`; page.push(`<h2>${line}</h2>`); summary.push(`**${line}**`, '')
      if (changes.length) summary.push('| Picture | Change |', '| --- | --- |', ...changes.map(c => `| ${esc(c.name).replaceAll('|', '\\|')} | ${howMuch(c)} |`), '')
      for (const c of changes) page.push(`<h3>${esc(c.name)} <small>${howMuch(c)}</small></h3><div class="three">${([['Before', c.before], ['After', c.after], ['Difference, in white', c.difference]] as const).map(([what, file]) => file ? `<figure><a href="${esc(file)}"><img src="${esc(file)}" alt="${what}: ${esc(c.name)}" loading="lazy"></a><figcaption>${what}</figcaption></figure>` : '').join('')}</div>`)
    }
  }
  if (!stages.length) { page.push('<h1>Nothing to compare</h1>'); summary.push('Nothing to compare.') }
  return { page: `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Before and after</title><style>${STYLE}</style>${page.join('\n')}</html>\n`, summary: `${summary.join('\n')}\n` }
}
