// "Dune", a joke under Fun: sandworms on the plain. Dune and the demo never run together.
import { Vector3 } from 'three'
import type { Fog } from 'three'
import type { View } from '@stage/core'
import type { MakeExtra } from '@stage/viewer'
import { DUNE } from '../stages/why-not/letters.ts'
import { sandworms } from './worms.ts'

export const ABOUT = 'Sandworms leap out of the plain beside the stage'
/** Over the crowd to the worm, which looks at the crowd. The Unreal app has the same. */
export const VIEW: View = { at: [4.5, 2, 26], look: [12.5, 4.6, -4], fov: 56 }, CROWD = new Vector3(3, 0, 24)

export const dune: MakeExtra = (scene, noise) => {
  const worms = sandworms(scene, noise), led = new Vector3(), state = { on: false, cam: false, t: 0 }
  return ({ scene: s, $, css, fun, playButton, look, stopDemo, closePanel, calm }) => {
    css('#dune:not([aria-pressed=true]){display:none}') // the button in the picture only stops it, because the panel closes on a small screen
    const flip = () => play(!state.on), stops = playButton('dune', 'Dune', flip), starts = fun('Dune', DUNE, ABOUT, flip), playing = (on: boolean) => { stops(on); starts(on) }, { cam, ctl } = s
    function play(on: boolean) {
      if (on) stopDemo(); if (on === state.on) return; state.on = on; worms.set(on); playing(on); if (!on) { state.cam = false; return }
      closePanel(); look(VIEW); state.t = 0; state.cam = !calm
    }
    return {
      worms, play, state,
      demoStarts: () => play(false),
      cameraTaken: () => { state.cam = false },
      built: stage => worms.stage(stage, s.ground()),
      update(dt) {
        if (!worms.group.visible) return
        led.set(0, 0, 0); for (let i = 0; i < 7; i++) led.add(s.zoneLight[i])
        worms.update(dt, { key: s.key, hemi: s.hemi, led: led.multiplyScalar(.9), fog: s.scene.fog as Fog, night: s.night, high: $('view').clientHeight * s.sharpness, crowd: CROWD })
      },
      camera(dt) { // a slow drift past the worms, until someone takes over the camera
        if (!state.cam) return false; state.t += dt; const { at: p, look: l } = VIEW, a = Math.sin(state.t * .09)
        cam.position.set(p[0] + a * 7, p[1] + .8 * (1 - Math.cos(state.t * .13)), p[2] - Math.abs(a) * 2); ctl.target.set(l[0] + a * 4, l[1], l[2]); cam.lookAt(ctl.target); return true
      },
      shake(now) { // the ground trembles when a worm lands
        if (!state.on || calm) return; const k = worms.shake(cam.position) * .011
        if (k > 1e-5) { cam.rotateX(k * Math.sin(now * .071)); cam.rotateZ(k * .8 * Math.sin(now * .053 + 1)) }
      },
    }
  }
}
