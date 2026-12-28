// The main stage of the Playground, in the courtyard of a Spanish-style finca near Khao Yai in Thailand.
// Metres, y up, x to the right as the audience sees it, z towards the audience. 0, 0 is on the ground in front of the DJ.
// The ground follows a plan of 2022, everything else is worked out from photos or guessed: facts.md says where every size comes from and what to measure first.
import { defineStage, V } from '@stage/core'
import type { CrowdPlan, Kit, Sizes } from '@stage/core'
import { finca, FOUNTAIN, TOWER_AT, towerFront } from './finca.ts'
import { garden } from './garden.ts'
import { parachutes } from './parachutes.ts'
import { booth, discoShark, floods, inflatable, letters, lightRing, smokeCannon } from './pieces.ts'
import { show } from './show.ts'
import { banner } from './textiles.ts'

function build(kit: Kit, s: Sizes) {
  const { sill, bowls } = finca(kit, s); garden(kit, bowls)
  const { shades } = parachutes(kit, s, { x: TOWER_AT.right, z: TOWER_AT.front, y: sill })
  inflatable(kit, s); lightRing(kit, s); discoShark(kit, s); smokeCannon(kit); booth(kit); floods(kit); letters(kit, s)
  banner(kit, 'a', towerFront(.5, sill - .12, .02), s.textileA); banner(kit, 'b', towerFront(2.72, sill - .12, .02), s.textileB)
  return { focus: V(0, 1.2, -1), shades }
}

const crowd = (): CrowdPlan => ({
  max: 38,
  areas: [{ count: 22, gap: .85, kind: 'floor', x: [-4.2, 1.5], z: [.9, 5.6] }, { count: 7, gap: 1.4, kind: 'far', x: [-10.4, -4.6], z: [-.6, 5.4], ok: (x, z) => Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) > 1.9 }],
  chat: { count: 7, x: [4.3, 7.4], z: [-6.2, -4] }, staffOnly: { x: [-1.2, 1.1], z: [-2.1, -1.35] }, focus: [-.1, -.9], keepClear: [[1, 7.4], [1.5, 2.6], [1.1, 1.4], [-.6, 6.2], [-.3, 5], [-1.2, 4.6], [-1.6, 3.6]],
})

export default defineStage({
  id: 'main-stage', title: 'Playground', marker: 'Playground',
  sizes: [
    ['sill', 'Tower, height of the ledge under the belfry', 7.7, 5, 11, .1, 'worked out from two photos and the plan'],
    ['belfry', 'Tower, height of the belfry', 2, 1.5, 3, .1, 'worked out from two photos and the plan'],
    ['canopyR', 'Parachutes, radius', 2.7, 1.5, 5, .1, 'our guess'],
    ['canopyH', 'Parachutes, height of the rim', 4.7, 3, 7, .1, 'our guess'],
    ['canopyTurns', 'Parachutes, turns of LED strip on each', 4, 1, 8, 1, 'our guess'],
    ['canopyPpm', 'Parachutes, LED pixels per metre', 10, 1, 60, 1, 'our guess'],
    ['orb', 'Inflatable, size across', 3, 1, 5, .1, 'worked out from a photo of last year and the plan'],
    ['orbPlace', 'Inflatable: 1 behind the DJ, 2 floating over the basin', 1, 1, 2, 1, 'behind the DJ last year, not decided for this one'],
    ['ring', 'Ring, size across', 1.5, .5, 5, .1, 'read off a photo'],
    ['ringPpm', 'Ring, LED pixels per metre', 30, 1, 144, 1, 'our guess'],
    ['ringPlace', 'Ring: 1 over the floor, 2 over the DJ, 3 upright behind the DJ', 1, 1, 3, 1, 'not decided'],
    ['ringH', 'Ring, height over the floor', 3.5, 2.3, 5, .1, 'our guess'],
    ['shark', 'Disco shark, length', 2, .5, 5, .1, 'our guess'],
    ['sharkH', 'Disco shark, height', 3.1, 2.3, 5, .1, 'our guess'],
    ['textileA', 'Textile A, length', 5, 1, 5, .1, 'maker\'s template: 1 x 5 m'],
    ['textileB', 'Textile B, length', 3.6, 1, 5, .1, 'conflict: 5 m on the template, drawn as far as 3.6 m, and one of 3 m named in the chat'],
    ['lettersT', 'PLAY letters, thickness', .3, .24, .8, .02, 'maker\'s drawing'],
    ['lettersX', 'PLAY letters, middle', 5.9, -8, 8, .1, 'our guess'],
    ['lettersZ', 'PLAY letters, near end of the row', 4.6, -4, 12, .1, 'our guess'],
  ],
  zones: [
    { id: 'canopy_1', haze: true, ambient: .2, dust: true, mirror: .15 },
    { id: 'canopy_2', haze: true, ambient: .2, mirror: .15 },
    { id: 'canopy_3', haze: true, ambient: .2, mirror: .15 },
    { id: 'inflatable', haze: true, ambient: .3 },
    { id: 'ring', haze: true, ambient: .2 },
    { id: 'tower', haze: true, ambient: .05 },
    { id: 'garden', haze: 'split', ambient: .05 },
    { id: 'shark', mirror: 1 },
  ],
  paint: {
    plaster: 0xf2eee4, ochre: 0xd9a13c, rooftiles: 0xb4603c, ridge: 0xa85a38, tiles: 0xa85a40, terracotta: 0xac5a3e, gravel: 0xd8cfc0, concrete: 0xa89078, concrete_pale: 0xdcd4c6, marble: 0xeeeae2, painted_tiles: 0xc89a5a, water: 0x2a4a4c, dark: 0x0c0a0c, iron: 0x16141a, lattice: 0x2a2624, lamp: 0xffd08a, pierced: 0x6a4020, bamboo: 0x9a7048, wood: 0xa85a24, wood_dark: 0x3a261a, bark: 0x5a4434,
    petals: 0xd82a80, leaf: 0x5a7a34, rope: 0xcfc8ba, steel: 0x2a282c, pole: 0x8a8c90, gear: 0x16161c, lens: 0xffffff, speaker: 0x17151a, grille: 0x0d0c0f, canopy_blue: 0x5f86c8, canopy_green: 0x6aa884, canopy_olive: 0xb8a860, balloon: 0xfff4e4, mirror_tiles: 0xc8ccd4, foil: 0xb8b0c0, cannon: 0xd9583f, canvas: 0xd8d0c0, patchwork: 0xd98a5a, textile_a: 0x5a6a9a, textile_b: 0x4a5aa0,
  },
  pixelsPerMetre: 30, build, show, crowd,
  views: {
    Courtyard: { at: [6.6, 4.3, 12.2], look: [-.8, 2.7, -1.5], fov: 48 },
    'Dance floor': { at: [.9, 2.1, 7.6], look: [-.6, 3, -2], fov: 62 },
    'DJ and shark': { at: [1.5, 1.6, 3], look: [-.1, 2.1, -1.4], fov: 56 },
    'Under the parachutes': { at: [-.6, 1.9, 5.7], look: [.3, 4.7, 1.2], fov: 78 },
    'Tower and textiles': { at: [-1.2, 1.7, 4.6], look: [-3.7, 4.9, -3.2], fov: 60 },
    'From the fountain': { at: [-9.4, 1.7, 5.2], look: [0, 2.4, -1.5], fov: 58 },
    'From the big steps': { at: [12, 2.5, 1.7], look: [-3, 3.1, -.6], fov: 56 },
    'From the terrace': { at: [4.3, 2.7, 10.4], look: [-.6, 2.9, -2], fov: 60 },
    'From the tower': { at: [-1.7, 8.9, -2.8], look: [1.2, 1.5, 4.4], fov: 70 },
    'From above': { at: [3, 19, 19], look: [-1.4, 0, 0], fov: 52 },
  },
})
