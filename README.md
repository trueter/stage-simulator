# stage-simulator

[![Checks](https://github.com/trueter/stage-simulator/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/trueter/stage-simulator/actions/workflows/check.yml?query=branch%3Amain)
[![Newest release](https://img.shields.io/github/v/release/trueter/stage-simulator?label=newest%20release)](https://github.com/trueter/stage-simulator/releases/latest)
[![Download for Mac](https://img.shields.io/badge/download-Mac%20(Apple%20chip)-555?logo=apple)](https://github.com/trueter/stage-simulator/releases/latest)
[![Download for Windows](https://img.shields.io/badge/download-Windows-0078d4)](https://github.com/trueter/stage-simulator/releases/latest)

Virtual festival stages, for planning the build and preparing MadMapper and DMX work. There are two: Why Not at AfrikaBurn 2027, and the prayer grove, an installation of LED prayer flags, trees and a prayer tent (`pnpm dev prayer-grove`).

New here, or an AI agent? Read [AGENTS.md](AGENTS.md) first. Much of the model is still assumed, and it says how to turn an assumption into a fact.

## Get the app

The Why Not stage as an app, lit live by MadMapper or a lighting desk. It needs neither Unreal nor this repo. Take the file for your system from the **[newest release](https://github.com/trueter/stage-simulator/releases/latest)**. Up to version 0.1.1 the app was called Why Not Stage, and so are its files there:

| Your computer | File | The first time |
| --- | --- | --- |
| Mac with an Apple chip, macOS 14 or newer | [Stage-Simulator-Mac.zip](https://github.com/trueter/stage-simulator/releases/latest) | Not notarised by Apple yet, so another Mac blocks it at first: System Settings > Privacy & Security |
| Windows PC with a graphics card for Direct3D 12 and shader model 6 | [Stage-Simulator-Windows.zip](https://github.com/trueter/stage-simulator/releases/latest) | Unpack all of it, then start `Stage Simulator.exe`, not `Update.exe` beside it. Windows warns because the app is not signed |

There is no file for Linux yet. It is prepared, but [nobody has tried it](tools/unreal/StageSimulator/README.md#on-linux).

While the help is open (H), the app shows its version at the bottom left. A version below 1.0.0 can still change in any way. The [change log](CHANGELOG.md) says what is new.

From the first release called Stage Simulator on, the app says when there is a newer one, and a button in it puts that in its place. The first update loads the whole app, later ones only what has changed. The other files of a release are for that button.

## Start

[mise](https://mise.jdx.dev) installs the right Node and pnpm:

    mise install
    pnpm install
    pnpm dev afrikaburn-2027

Then open the address it prints. `pnpm build afrikaburn-2027` writes a page that any web server can host to `events/afrikaburn-2027/dist/`.

## Open and bundle

On a Mac, on Windows and on Linux, anywhere in this folder. The [app on Linux](tools/unreal/StageSimulator/README.md#on-linux) has not been tried yet:

| Command | What it does |
| --- | --- |
| `pnpm web` | Opens the stage page in the browser. It always runs the code as it is now, and follows changes while it is open |
| `pnpm app` | Opens the Unreal app that was bundled last, at once. If the code is newer than the app, it says so |
| `pnpm app latest` | Bundles the app first if the code is newer, then opens it |
| `pnpm app restart "why"` | Asks in the open app for a restart, [as agents do](tools/unreal/StageSimulator/README.md#a-restart-for-an-agent). A newer app that is ready takes its place |
| `pnpm bundle` | Makes the Unreal app from the code. Needs [Unreal](tools/unreal/StageSimulator/README.md#two-ways-to-run-it). `pnpm bundle full` starts from the beginning, if something seems stale. The app can stay open meanwhile |

Light data from MadMapper is live and never needs a new bundle. After `git pull`, or a change of the stage, its light programs or the app, the app needs one. After a change of a size, first do steps 3 and 4 under [Record a fact](AGENTS.md#record-a-fact): the bundle takes the model from those files, and stops if the lights no longer fit it.

## Add a stage or an event

    pnpm new event desert-party
    pnpm new stage desert-party second-stage

Both copy the smallest working stage, one box with one LED strip, from `events/starter`. Everything about a stage starts in its `stage.ts`: sizes, parts, lights and views. The rest is optional, and the page hides the controls for what a stage does not have:

- `show.ts`: its own light programs and a demo flight. Without it, a stage uses the general programs. A demo is one whole day without a cut, from sunset to sunset. A little more than half of it is night, and every light program and laser pattern has its hour.
- `look.ts`: painted textures and special materials. Hand it over in the event's `main.ts`.
- `drawing.ts`: the measured drawing for the builder.
- A laser, a crowd, projection surfaces.

Every light takes as many DMX channels as it needs, and says what they do. A strip has red, green and blue for every pixel, a single light has them once. For anything else, `uses` names the channels in the order of the device's manual, in the mode it is set to, and `channels` says how many it takes in all. Name only what you know: the page shows the rest as "not decided". A device that gives no light, such as a smoke machine, is a `kit.machine()`:

    kit.machine('smoke_left', { label: 'Smoke machine, left', group: 'Machines', at: V(-3, 0, 1), uses: ['smoke', 'fan'] })

It gets an address behind the single lights and the laser, so it moves no other light, and stands in the light list. It does not smoke in the picture, and it is not in the file for MadMapper, where you add it by hand. Strips with a fourth channel for white are not possible yet.

The prayer grove was built from a single picture. Its sizes are measured in that picture, except the flags, which follow the drawing for the factory. Its place and month are not known yet: `events/prayer-grove/site/site.ts` uses Berlin in June. Its six drums can be played on the page, and every beat runs through the lights. Under Lights, the part "Prayer flags" compares ways to light the flags: the planned LED garland, a light in every flag, floodlights and black light, each with its own patterns and colours. Only the garland is in the plan and in the exported files.

Every page has the same frame: title and clock at the top left, full screen at the bottom left, play buttons at the bottom right, panels below or beside the picture. An event adds its own things to it through `extras` in its `main.ts`. For example, Why Not has a compass (`compass` from `@stage/viewer`) and Dune (`fun` in `extras/dune.ts`), and the grove adds a part to the Lights panel (`group` in `extras/flag-lights.ts`) and its drums to the place that is always in sight there (`quick`, in `extras/play-drums.ts`). On a phone held upright, full screen turns the picture on its side.

While a stage loads, its page already shows the frame, a picture of the stage and how far it is. `tools/shell` puts them into `index.html`. The picture is `poster-wide.webp` and `poster-tall.webp` in the event's folder; take it again with `pnpm poster <event>` when the opening view has changed. An event without these files loads the same way, without a picture.

In the measured drawing (`#plan`), anyone can measure by hand: click two points. They snap to corners, middles of edges, ends of measurements and a grid. Alt takes any point, and Shift keeps the line straight, or goes straight up from a spot in the 3D drawing. These measurements stay in the browser they were made in.

### The page

The Why Not page and [the Unreal app](tools/unreal/StageSimulator/README.md) work the same, except for [what this list says](docs/web-and-unreal.md).

- **Keys and mouse** do the same as in the app. H, or the question mark beside full screen, shows them all. Keys with Control stay with the browser, so speed, the log and the like are only in the app. The keys are in `packages/viewer/src/keys.ts`, and a test compares them with the app's.
- **Three modes**, at the top right: Stage with the tabs Lights and Scene, Planning with the measured drawing, sizes and files, and DMX with the light data and the fixtures. Alt (Option on a Mac) and 1, 2 or 3 change between them.
- **Who runs the lights**: always one of Live, Autopilot, Demo and MadMapper. Light data that arrives takes the lights by itself, and Take back returns them.
- **Panels.** The tab that is open closes with a second tap, and on a wide screen also with the handle between picture and panel. Without a panel the picture has all the room. On an upright phone the panel is a sheet: pull its handle up for more, down for less.
- **The opening.** The first time somebody opens the page, the camera arrives from the plain while the lights come on. Later only the lights come on, in the last view. Any key, click or turn of the wheel skips it. Only for a stage whose `show.ts` has an `opening`, such as Why Not, and not for people who asked their device for less motion.
- **Views and programs** are cards with a picture. "All views" beside the numbers at the bottom opens the views above them, in Stage and in DMX; on a narrow screen that is the camera at the bottom left. A star shows while the mouse is on a card, and always on a touch screen. It makes a favourite, which comes first the next time the list opens. "All in turn" plays the programs one after the other, 24 seconds each. The browser remembers the last camera and program that someone picked, for each stage; a demo does not change them.
- **Fun**, in Scene below the weather, has Dune, Thai and Japanese, each in letters of its own. One at a time: pressing it again ends it. Dune sends sandworms. **Thai** is a theme: the stage stands on a small island with palm trees, with a warm sea instead of the plain and its streets and rocks on the horizon. Two dancers in bikinis dance in the main pyramid, happy coconuts take the place of the cats and bunnies, and carpets and round seats have patterns as from Isan, the north-east of Thailand: stepped diamonds, tall points, and black and natural reed. The containers, umbrellas, clouds, hanging stars, neon flowers, light trees, couches and candles are not there with it, and their lights are dark in the picture; the light list stays as it is. On the beach there are long-tail boats, huts for a massage, barbecues, a durian cart, sleeping street dogs and a huge green pot of yadom (herbs to smell at), and people walk round them. In place of what is missing are beer towers, glasses and boxes of pink tissue on the tables, woven chairs, a rack of winnowing baskets on each side, lamps woven from bamboo, and paper lanterns along the edge of the tent. Glowing lanterns rise into the sky, and neon wheels, fans and a small shop stand around the stage. All light programs, Live and Autopilot, the laser and the video on the tent get the red, white and blue of the Thai flag. **Japanese** is a bay below Mount Fuji, with cherry trees in blossom, lanterns, a torii gate in the water, flying carps and lucky cats, and lights in red, white and the pink of the blossom. Light data from outside, the programs "Pixel test" and "Safe light" and a laser colour that somebody has picked keep their own colours. The browser remembers a theme. Themes are in the stage's `themes.ts`: each colour goes through its `paint`, and Live has its own sets of colours under the same names. `island.ts` has the islands, trees, gate, lanterns, sky and dancers, all made up, `isan.ts` the cloth, our own drawings, `crafts.ts` in `packages/core` how chairs, baskets and lanterns are made, and `letters.ts` the drawn names. What a theme wears between the people is in `WEARS` in `extras/animal-shapes.ts`.
- **Animals**, under Scene: cats that fly with a rainbow behind them, and bunnies, between the people. The slider says how many. Only on the page of Why Not.
- **Fire**, under Show and hide (the eye): four symbols that burn in the sky and a heart that burns on the playa, as in the Unreal app. The views "Burning sky" and "Burning heart" show them. Only on the page of Why Not.
- **Live and Autopilot** play the lights to music, for a stage whose `show.ts` has a `live` part, such as Why Not. In Lights, choose who runs the lights. **Live** is by hand: pick a level from Rest to Peak and one of its looks, let the light build and drop. What a hand needs at once is at the top: the blackout, which is dark for as long as it is held while the show goes on underneath, accents, which come once, and the safe light, a steady one to walk by. The laser is there too. It follows the show until somebody picks a pattern or colour, and "Follows the show" gives it back. With a keyboard: M opens Lights, J taps, U builds and I drops. With Shift, 1 to 4 are the levels, 0 is the safe light and Q W E R are the accents. **Autopilot** listens: to what the computer plays, a microphone, a music file or a test beat. It then finds the tempo, picks the level, builds and drops by itself, and bass, middle and treble each move their own lights. In Live the beat can be tapped, or typed under "Tempo by hand". The debug view (X, in developer mode) shows what arrives, what the page makes of it, and what the lights do and why. A level, look or moment that you pick yourself holds until the next part of the song. [How it works](#playing-live).
- **The flash limit**, in the help (H), lets no part of the stage flash more often than three times a second, or one or two, whatever a program does. It starts at one for people who asked their device for less motion. It does not cover the laser, the fires, live light data and lights that are checked in DMX. It makes our picture safer; it does not prove that a show is safe.
- **Demo** has the programs. Their speed, the video on the tent, the laser and the patterns are behind "Fine-tune", which L opens at the laser.
- **The demo flight** (Play demo, or Space) has pause, previous, next and Follow camera. A drag, a pinch or a turn of the wheel lets go of the camera, a tap on a light does not. Whoever has let go stays where they are, also when they jump in the demo, until they press Follow camera. For people who asked their device for less motion the camera does not fly: Follow camera then shows one picture for each part.
- **Incoming data**, in DMX, shows the light data as it reaches this computer, while the page listens to the bridge: who sends it, warnings, a tile for each universe (green: arrives, yellow: with a warning) and the 512 channels of the chosen one. A channel has the colour that it lights, or yellow where no light is, and a white line while it changes. It cannot see what a controller passes on to a lamp.
- **DMX** is for whoever patches the lights. Search by name, `u12` for a universe, `ch 100` for a channel or `12.100` for both; strips that run on into the next universe are found in each of them. A light can be shown alone, or its whole group, and a white pixel can run along it while the page says which channel it is on. Both pause in the other modes and come back with DMX. It shows [live light data](#live-light-data) too. None of this changes the show or sends anything to a light.
- **Graphics**, under Scene. Auto draws everything and makes the picture less sharp while frames are slow, and sharp again after some seconds of fast ones. Battery saver, Balanced and Ultra stay as they are. Edges, glow, shadows, people and plants differ as well (`packages/renderer/src/quality.ts`).
- **Play** and **Grove** under Fun go to stages of other events, the Playground and the prayer grove. The page loads them only then, with `?place=` in its address, and "Back to Why Not" at the top left leads back. They are listed in `extras/places.ts`, and each brings what its page needs in its own `page.ts`. The app has both too, but [hides them](tools/unreal/StageSimulator/README.md#the-other-stages).

Two stages of one event share its place, sun and streets. A stage somewhere else is a new event.

Every light has a *role* (what it is, such as `edge` or `flower`; light programs use it) and a *zone* (which part of the stage it lights). A stage has at most eight zones.

## Folders

- `events/<event>/`: where and when it is (`event.ts`, `site/`), its stages, and extras for its page such as the sandworms.
  - `stages/<stage>/exports/`: the files for other programs, made from the code.
  - `stages/why-not/facts.md`: what we know about the real devices, lights and power, and what we only assume.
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
| `pnpm bridge [event] [stage]` | Receives sACN or Art-Net for the stage page and for Unreal. A test page shows the pixel colours: http://localhost:8090. |
| `pnpm akai [event] [stage]` | A [virtual Akai APC mini mk2](#the-virtual-akai) on the screen, which plays the stage directly or through MadMapper: http://localhost:8091. |
| `pnpm fake-madmapper sacn` | Sends test light to the bridge, in place of MadMapper. |
| `pnpm rekordbox ["part of a name"] [--out songs.json]` | Shows the parts that rekordbox found in the songs on this computer: intro, up, down, chorus, outro, with times and loudness. It only reads. Keep the file it writes out of the repo, it holds the names of your songs. |
| `pnpm replay <what>` | Tests a stage [without a screen](#testing-without-a-screen): as numbers, pictures or a video, and compares two versions. |
| `node tools/mcp/server.ts` | Lets AI agents use the [Unreal app](tools/unreal/StageSimulator/README.md#agents). Claude Code starts it by itself. |
| `pnpm poster [event]` | Takes the pictures that the page shows while it loads. Needs Chrome, or another Chromium browser named in `CHROME`. |
| `pnpm test`, `pnpm typecheck` | Tests and types. |
| `pnpm lint` | Finds likely mistakes in the TypeScript. The rules are in `oxlint.config.ts`. |

Without names, commands use AfrikaBurn and its first stage; `check` looks at everything.

Before a push, run `mise run check`. It does all the checks in one go: types, the linter, tests, `pnpm check`, a build of every event, and every button of the built pages, pressed in Chrome (`node tools/check/press.ts`, or another Chromium browser named in `CHROME`). GitHub runs the same checks on Linux, Mac and Windows for every pull request, the buttons on Linux only.

MadMapper lights the Why Not stage in [Unreal](tools/unreal/README.md) through the bridge: tried on 24 December 2026 with all lights, over sACN, with MadMapper Demo 6.2.2 on a Mac.

### Testing without a screen

`pnpm replay` plays and draws a stage without the app, a window or a graphics card. It is made for agents, and for checking a change before anyone looks at it.

    pnpm replay numbers                      # what every light does: all light programs, all looks of playing live, and a made-up song
    pnpm replay pictures                     # the set that is compared: every view, light program, time of day and live look
    pnpm replay picture --view "DJ view" --light Heartbeat --hour 21 --size 1600x900
    pnpm replay video --live Peak --look "Great star" --mood Ocean --seconds 10
    pnpm replay picture --theme Thai         # in another theme
    pnpm replay compare before after         # what differs between two folders
    pnpm replay --help

- **Numbers** come from the code that the page and the Unreal app share, faster than real time: 150 seconds of a song take about 12. `numbers.json` has the light of every part of the stage twice a second, the laser, the flashes, what the flash limiter takes away, and what the show decided and when. `colours.gz` has every pixel. `--songs` plays songs from `pnpm rekordbox --out` instead of the made-up one.
- **Pictures** show the web page, not the Unreal app. The page's clock stands still and is moved by hand, so the same code gives the same picture, bit by bit. That holds on one computer with one browser: another one may round differently, so never compare pictures from two computers. `pictures` takes one of them twice and stops if it differs.
- They need Chrome, or another Chromium browser named in `CHROME`. A picture takes about 15 seconds, the whole set of Why Not two to three minutes. A video needs `ffmpeg` and about a second for each frame, and has no sound.
- **To compare two versions**, make both with the same options, for example the older one in a `git worktree`: `pnpm replay pictures --out before` there, `--out after` here. The report `index.html` shows both side by side, with the differences in white.
- **Every pull request** that touches the lights or the page gets this on GitHub (`.github/workflows/compare.yml`), against `main`. The summary of the check "Before and after" lists what differs, and its file `before-and-after` has the pictures for 14 days. It does not fail because something looks different. Nothing of it goes into the repo.
- What it cannot tell: how the Unreal app looks, its buttons, flicker on a real screen, and frames a second. That still needs the app.

### Publish the page

GitHub can host the Why Not page: [Actions > Publish the page](https://github.com/trueter/stage-simulator/actions/workflows/pages.yml) > Run workflow. It only runs when somebody starts it, and puts what is on `main` on the web for everyone. Before the first time, choose "GitHub Actions" as the source under Settings > Pages.

Only this page counts [how it is used](docs/usage.md), because it is built with `VITE_STAGE_USAGE=yes`. `pnpm dev` and every other build count nothing. To try it: `node tools/usage/listen.ts` in one window, and in another `VITE_STAGE_USAGE=http://127.0.0.1:8099 pnpm dev afrikaburn-2027`.

### Make a release

1. In the [change log](CHANGELOG.md), move the lines under "Not released yet" under the new version and its date, and merge that.
2. [Start a release](https://github.com/trueter/stage-simulator/releases/new?prerelease=1) and type a new tag: `v` and the version, such as `v0.2.0`, on `main`. Leave "pre-release" on. The third number goes up for repairs, the second for anything new. The change log's lines fit as its description.
3. On a Mac and on a Windows PC that can [build the app](tools/unreal/StageSimulator/README.md), in a folder of its own: `mise exec -- node tools/release/release.ts`. It builds the newest release that has no file for that system yet, and uploads it. To try the app first, add the version and `build`, and later the version and `upload`. What it says at the end under "To try it" is the app as people will get it.
4. When both files are there, the pre-release becomes the newest release, and the links above lead to it.

The app updates itself with [Velopack](https://velopack.io). `release.ts` packs it for that and uploads the packages too: keep them on GitHub, because the next release needs them to find out what has changed. Only code on `main` is built. The folder is made once with `git worktree add --detach ../stage-release origin/main`.

### Live light data

The stage page shows what MadMapper or a lighting desk sends as Art-Net or sACN:

    pnpm bridge afrikaburn-2027 why-not
    pnpm dev afrikaburn-2027

Then, in DMX, switch on Show what the bridge receives. The LEDs and the light round them come from the same data. The laser and the tent video are not part of it, so they stay off meanwhile. When the source stops, the last light stays and the page says so; when the bridge stops, the page plays its own program again and keeps trying to reach the bridge. Tested on 25 December 2026 with `pnpm fake-madmapper` over both protocols, not yet with MadMapper itself.

**When all lights go dark by themselves**, it may be MadMapper's demo. [MadMapper says](https://docs.madmapper.com/madmapper/6/faqs) that its demo blacks out DMX lights once every 30 seconds. Only a license ends that. The page and the Unreal app say so while it may be the reason. They cannot be sure, because the data looks the same as a dark show:

- Measured on 26 December 2026 by listening to the sACN of MadMapper Demo 6.2.2 on a Mac for 200 seconds: it goes on sending, with every channel of all 60 universes at zero. It was dark for 9 seconds from 4.7, 74.6 and 144.6, and for 20 seconds from 36.4 and 116.4, and dark again from 196.4 until the measurement ended. That is not the 30 seconds of the website. Torsten said on 26 December 2026 that the show itself never goes fully dark, so both rhythms come from the demo.
- So the message comes when all light has been at zero for half a second and the sender may be MadMapper: over sACN it calls itself "MAD", Art-Net does not name its sender. After 25 seconds it says only how long it has been dark.

- The bridge and the page must have the same stage with the same addresses. After a change of sizes under Planning that moves an address, the page shows no live light until the original sizes are back.
- The bridge can be reached only from the computer it runs on, and only by pages from that computer. For a stage page on the web, name its address: `pnpm bridge afrikaburn-2027 why-not --allow https://stage.example.com`. Some browsers still refuse, or ask first.
- To try it without MadMapper, on this computer only: `pnpm bridge afrikaburn-2027 why-not --interface 127.0.0.1` and `pnpm fake-madmapper sacn afrikaburn-2027 why-not --interface 127.0.0.1`. Never run `fake-madmapper sacn` without `--interface 127.0.0.1` on a network with real lights: it would light them. With `--blackouts` it goes dark for 9 of every 30 seconds and calls itself MAD. With `--copies 100` every packet comes a second time, 100 ms later.

### The virtual Akai

To practise with pads and faders before there is a real controller. The window looks like an Akai APC mini mk2 and stands beside the app or the page:

    pnpm akai afrikaburn-2027 why-not

What every pad and fader does is written in one place, `desk.ts` beside the stage's `show.ts`. From the top:

| Row of pads | What it does |
| --- | --- |
| 1 | Start at the left: the first look in the first colours. Safe light in the right corner |
| 2 to 5 | The looks: peak, lift, groove, then rest and breaks |
| 6 | Colours: Ember, Ocean, Dusk, Oasis, and the calm ones of each for breaks |
| 7 | Last bar, alone in the third place. The others are free, for the laser |
| 8 | Blackout in the left corner while it is held, and four accents at the right |

- **Looks and colours are separate.** A look goes on when the colours change, and the colours stay when the look changes. Only First light brings its own, until somebody picks others.
- **The Movement fader makes any look calmer.** At zero its lights stand still, each as bright as it is on the whole. Accents still come. The other faders are for groups of lights, and the last one is the master.
- **Every look has one lead:** one kind of light, or one shape that crosses the dark stage. The rest is dark or still, so that you know the pad by what moves. The sign and the light at the DJ always stay.
- **What you press is there within a second.** What changes by itself still fades in over several beats.
- **The accents Star, Sign and Flowers pull the rest down** to about an eighth of its light while they last. How far is our guess.
- **Last bar: hold it just before the drop, and let go on the beat.** Meanwhile only the sign and the tips of the pyramids are lit. Letting go always fires the drop, with the next look of the top row. No other pad lies beside it, so that nobody hits it by mistake. In MadMapper it has not been tried, and neither has pulling the rest down.
- The pad of what runs pulses, as with MadMapper's own module.
- **The page says what you should see.** Point at a pad or fader, or press it, and read where to look, what moves and how long it takes. The list of all of them stands beside the device in a wide window, and below it in a narrow one. The words for a look are in `show.ts`, beside the look itself: change both together.

The rows follow that module's grid. Nobody has played this layout with music yet. The presses can go two ways, one at a time:

- **Straight to the stage.** The tool follows `desk.ts` itself, with the looks and accents of [playing live](#playing-live), and sends the light as sACN on this computer only. It needs no MadMapper, no license and no Akai. The Unreal app takes the light by itself. The page needs `pnpm bridge` and its switch in DMX, as for [live light data](#live-light-data). Both then say that MadMapper runs the lights, because they cannot tell the difference. The laser stays dark, as with all light data from outside. Close MadMapper meanwhile, or both light the stage.
- **Through MadMapper.** The same presses go out as MIDI from a device called "APC mini mk2 Control", and MadMapper lights the stage. MadMapper has to be set up to do what `desk.ts` says: nothing reads that file for it. This way shows whether it really does. macOS only, and it needs Xcode's command line tools, which build `midi.swift` the first time.

To set up MadMapper, tried with the demo 6.2.2 on 30 December 2026:

1. Under Preferences > Project > MIDI, tick "APC mini mk2 Control". It was ticked by itself.
2. Blackout: in the Master tab, right-click Master > Add Control > MIDI. Choose the event type Note and the number 0. Set the target range to 1 on the left and 0 on the right, so that the pad darkens while it is held.
3. Master fader: the same with DMX Master, as Control Change with the number 56.
4. A scene on any pad: right-click it > Add Control > MIDI, as Note with the number of the pad. The module below does that by itself for its grid.

Measured there: dark 30 to 43 ms after the press, light about 30 ms after letting go, and no light in between when the scene and the master change meanwhile. Scenes cut, unless they get a transition time, while the looks of the direct way fade. The lamps of the pads do not follow the scenes with these steps.

For lamps that do, add MadMapper's own module: Modules tab > + > Control Surface. Tried with the same demo and the virtual Akai on 31 December 2026:

- It chose "APC mini mk2 Control" by itself. The top row of pads, from note 56, then plays the scenes of the Show Sequencer from left to right. The rows below play the cues: line 1 is the row from note 48, line 3 the one from 32, line 5 the one from 16. Tried on 1 January 2027 with four cues in these lines.
- **The pad of the running scene pulses**, the others are steady. During a blackout it already shows the scene that comes next.
- **Give every scene a colour** (the three dots on the scene > Color), and its pad gets it. Without one it is a grey of 9 %, hardly visible.
- The blackout on pad 0, the master fader and scenes on other pads go on working beside it. Their own lamps stay dark. If a cue lies in the grid where one of these pads is, a press would probably start both, so keep those places empty.
- **How we want to use it:** only Start and Safe light are scenes, because a scene stores everything, also colours and faders. Looks, colours and accents are cues, in the lines of the grid that `desk.ts` has them in. Our looks have to be built again in MadMapper for that.

Two looks and two colours as cues, tried on 1 January 2027 with the demo 6.2.2. Both looks were the same pattern on all lights, with and without its own movement:

- **Looks and colours stay apart**, if each cue stores only what belongs to it. A colour changes 45 to 62 ms after the press and the pattern goes on. In one of ten changes a single picture stood out, and we do not know why.
- **A scene brings back its own colours.** After Start or Safe light, press the colour again.
- **Only the pad pressed last pulses**, in the whole grid. After a colour, no lamp shows which look runs. The virtual Akai on its direct way shows both, so there the two differ.
- **A cue can wait for the beat:** three dots on the cue > Launch Quantize. With "1 bar", four presses at any moment started within 9 ms of a bar. The pad does not show that it waits.
- **Tap** works: in the Master tab, right-click TAP > Add Control > MIDI, as Note with the number 112. Eight taps at 92 beats a minute gave 91.975. Ableton Link is a button in the same place, not tried.
- **Movement** is best on Master Speed: in the Master tab, right-click Master Speed > Add Control > MIDI, as Control Change with the number 55, with 1 (normal speed) as the right end of the target range. Six slow moves gave no jump. It is meant for all patterns at once, but only one was tried. At zero that one stood still, while colours, looks, the blackout and the master went on working, and afterwards it continued from where it stood. How bright it is at zero depends on where it stops: between 76 and 139 % of the average while it moves, where the virtual Akai's direct way takes the average. Mapped to the Size of one pattern instead, it jumped in four of six moves.
- **The blackout failed once.** One press of pad 0, held for 1.2 seconds with Movement at zero, did not darken the light. The 114 presses after it did. Whether MadMapper ever got that press is not known, so try the blackout often on the real Akai before relying on it.
- Switch off "Enable Device Arrow Keys" in the module, so that no button moves the grid away from the pads.
- **Do not build the real show in the demo.** It says that the full version cannot open its projects.

Good to know:

- Hold Space for the blackout and click other pads meanwhile. Shift and a click keeps a pad held.
- **A blackout is dark while it is held**, also when a look or a fader changes. Letting go shows the newest state. The master at zero is a blackout that stays.
- **Pull the cable** shows what happens when the USB cable comes out. A pad that was held is never let go for the program behind it. To end a blackout that hangs, put the cable back, press the pad and let go. With MadMapper, leave the cable out for ten seconds first: after three seconds it found the device again in two of four tries, after six or more in four of four. MadMapper's own Master slider on the laptop is the second way out. Whether a real Akai does the same is not known.
- The flash limit counts for looks and accents, not for a hand that taps the blackout.
- Never compared with a real device: its MIDI name on a Mac, and the notes and colours, which come from people who own one (sources in `tools/akai/apc.ts`).

### Playing live

`packages/lights/src/live-play.ts` turns what somebody presses into light. The page and the Unreal app share it and only bring the buttons.

- **Beat and colour are separate.** A look says how much of three colours each light gets, and how that moves with the beat. A mood says which three colours those are. So a beat changes how bright the light is, never its colour. The colours hold for a whole chapter of the song, and new ones come only in a calm part, after 512 beats.
- **The laser belongs to the show.** Each look says what the laser does: its pattern, how many beams and how fast, in the second colour of the mood. It is dark in calm looks.
- `tempo.ts` counts the beats. When a tap shows that the count is early or late, it runs up to half as fast again or half as slow until it fits, so the lights never jump.
- The levels, looks, moods, moments and accents of a stage are its `live` part in `show.ts`. How bright each part is on which level is our choice so far. Nobody has tried it with music on the real lights.
- **Every look has one movement of its own** across the stage: from the left to the right, from the ground into the roof, round the stage, from the middle to both sides, rings from the sign outwards. Only the legs of the pyramid keep the beat, and softly. A test makes sure that the other lights do not blink with it, and that the looks of one level move differently.
- **A new chapter brings the next look of its level, and the first two of the three colours change places**: what glowed amber is purple then, and the laser takes the amber. So the first and the second groove of a song look different, also from far away. A rest and a drop put them back. After a short break the look from before comes back, and so do the look and the colours of a part that comes back, such as the refrain.
- Buttons are one source. Whatever hears or knows the music can call `hear()` with what it knows: tempo and beat, a level, a moment, an accent, a build or a drop. It leaves out the rest, and the last source to say something counts.
- `spectrum.ts` and `ear.ts` are such a source: they take sound apart and look for the beat, the strength, a build and a drop. They were set with made-up music (`test-beat.ts`). Real music was tried once, in the Mac app on 27 December 2026: the show went with it, and the chapters were not compared with the songs. A tempo can be heard twice or half as fast: ÷2 and ×2 put it right. Twice, half or three quarters of the tempo must stay ahead for twelve seconds before it takes over, so that the beat does not go back and forth. `parts.ts` hears where another part of the song begins, by comparing the seconds after a moment with those before it, in sound and in notes. It listens for the smallest differences 32, 64 or 96 beats after the last part began, for bigger ones after 16 or 48, and wants the most in between. Then it compares the beginning of the part with those of all the others, mostly by their notes, and knows it again if it was there before. It doesn't know what a refrain is. `chapters.ts` makes rest, groove, lift, peak and break from that: a part that is fuller than the one before is a lift, a calmer one a groove, and one that comes back is what it was before. In a song without drops, the fullest part that comes back is the peak. A drop comes at once, a break after ten beats without bass, a new part after about four seconds.
- **How well it hears the parts** was measured on 28 December 2026 with 16 recordings under free licenses, two of them pop songs with a singer. They are not in this repo. As nobody has marked their parts by hand, another program did, which hears the whole song at once and is wrong at times too. Of its 158 changes, the show finds 120 within ten seconds, half of them within about four; it found 64 before. It also makes about one change a minute where the other program has none. Of the parts that come back, it knows about four in five. The numbers in `parts.ts` were set with the same recordings, so expect a little less with other songs. `listen.ts` puts it all together and keeps the list of what happened, for the page and [the Unreal app](tools/unreal/StageSimulator/README.md#listening-to-music).
- Listening to the computer needs Chrome or Edge, at localhost: pick the whole screen, or the tab with the music, and switch on its sound in the sharing window. A Mac asks once for permission to record the screen and the system's sound. The page saves nothing and sends nothing anywhere.
- Ableton Link is another source, for tempo and beat only: `tools/link` reads what rekordbox, Ableton Live and others share, and `pnpm dev` passes it on to the page, which can't read the network itself. So it works only while `pnpm dev` runs the page. Meanwhile the ear's own tempo doesn't count. [How it behaves](tools/unreal/StageSimulator/README.md#ableton-link), the same as in the app.
- **A song that rekordbox has analysed** is known beforehand. Play it on the page with Live > Music file, while `pnpm dev` runs on the computer with rekordbox: the page finds it by the name of the file (`tools/rekordbox/serve.ts`), and beat and chapters then come from there instead of from the ear. `known-song.ts` makes a plan from the parts: neighbours of one kind become one chapter, the light gathers before a drop, new colours come in a long break, and the second drop gets another picture. The panel shows the chapters, and a press on one goes there, two bars earlier. How the parts become chapters is our choice, made with one real song. The Unreal app can't do this yet: it plays no files, and neither the sound nor Link says which song it is.
- Chrome can't play AIFF files, so `aiff.ts` turns them into WAV on the page. Compressed ones it can't.
- `limit.ts` is the flash limiter. It comes after all of this, so no source gets round it. It looks at each kind of light in each zone, at each zone and at the whole stage, separately for red, green and blue, and counts light that rises by a tenth of its full strength. The limit of three in a second and the tenth follow [WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html), which is written for screens. Lights that take turns within one kind, as in a chase, do not count.

### MadMapper

`exports/madmapper-lights.svg` brings a stage's lights into MadMapper 6.1 or newer with File > Import Fixtures..., with their places, pixels and addresses. Before the import, switch on sACN under Preferences > Project > DMX, as an output: MadMapper counts sACN universes from 1, as our light list does, and we believe it counts from 0 for Art-Net, or with no output. The laser is not in the file, single lights are one RGB pixel, and strips that run into the next universe are cut in two.

Three Python scripts in `events/afrikaburn-2027/site/` worked out the streets and mountains. The one for the streets needs the aerial photo as `src.jpg`, which is not in this repo.

## License

The code is under the [MIT license](LICENSE). The designs of the stages, the pictures and the traced streets are not: [NOTICE.md](NOTICE.md) says what is left out. The downloaded app has [its own terms](tools/release/licence.txt).
