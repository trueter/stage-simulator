# Unreal test

A test, not a second simulator: does the stage look better in Unreal Engine 5.9 than on our own page? It shows one moment at night with only the main pyramid and the Why Not sign lit, so that their light on the DJ booth, the tent and the containers can be compared.

Both pictures use the same model, painted textures, cameras, LED colours and light strengths. What differs is how the light travels: Unreal adds shadows from the LEDs and light that bounces off the tent and the floor. The crowd, candles, laser and disco balls are left out of both.

## Result

Run on 2026-12-23 with Unreal 5.9.0 on an M1 Max with macOS 27.2.1, without hardware ray tracing and MegaLights, which need an M2 or newer. The pictures are in `pictures/`.

- Better in Unreal: every LED lights its surroundings in its own colour, pink at the top of the pyramid and orange at the bottom. Our page mixes them into one colour for each light zone. The LEDs also throw shadows, and bounced light shows the wood on the front of the booth.
- Slower: about 9 frames a second in the editor, with only 110 lights, all throwing shadows. Nothing was tuned for speed.
- Not Unreal's doing: LED strips that are off look pale on our page because it gives them a faint glow of their own. The stars and clouds in the sky were not brought over.

## Speed

Measured on an M1 Max with 24 GPU cores, on battery, with every LED on the stage lit, in an editor window of 1938 × 1090. `pictures/speed/` has pictures of some of the steps, named by number, and all the numbers in `speed.json`.

| Step | Lights | Resolution | Frames a second |
| --- | --- | --- | --- |
| 1 | 316, no shadows | full | 8.5 |
| 7 | 316, no shadows | 67% | 17 to 19 |
| 13 | the 100 strongest, no shadows | 67% | 27 to 32 |
| 19 | 182 merged, shorter reach, no shadows | 67% | 34 to 36 |
| 21 | the same, 12 of them with shadows | 67% | 33 |

- Best for designing shows: step 21. Merged means that one light stands for up to three times as much strip; the strips still glow along their whole length.
- What it loses against all 316 lights: small spots of light along the strips melt into fewer, larger ones, and most LEDs throw no shadow.
- With only the 100 strongest, the tent and the containers go dark.
- The graphics chip is the limit, and the separate lights cost it the most. Bounced light and haze are cheap.
- Not measured: LEDs that change with a show, and a window of its own without the editor. The 50% steps were hardly faster than 67%, so that setting probably did not take effect.

## Run it on a Mac

Needs Unreal Engine 5.9 from the Epic Games Launcher, Xcode, and Apple's shader compiler (`xcodebuild -downloadComponent MetalToolchain`).

    tools/unreal/StageTest/run.sh        # Lumen in software: any Apple Silicon Mac
    tools/unreal/StageTest/run.sh speed  # afterwards: frame rates with the whole stage lit, at several quality levels
    tools/unreal/StageTest/run.sh live   # afterwards: the whole stage shows live light data
    tools/unreal/StageTest/run.sh full   # with hardware ray tracing and MegaLights: M2 or newer

It imports the model, builds the level, takes three pictures and closes. They land in `StageTest/Saved/StageTest/<mode>/`, with a `report.json` that lists what did not work. The options are at the top of `StageTest/Scripts/build.py`. If the engine is in another folder, put the path of its `UnrealEditor` in `UNREAL`. Unreal writes a security token into `Config/DefaultEngine.ini`, so git ignores that file and `run.sh` makes it again from `DefaultEngine.template.ini` every time: change settings there. `run.sh` fails if Unreal fails, or if the report of this run is missing or holds an error. To look around afterwards, open `StageTest.uproject`.

## Live light

`run.sh live` opens the stage and shows what MadMapper (or anything else) sends as Art-Net or sACN, on every LED and in the light around it. It uses the setting of step 21 above, with a slightly shorter reach of the lights and cheaper edge smoothing, and stays open until you close it; don't save the level when Unreal asks. The main [README](../../README.md#madmapper) says how to bring the lights into MadMapper. `run.sh live-test` sends a moving test signal that stays on this Mac, measures the speed and takes pictures.

On an M1 Max a moving show runs at 33 frames a second, as fast as a still picture (`pictures/live/`). The graphics chip is the limit; one light update takes the processor about 3.5 ms.

- `tools/bridge` receives the light data, as for our own page, and `run.sh` starts it. It needs Node (`mise install`) and `pnpm install`.
- `Scripts/live_data.py` turns every frame into a small picture with one dot per LED and a colour for each of the 182 lights. The surfaces that shine (strips, flowers, clouds, stars, umbrellas and the sign) look up their dots through the model's second texture coordinates, which `prepare.ts` writes. `Scripts/live.py` hands both to Unreal.
- The cloth of a flower shows the LED spiral behind it, as on our own page. `scene.test.ts` checks that every light has a surface that shows it.
- The laser and the fourth channel of the sign's filled areas are not shown.

## Folders

- `StageTest/`: the Unreal project. `Scene/` holds the model and the list of lights, both made by `prepare.ts`.
- `pictures/`: the same three views from our own page and from Unreal.
- `prepare.ts`, `page.ts`: make both again after the stage has changed. This needs Playwright, which is not part of this repo.

The brightness of the LEDs is a guess: about 18 lumens for a fully white pixel.
