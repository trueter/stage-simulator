// What a stage builds with. Everything is in metres: x to the right as the audience sees it, y up, z towards the audience.
import type { BufferGeometry, Matrix4, Vector3 } from 'three'
import * as T from 'three'
import { at as position, place } from './geometry.ts'
import type { Block, Fixture, Mesh, MirrorBall, Point2, Role } from './types.ts'

export interface PropOptions extends Omit<Partial<Mesh>, 'name' | 'geo' | 'mat'> { group: string; material: string; shape: BufferGeometry; at?: Matrix4 }
interface LightOptions extends Partial<Pick<Fixture, 'run' | 'own' | 'last' | 'reserve' | 'note' | 'nest' | 'data' | 'tube' | 'channels' | 'uses' | 'size' | 'strength'>> { label?: string; group: string; role: Role; zone: string; color?: number; color2?: number }
export interface LineOptions extends LightOptions, Partial<Pick<Fixture, 'closed' | 'copy' | 'corners' | 'wrap' | 'spiral' | 'sign'>> { path: Vector3[]; flat?: Point2[]; pixelsPerMetre?: number; pixels?: number }
export interface PointOptions extends LightOptions { at: Vector3; flat?: Point2 }
export interface MachineOptions extends Partial<Pick<Fixture, 'reserve' | 'note' | 'data' | 'channels'>> { label?: string; group: string; at: Vector3; flat?: Point2; uses: string[] }
export interface SignOptions extends PointOptions { paths: Vector3[][]; flatPaths: Point2[][] }

export type Kit = ReturnType<typeof createKit>

export function createKit() {
  const meshes: Mesh[] = [], fixtures: Fixture[] = [], blocks: Block[] = [], lamps: Vector3[] = [], balls: MirrorBall[] = [], ident = new T.Matrix4()
  const parts = { meshes, fixtures, blocks, lamps, balls, laser: null as Vector3 | null }
  const front = (p: Vector3): Point2 => [p.x, p.y]
  function fixture(id: string, kind: Fixture['kind'], pts: Vector3[], flat: Point2[], { label = id, color = 0xffffff, color2 = color, ...rest }: LightOptions): Fixture {
    if (fixtures.some(f => f.id === id)) throw new Error(`Two lights are called "${id}".`)
    const f = { id, label, kind, pts, flat, color, color2, ...rest, len: 0, px: 1, universe: 0, address: 0, lastUniverse: 0 } as Fixture // the channels are filled in by the patch
    fixtures.push(f); return f
  }
  return {
    parts,
    /** A solid part of the stage. */
    prop(name: string, { group, material, shape, at = ident, ...extra }: PropOptions): Mesh {
      const m: Mesh = { name, group, geo: place(shape, at), mat: material, ...extra }; meshes.push(m); return m
    },
    /** A line of pixels along a path. */
    line(id: string, { path, flat = path.map(front), pixelsPerMetre, pixels, ...o }: LineOptions) {
      const f = fixture(id, 'line', path, flat, o); if (pixelsPerMetre !== undefined) f.density = pixelsPerMetre; if (pixels !== undefined) f.count = pixels; return f
    },
    /** A single light. */
    light(id: string, { at, flat = front(at), ...o }: PointOptions) { return fixture(id, 'point', [at], [flat], o) },
    /** Glowing tubes that light up together. */
    sign(id: string, { at, flat = front(at), ...o }: SignOptions) { return fixture(id, 'sign', [at], [flat], o) },
    /** A laser; its beams start here. The page shows one laser per stage. */
    laser(id: string, { at, flat = front(at), ...o }: PointOptions) { parts.laser = at; return fixture(id, 'laser', [at], [flat], { channels: 16, ...o }) },
    /** A device with an address that gives no light, such as a smoke machine or a fan. uses: what its channels do, in the order of its manual, in the mode it is set to. It has no picture on the page yet. */
    machine(id: string, { at, flat = front(at), ...o }: MachineOptions) { return fixture(id, 'machine', [at], [flat], { role: 'machine', zone: '', ...o }) },
    /** A candle: warm, flickering light without an address. */
    candle(at: Vector3) { lamps.push(at) },
    /** A mirror ball. The page throws moving spots from two of them: those marked with spots, or the first two. */
    mirrorBall(name: string, { group, centre, radius, spots }: { group: string; centre: Vector3; radius: number; spots?: boolean }) {
      const ball: MirrorBall = { c: centre, r: radius, group, spots }; balls.push(ball)
      meshes.push({ name, group, geo: place(new T.SphereGeometry(radius, 28, 18), position(centre.x, centre.y, centre.z)), mat: 'mirror_ball' }); return ball
    },
    /** A simple block that shades the sky and stops laser beams. */
    block(x: Point2, y: Point2, z: Point2, m = ident, group?: string) { blocks.push({ m, group, x0: x[0], x1: x[1], y0: y[0], y1: y[1], z0: z[0], z1: z[1] }) },
  }
}
