// The model as one GLB file, with every light as a glowing tube.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { atlasSvg, csv, layout, surfacesObj, svg } from './exports.ts';
import { outline } from './geometry.ts';
import { madmapperSvg } from './madmapper.ts';
import type { Stage } from './types.ts';

const NO_COLOUR = 0xe8d0e8;

export async function glb(st: Stage): Promise<Uint8Array<ArrayBuffer>> {
  const root = new T.Group(), groups: Record<string, T.Group> = {}, mats: Record<string, T.Material> = {}, paint = st.def.paint ?? {}; root.name = 'stage';
  const mat = (name: string, color: number, glows = false) => mats[name] ??= new T.MeshStandardMaterial({ name, color, side: T.DoubleSide, ...(glows ? { emissive: color, emissiveIntensity: 1 } : {}) });
  const into = (group: string, o: T.Object3D) => { if (!groups[group]) { groups[group] = new T.Group(); groups[group].name = group; root.add(groups[group]); } groups[group].add(o); };
  for (const m of st.meshes) { if (m.pageOnly) continue; const o = new T.Mesh(m.geo, mat(m.mat, paint[m.mat] ?? NO_COLOUR)); o.name = m.name; into(m.group, o); }
  for (const f of st.fixtures) {
    const paths = f.paths ?? (f.kind === 'line' ? [outline(f)] : []);
    paths.forEach((q, i) => {
      const p = new T.CurvePath<T.Vector3>(); for (let i = 1; i < q.length; i++) p.add(new T.LineCurve3(q[i - 1], q[i]));
      const o = new T.Mesh(new T.TubeGeometry(p as any, Math.max(4, (q.length - 1) * (f.corners || f.closed ? 6 : 1)), f.paths ? .007 : .018, 6), mat('led_' + f.color.toString(16), f.color, true));
      o.name = 'led_' + f.id + (paths.length > 1 ? '_' + (i + 1) : ''); into(f.group, o);
    });
  }
  return new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true }) as ArrayBuffer);
}

/** Every export file of a stage, by name. The two mapping files are only there if the stage has mapping surfaces. */
export async function exportFiles(st: Stage): Promise<Record<string, string | Uint8Array<ArrayBuffer>>> {
  const { atlas } = st.def;
  return { 'stage.glb': await glb(st), ...(atlas ? { 'mapping-surfaces.obj': surfacesObj(st), 'mapping-texture-guide.svg': atlasSvg(atlas) } : {}), 'light-lines.svg': svg(st), 'madmapper-lights.svg': madmapperSvg(st), 'light-list.csv': csv(st), 'pixel-positions.json': layout(st) };
}
