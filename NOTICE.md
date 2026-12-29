# What the MIT license covers

The code in this repo is under the [MIT license](LICENSE). Anyone may use, change and share it, also commercially, as long as the copyright line and the license text stay with it.

## Not under the MIT license

These stay with their owners, and all rights are reserved. Ask before you use them outside this project.

- **The Why Not design**: how the stage looks, its name, its sign and its emblem, also where the code, the exported files, the app's icon or a picture show them. The code that draws the stage is MIT, the design that it draws is not.
- **The design of the prayer grove**, in the same way.
- **The design of the Playground**, in the same way. The real textiles, the inflatable and the building belong to those who made them. The textiles in the model are a stand-in and not the maker's design.
- **Pictures and files in `events/afrikaburn-2027/stages/why-not/reference/`**: the design pictures, the two photos of the Tankwa Karoo and the files of the earlier light show.
- **Pictures of the stages**: `poster-wide.webp`, `poster-tall.webp` and `poster-app.jpg` in the folders of the three events, `tools/bridge/preview.png` and `tools/unreal/pictures/`.

`events/starter` is an example to copy, and is MIT as a whole.

## The streets of AfrikaBurn

The lines in `events/afrikaburn-2027/site/roads-data.ts`, and the points in `events/afrikaburn-2027/site/roads/` that they come from, were traced from an aerial photo from Google. The photo is not in this repo. **We do not license these lines to anyone**, because Google's terms may limit what can be done with them. If you reuse the code, leave them out or bring your own.

## From others

- [three.js](https://threejs.org) and the other packages that `pnpm install` fetches have their own licenses. A built page lists those of the code inside it in `licenses.md`.
- The letters of the app are [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk), under the SIL Open Font License, which is beside them in `tools/unreal/StageSimulator/Fonts/`. The page gets the same font from Google Fonts.
- The handwriting that burns in the app's sky is [Sriracha](https://github.com/google/fonts/tree/main/ofl/sriracha) by Cadson Demak and Pablo Impallari, under the SIL Open Font License too, in `OFL-Sriracha.txt` beside it.
- The icons in `packages/viewer/src/icons.ts` are from [Lucide](https://lucide.dev), under the ISC license, and some of them from Feather, under the MIT license. Both texts are beside them in `icons-license.txt`. The app has the same icons and texts in `Content/Data/Icons`, written by `tools/unreal/StageSimulator/app.ts`.
- The outline of the word ไทย in `events/afrikaburn-2027/stages/why-not/letters.ts` was drawn with the font [Chonburi](https://github.com/cadsondemak/chonburi) by Cadson Demak, which is under the SIL Open Font License. The font itself is not in this repo. The same goes for 日本 and the font [Yuji Syuku](https://github.com/Kinutafontfactory/Yuji) by the Yuji Project Authors, under the same license.
- The formula for the heart in `tools/unreal/StageSimulator/Shaders/Fire.ush` is by [Inigo Quilez](https://iquilezles.org/articles/distfunctions2d).
- The app that you can download replaces itself with [Velopack](https://github.com/velopack/velopack), which is under the MIT license. It is not in this repo, `tools/unreal/StageSimulator/velopack.ts` fetches it.
- Error reports are sent with [Sentry's plugin for Unreal](https://github.com/getsentry/sentry-unreal) in the app and with [`@sentry/browser`](https://github.com/getsentry/sentry-javascript) on the page. Both are under the MIT license. The plugin is not in this repo, `tools/unreal/StageSimulator/sentry.ts` fetches it, and its folder has its license and those of the programs in it.
- Unreal Engine belongs to Epic Games and is not in this repo. The app that you can download contains parts of it, and has [its own terms](tools/release/licence.txt).

## If you contribute

What you add to the code comes under the same MIT license, and you keep the copyright to it. Add only what is yours, or what its license lets us use, and name the source here.
