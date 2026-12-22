# stage-simulator

A virtual version of the Why Not 2027 stage, for planning the build and preparing MadMapper and DMX work.

## View the stage

    npm start

Then open http://localhost:8000. This needs Python 3 and an internet connection, because the page loads three.js and its fonts from the web. Opening `index.html` directly as a file does not work.

## Folders

- `stage-model/`: the 3D stage and its viewer. `stage.js` is the single source for sizes, lights and the DMX patch, in metres.
  - `source-pictures/`: the design pictures and site photos the model follows.
  - `old-show/`: light list and umbrella spirals from the earlier MadMapper show.
  - `roads/` and `horizon-from-terrain.py`: how the streets and mountains were worked out. `roads/` needs the aerial photo as `src.jpg`, which is not in this repo.
- `madmapper-bridge/`: a small helper that receives sACN or Art-Net and forwards the pixel colours to a browser page.

## Export the model

    npm install
    npm run export

This rewrites `stage.glb`, `mapping-surfaces.obj`, the SVG guides, `light-list.csv` and `pixel-positions.json` in `stage-model/`. If the lights changed, copy `pixel-positions.json` into `madmapper-bridge/` too. For Unity, flip x.

## Receive light data

    npm run bridge

Then open http://localhost:8090. To try it without MadMapper, run `node madmapper-bridge/fake-madmapper.mjs sacn` in a second terminal.

The bridge has only been tested with simulated data, not with MadMapper itself. The stage viewer is not connected to it yet; the bridge has its own simple test page.
