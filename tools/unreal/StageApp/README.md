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
| Control and L | Switches between Unreal's own lights and [one shader for all LEDs](#one-shader-for-all-leds) |
| Control and R | Shows or hides frames a second, CPU (share of the whole processor that the app takes) and GPU (share of a frame's time that the graphics chip works on it) |

## Two ways to run it

Both need Unreal Engine 5.9, Xcode and Node (`mise install`, `pnpm install`), and the stage as `../StageTest/run.sh` and then `../StageTest/run.sh live` have built it.

    ./app.sh run     # for work on the app: builds what has changed and starts it at once
    ./app.sh         # to use it or hand it on: packages App/Why Not Stage.app, which needs no Unreal
    ./app.sh full    # the same from the beginning, if something seems stale
    ./app.sh test    # runs the packaged app with a test signal that stays on this Mac, measures and takes pictures
    ./app.sh compare # the test once for each engine setting in question, about ten minutes
    ./app.sh shader  # the test with Unreal's own lights and with one shader for all LEDs, and pictures of both
    ./app.sh waits   # how long the graphics chip stands still between drawing steps, without Unreal

On an M1 Max packaging takes about three and a half minutes the first time and one to one and a half after that. Packaging again does only what has changed. The app is signed for the Mac that built it. Another Mac will warn before opening it, because it is not notarised by Apple.

## How it is made

- `app.ts` writes `Content/Data/stage.json`: channels, views, and the lights from `../StageTest/Scripts/tuning.py`. So the app has the same lights as the editor, and `STAGE_TUNING` works here too.
- `Scripts/level.py` turns the level of `StageTest` into the one of the app.
- `Source/StageApp/LightReceiver` receives the light data and knows nothing about Unreal. `app.test.ts` checks that it gives the same frame as `tools/bridge`.
- `Source/StageLight` and `Shaders` are the [one shader for all LEDs](#one-shader-for-all-leds).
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

## One shader for all LEDs

Off unless you turn it on: Control and L in the app, or `STAGE_SET=stage.LedShader=1 ./app.sh test`. With Control and R the app says which of the two is on.

Unreal draws one step over the picture for each light. With the shader, the 146 lights that throw no shadow are one step together. The six that throw one stay Unreal's.

- `LedGrid.cpp` notes once which lights reach which cubic metre of the stage, because the lights never move. So the shader asks about 26 lights for a point on a surface instead of 146 (counted in the front view, where 19 of them reach it).
- `LedLight.cpp` starts the shader through Unreal's official hook right after all surfaces are drawn, and sends it the colours of every frame. The engine is not changed.
- `Shaders/LedLight.ush` has the light itself: reach and falloff are those of Unreal's own point lights, as in the shaders of 5.9.0, and the reflection is close to theirs.
- `HideLights.cpp` keeps Unreal from drawing the same 146 lights again. Unreal still knows them, so bounced light and haze should stay. This is the only part that needs the inside of Unreal's renderer, so look here first if a new version of Unreal breaks something. If the lights are left on, the stage is twice as bright.
- If Unreal keeps its surfaces in another way than expected (Substrate's adaptive GBuffer), the shader does nothing and Unreal's lights stay. `./app.sh test` says so in its result.

`app.test.ts` runs the shader on the processor, without Unreal: a lamp gives as much light as it should, a surface never gives back more than it gets, and the grid gives the same light as asking all 146 lights.

Written on 25 December 2026 without a build: **not yet compiled in Unreal, and neither its speed nor its look are measured.** `./app.sh shader` does both. On the same day the packaged app became about ten times faster by a restart of the Mac, so what the shader still gains there is open. More certain is that further lights cost it less than they cost Unreal, because they add no steps.
