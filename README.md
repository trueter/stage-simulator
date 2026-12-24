# stage-simulator

Virtual festival stages, for planning the build and preparing MadMapper and DMX work. There are two: Why Not at AfrikaBurn 2027, and the prayer grove, an installation of LED prayer flags, trees and a prayer tent (`pnpm dev prayer-grove`).

## Start

[mise](https://mise.jdx.dev) installs the right Node and pnpm:

    mise install
    pnpm install
    pnpm dev afrikaburn-2027

Then open the address it prints. `pnpm build afrikaburn-2027` writes a page that any web server can host to `events/afrikaburn-2027/dist/`.

## Add a stage or an event

    pnpm new event desert-party
    pnpm new stage desert-party second-stage

Both copy the smallest working stage, one box with one LED strip, from `events/starter`. Everything about a stage starts in its `stage.ts`: sizes, parts, lights and views. The rest is optional, and the page hides the controls for what a stage does not have:

- `show.ts`: its own light programs and a demo flight. Without it, a stage uses the general programs. A demo is one whole day without a cut, from sunset to sunset. A little more than half of it is night, and every light program and laser pattern has its hour.
- `look.ts`: painted textures and special materials. Hand it over in the event's `main.ts`.
- `drawing.ts`: the measured drawing for the builder.
- A laser, a crowd, projection surfaces.

The prayer grove was built from a single picture. Its sizes are measured in that picture, except the flags, which follow the drawing for the factory. Its place and month are not known yet: `events/prayer-grove/site/site.ts` uses Berlin in June. Its six drums can be played on the page, and every beat runs through the lights. Under Lights, the part "Prayer flags" compares ways to light the flags: the planned LED garland, a light in every flag, floodlights and black light, each with its own patterns and colours. Only the garland is in the plan and in the exported files.

Every page has the same frame: title and clock at the top left, full screen at the bottom left, play buttons at the bottom right, panels below or beside the picture. An event adds its own things to it through `extras` in its `main.ts`. For example, Why Not has a compass (`compass` from `@stage/viewer`) and Play Dune (`playButton` in `extras/dune.ts`). On a phone held upright, full screen turns the picture on its side.

While a stage loads, its page already shows the frame, a picture of the stage and how far it is. `tools/shell` puts them into `index.html`. The picture is `poster-wide.webp` and `poster-tall.webp` in the event's folder; take it again with `pnpm poster <event>` when the opening view has changed. An event without these files loads the same way, without a picture.

In the measured drawing (`#plan`), anyone can measure by hand: click two points. They snap to corners, middles of edges, ends of measurements and a grid. Alt takes any point, and Shift keeps the line straight, or goes straight up from a spot in the 3D drawing. These measurements stay in the browser they were made in.

Two stages of one event share its place, sun and streets. A stage somewhere else is a new event.

Every light has a *role* (what it is, such as `edge` or `flower`; light programs use it) and a *zone* (which part of the stage it lights). A stage has at most eight zones.

## Folders

- `events/<event>/`: where and when it is (`event.ts`, `site/`), its stages, and extras for its page such as the sandworms.
  - `stages/<stage>/exports/`: the files for other programs, made from the code.
  - `stages/why-not/lighting-setup.md`: open items for the real controllers, power and DMX.
  - `stages/why-not/reference/`: design pictures, site photos, and the light list of the earlier MadMapper show.
- `packages/`: the engine. Packages never import an event.
  - `core`: builds a stage, its pixels and addresses, the sun and the exports. Works without a browser.
  - `lights`: programs and patterns.
  - `renderer`: the 3D picture.
  - `viewer`: the page with its controls and the drawing.
- `tools/`: the commands below.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm export [event] [stage]` | Writes `stage.glb`, the mapping files, the light list, the pixel positions and the lights for MadMapper. For Unity, flip x. |
| `pnpm check [event] [stage]` | Finds lights without a zone, overlapping addresses, a demo flight that comes too close to something, and exports that no longer match. |
| `pnpm bridge [event] [stage]` | Receives sACN or Art-Net and shows the pixel colours on a test page, http://localhost:8090. |
| `pnpm fake-madmapper sacn` | Sends test light to the bridge, in place of MadMapper. |
| `pnpm poster [event]` | Takes the pictures that the page shows while it loads. Needs Chrome, or another Chromium browser named in `CHROME`. |
| `pnpm test`, `pnpm typecheck` | Tests and types. |

Without names, commands use AfrikaBurn and its first stage; `check` looks at everything.

Before a push, run `mise run check`. It does all the checks in one go: types, tests, `pnpm check` and a build of every event. Nothing runs on GitHub.

MadMapper lights the Why Not stage in [Unreal](tools/unreal/README.md) through the bridge: tried on 24 December 2026 with all lights, over sACN, with MadMapper Demo 6.2.2 on a Mac. The stage page is not connected to the bridge yet.

### MadMapper

`exports/madmapper-lights.svg` brings a stage's lights into MadMapper 6.1 or newer with File > Import Fixtures..., with their places, pixels and addresses. Before the import, switch on sACN under Preferences > Project > DMX, as an output: MadMapper counts sACN universes from 1, as our light list does, and we believe it counts from 0 for Art-Net, or with no output. The laser is not in the file, single lights are one RGB pixel, and strips that run into the next universe are cut in two.

Three Python scripts in `events/afrikaburn-2027/site/` worked out the streets and mountains. The one for the streets needs the aerial photo as `src.jpg`, which is not in this repo.
