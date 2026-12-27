// Play the drums: tap one in the picture, use the buttons, or press 1 to 6. Every beat sounds and sends a ring of light out through the trees.
import { Vector3 } from 'three'
import type { MakeExtra } from '@stage/viewer'
import { hit } from '../stages/prayer-tree/show.ts'
import type { Plan } from '../stages/prayer-tree/stage.ts'

const NOTES = [146.8, 293.7, 110, 164.8, 349.2, 220] // a minor scale, the lowest on the big drums in front

export const playDrums: MakeExtra = () => ({ scene, $, css, box: edges }) => {
  let sound: AudioContext | undefined; const pads = () => (scene.stage.plan as Plan).pads
  function ring(pad: number) { // a soft metal tone: the note, its octave and the fifth above
    sound ??= new AudioContext(); void sound.resume(); const t = sound.currentTime + .005
    for (const [k, loud, long] of [[1, .32, 2.6], [2, .13, 1.7], [3, .06, .9]]) { const o = sound.createOscillator(), g = sound.createGain(); o.frequency.value = NOTES[pad] * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + .006); g.gain.exponentialRampToValueAtTime(.0006, t + long); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + long) }
  }
  const play = (pad: number) => { const p = pads()[pad]; if (!p) return; hit(pad, p.color.map(c => .12 + .88 * c)); try { ring(pad) } catch { /* no sound on this device: the light still runs */ } }

  css('#drums{display:grid;grid-template-columns:auto repeat(6,minmax(0,1fr));gap:6px;align-items:center;padding-bottom:4px}#drums span{padding-right:4px}#drums button{min-height:44px;border-radius:12px;font-weight:700;border:2px solid var(--drum);background:color-mix(in srgb,var(--drum) 22%,transparent);touch-action:none}#drums button:active{background:var(--drum);color:#12060d}')
  $('quick').insertAdjacentHTML('beforeend', '<div id="drums" role="group" aria-label="Drums" title="Or tap a drum in the picture, or press 1 to 6"><span>Drums</span></div>')
  $('drums').append(...Array.from({ length: 6 }, (_, i) => { const b = document.createElement('button'); b.textContent = String(i + 1); b.setAttribute('aria-label', `Drum ${i + 1}`); b.onpointerdown = () => play(i); b.onkeydown = e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) play(i) }; return b }))
  addEventListener('keydown', e => { const n = +e.key - 1; if (!(n >= 0 && n < 6) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).matches?.('input:not([type=range]):not([type=checkbox]),textarea')) return; play(n) })
  let down = [0, 0], onDrum = false; const canvas = scene.gl.domElement, v = new Vector3(), side = new Vector3()
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY] })
  canvas.addEventListener('pointerup', e => {
    onDrum = false; if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || scene.hidden.has('Drums')) return; const box = edges(); let best = 1.15, found = -1
    pads().forEach((p, i) => { v.copy(p.centre).project(scene.cam); if (v.z > 1) return; side.setFromMatrixColumn(scene.cam.matrixWorld, 0).multiplyScalar(p.r).add(p.centre).project(scene.cam); const wide = Math.max(9, Math.abs(side.x - v.x) / 2 * box.width), d = Math.hypot((v.x + 1) / 2 * box.width + box.left - e.clientX, (1 - v.y) / 2 * box.height + box.top - e.clientY) / wide; if (d < best) { best = d; found = i } })
    if (found >= 0) { onDrum = true; play(found) }
  })
  canvas.addEventListener('dblclick', e => { if (onDrum) e.stopPropagation() }) // two quick beats do not send the camera back to the first view
  return { play, keys: [['1 to 6', 'Play the drums']], built() { [...$('drums').querySelectorAll('button')].forEach((b, i) => { const p = pads()[i]; b.hidden = !p; if (p) b.style.setProperty('--drum', `rgb(${p.color.map(c => Math.round(60 + 195 * c)).join()})`) }) } }
}
