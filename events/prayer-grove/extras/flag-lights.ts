// Compares ways to light the prayer flags: a part of the Lights panel, and the lamps on the ground that some of them need. The lamps belong to the page only: they are not part of the plan or of the exported files.
import * as T from 'three';
import type { MakeExtra } from '@stage/viewer';
import { chosen, lampColour, LAMPS, ONE_COLOUR, PALETTES, PATTERNS, placeLamps, SOURCES } from '../stages/prayer-tree/flag-light.ts';
import type { Plan } from '../stages/prayer-tree/stage.ts';

export const flagLights: MakeExtra = world => {
  // a lamp: a box that looks up, its lens, and its beam, which fades upwards and towards its edges
  const group = new T.Group(), body = new T.InstancedMesh(new T.CylinderGeometry(.15, .11, .2, 14).translate(0, .11, 0), new T.MeshStandardMaterial({ color: 0x141418, roughness: .6 }), LAMPS.length);
  const lens = new T.InstancedMesh(new T.CircleGeometry(.125, 18).rotateX(-Math.PI / 2).translate(0, .213, 0), new T.MeshBasicMaterial({ fog: false }), LAMPS.length);
  const beam = new T.InstancedMesh(new T.CylinderGeometry(1.5, .12, 4, 24, 6, true).translate(0, 2.2, 0), new T.ShaderMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'varying vec3 c,n,v;void main(){vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);c=instanceColor*.09*pow(1.-clamp((position.y-.2)/4.,0.,1.),1.6);n=normalMatrix*normal;v=m.xyz;gl_Position=projectionMatrix*m;}',
    fragmentShader: 'varying vec3 c,n,v;void main(){float soft=dot(normalize(n),normalize(v));gl_FragColor=vec4(c*soft*soft,1.);}' }), LAMPS.length);
  LAMPS.forEach(([x, z], i) => { for (const o of [body, lens, beam]) { o.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, z)); if (o !== body) o.setColorAt(i, new T.Color(0, 0, 0)); } });
  for (const o of [body, lens, beam]) { o.frustumCulled = false; group.add(o); } group.visible = false; world.add(group);

  return ({ scene, $, chips, css, calm }) => {
    let flags = 0; const colour = new T.Color(), name = (n: number) => n.toLocaleString('en'), NOTE: Record<string, () => string> = {
      'LED garland': () => 'As planned: one pixel every 20 cm shines down into the cloth.',
      'A light in every flag': () => `A try-out: one pixel behind each flag, ${name(flags)} in all. The whole flag glows.`,
      Floodlights: () => `A try-out: ${LAMPS.length} colour lamps on the ground. Neighbouring flags share a lamp, so they cannot have colours of their own.`,
      'Black light': () => `A try-out: ${LAMPS.length} black lights on the ground. The cloth stays dark and the Om glows, if it is printed in ink that answers to black light.`,
    };
    css('#flaglight .chips{margin-bottom:10px}#flaglight .chips+small{margin-top:2px}#flaglight small{margin-bottom:4px}#flaglight .sl input[type=color]{width:64px;height:36px;padding:0;border:1px solid var(--line);border-radius:8px;background:none}#flaglight p{margin:0 16px 10px}#flaglight :is(h2,small,.sl){margin-inline:16px}');
    $('programs').insertAdjacentHTML('afterend', `<div id="flaglight" style="margin-inline:0"><h2>Prayer flags</h2><small>Lit by</small><div class="chips" id="fl-source"></div><p id="fl-note"></p><small>Pattern</small><div class="chips" id="fl-pattern"></div><small>Colours</small><div class="chips" id="fl-palette"></div>
<label class="sl" id="fl-pick" hidden>Colour <input type="color" id="fl-one" value="#ff59b3"></label><label class="sl">Speed <input type="range" id="fl-speed" min="0" max="3" step=".05" value="${calm ? 0 : 1}"></label><label class="sl">Brightness <input type="range" id="fl-level" min="0" max="1.5" step=".05" value="1"></label></div>`);
    const light = (source: string) => { chosen.source = source; const { cloth, lamps } = SOURCES[source]; scene.cloth.set(...cloth); group.visible = !!lamps; $('fl-note').textContent = NOTE[source](); };
    chips('fl-source', Object.keys(SOURCES), light); chips('fl-pattern', PATTERNS, n => { chosen.pattern = n; }); chips('fl-palette', PALETTES, n => { chosen.palette = n; $('fl-pick').hidden = n !== ONE_COLOUR; });
    $('fl-one').oninput = (e: any) => { const v = parseInt(e.target.value.slice(1), 16); chosen.one = [v >> 16 & 255, v >> 8 & 255, v & 255].map(c => c / 255); }; $('fl-one').oninput({ target: $('fl-one') });
    $('fl-speed').oninput = (e: any) => { chosen.speed = +e.target.value; }; chosen.speed = +$('fl-speed').value; $('fl-level').oninput = (e: any) => { chosen.level = +e.target.value; };
    return {
      light,
      built(stage) { flags = (stage.plan as Plan).flags; placeLamps(scene.pixels); light(chosen.source); },
      update(dt) {
        chosen.clock += dt * chosen.speed; if (!group.visible) return; const k = .35 + .65 * scene.night;
        LAMPS.forEach((_, i) => { const [r, g, b] = lampColour(i); lens.setColorAt(i, colour.setRGB(r * 3 + .05, g * 3 + .05, b * 3 + .05)); beam.setColorAt(i, colour.setRGB(r * k, g * k, b * k)); }); lens.instanceColor!.needsUpdate = beam.instanceColor!.needsUpdate = true;
      },
    };
  };
};
