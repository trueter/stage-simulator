# Why Not Stage, the app

The Why Not stage at night, lit by what MadMapper or a lighting desk sends, with a camera that is easy to steer. No Unreal editor, no bridge.

It listens to Art-Net (port 6454) and sACN by itself. Until the first light data arrives, the LEDs show the colours of the light list. When the data stops, the last light stays and the app says so. The laser and the fourth channel of the sign's filled areas are not shown, nor are the crowd, the candles and the disco balls.

## Looking around

| Hand | What it does |
| --- | --- |
| Drag | Turns round the stage |
| Two fingers up or down, pinch, mouse wheel | Closer or further away |
| Shift and drag, or drag with the right button | Moves sideways, up and down |
| Option and drag | Looks around from where you stand |
| Arrow keys or W A S D, and Q E | Walks, and goes down or up |
| 1 to 9, or the buttons | Flies to a view |
| 0, or a double-click | Back to the first view |
| F, H | Full screen, help |
| Control and R | Shows or hides frames a second, CPU (share of the whole processor that the app takes) and GPU (share of a frame's time that the graphics chip works on it) |

## Two ways to run it

Both need Unreal Engine 5.9, Xcode and Node (`mise install`, `pnpm install`), and the stage as `../StageTest/run.sh` and then `../StageTest/run.sh live` have built it.

    ./app.sh run     # for work on the app: builds what has changed and starts it at once
    ./app.sh         # to use it or hand it on: packages App/Why Not Stage.app, which needs no Unreal
    ./app.sh full    # the same from the beginning, if something seems stale
    ./app.sh test    # runs the packaged app with a test signal that stays on this Mac, measures and takes pictures
    ./app.sh compare # the test once for each engine setting in question, about ten minutes
    ./app.sh waits   # how long the graphics chip stands still between drawing steps, without Unreal

On an M1 Max packaging takes about three and a half minutes the first time and one to one and a half after that. Packaging again does only what has changed. The app is signed for the Mac that built it. Another Mac will warn before opening it, because it is not notarised by Apple.

## How it is made

- `app.ts` writes `Content/Data/stage.json`: channels, views, and the lights from `../StageTest/Scripts/tuning.py`. So the app has the same lights as the editor, and `STAGE_TUNING` works here too.
- `Scripts/level.py` turns the level of `StageTest` into the one of the app.
- `Source/StageApp/LightReceiver` receives the light data and knows nothing about Unreal. `app.test.ts` checks that it gives the same frame as `tools/bridge`.
- `StageShow` puts a frame on the LEDs and the lights, `StageCamera` moves, `StageOverlay` takes mouse, trackpad and keys and draws the buttons.
- `icon.svg` is the emblem of the Why Not logo. The sizes in `Build/Mac/Resources/Assets.xcassets` are made from it.

## Speed

Measured with `./app.sh test` on an M1 Max with macOS 27.2.1, Unreal 5.9.0, a window of 1600 × 900, a moving show on every LED and 152 lights, on 25 December 2026:

| How it runs | Frames a second, over the nine views |
| --- | --- |
| `./app.sh run` | 24 to 29 |
| Packaged | 4 to 8 |

The settings are the same in both. In the packaged app the graphics chip is idle for more than 90% of the time: between many of the drawing steps, one for nearly every light, it waits until the next full millisecond. A small Metal program without Unreal does the same on that Mac as soon as the start of one step waits for the end of the step before. So the wait itself comes from macOS or the graphics chip; why the packaged app makes so many steps wait and the other does not is open. The Mac had been running for four weeks and has not been measured after a restart.

### Finding out more

Prepared on 25 December 2026 without a Mac, so neither command has run yet.

- `./app.sh waits` draws 150 small steps that wait for each other in different ways. On that Mac a step that waited before its corners took about 1 ms, one that waited only before its pixels 0.08 ms. If the last line, with the chip kept busy, is much faster than the one above, the chip dozes off between the steps. Run it before and after a restart or an update of macOS.
- `./app.sh compare` tries the settings listed in `app.sh` one at a time, `./app.sh compare run` the same without packaging. `STAGE_SET=r.One=1+r.Two=0 ./app.sh test` tries your own. Each result first says which value the engine really used, or that it has no such setting. Settings that the engine reads only while it starts, such as `rhi.Metal.*`, come too late this way.
- Let the app run for some seconds before recording a frame: at the start bounced light is still being built up, which looks like a slow app.
