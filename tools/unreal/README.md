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

- Best for designing shows of these: step 21. [Live light](#live-light) has gone on from there. Merged means that one light stands for up to three times as much strip; the strips still glow along their whole length.
- What it loses against all 316 lights: small spots of light along the strips melt into fewer, larger ones, and most LEDs throw no shadow.
- With only the 100 strongest, the tent and the containers go dark.
- The graphics chip is the limit, and the separate lights cost it the most. Bounced light and haze are cheap.
- Not measured here: LEDs that change with a show, and a window of its own without the editor. The 50% steps were hardly faster than 67%, so that setting probably did not take effect.

## Run it on a Mac

Needs Unreal Engine 5.9 from the Epic Games Launcher, Xcode, and Apple's shader compiler (`xcodebuild -downloadComponent MetalToolchain`).

    tools/unreal/StageSimulator/StageBuilder/run.sh        # Lumen in software: any Apple Silicon Mac
    tools/unreal/StageSimulator/StageBuilder/run.sh speed  # afterwards: frame rates with the whole stage lit, at several quality levels
    tools/unreal/StageSimulator/StageBuilder/run.sh live   # afterwards: the whole stage shows live light data
    tools/unreal/StageSimulator/StageBuilder/run.sh full   # with hardware ray tracing and MegaLights: M2 or newer

It imports the model, builds the level, takes three pictures and closes. They land in `StageSimulator/StageBuilder/Saved/StageBuilder/<mode>/`, with a `report.json` that lists what did not work. The options are at the top of `StageSimulator/StageBuilder/Scripts/build.py`. `run.sh` looks for the engine in `/Users/Shared/Epic Games` and `~/dev/unreal`; if it is somewhere else, put the path of its `UnrealEditor` in `UNREAL`. Unreal writes a security token into `Config/DefaultEngine.ini`, so git ignores that file and `run.sh` makes it again from `DefaultEngine.template.ini` every time: change settings there. `run.sh` fails if Unreal fails, or if the report of this run is missing or holds an error. To look around afterwards, open `StageBuilder.uproject` there.

## Live light

`run.sh live` opens the stage and shows what MadMapper (or anything else) sends as Art-Net or sACN, on every LED and in the light around it. It stays open until you close it; don't save the level when Unreal asks. The main [README](../../README.md#madmapper) says how to bring the lights into MadMapper. `run.sh live-test` sends a moving test signal that stays on this Mac, measures the speed and takes pictures.

On an M1 Max a moving show runs at 35 frames a second, up from 30 with the settings of 23 December on the same morning. The aim of 40 (25 ms a frame) is not reached. The graphics chip is the limit; one light update takes the processor about 3.5 ms.

| Settings | Lights | With shadows | Frames a second | Graphics, ms | of it lights | shadows | bounced light |
| --- | --- | --- | --- | --- | --- | --- | --- |
| before | 182 | 12 | 29.6 | 33.0 | 14.6 | 2.0 | 7.2 |
| bounced light at normal speed | 182 | 12 | 31.8 | 30.6 | 14.5 | 1.9 | 5.1 |
| and shorter reach at the edge | 182 | 12 | 35.3 | 27.6 | 12.0 | 1.4 | 5.1 |
| or three lights for each tree | 148 | 12 | 33.7 | 28.9 | 12.9 | 1.9 | 5.1 |
| or four lights for each tree | 152 | 12 | 33.4 | 28.9 | 13.1 | 1.9 | 5.3 |
| or 12 shadows where they show | 182 | 12 | 30.0 | 32.5 | 14.7 | 3.6 | 5.2 |
| or 8, 6 or 4 of them | 182 | 8, 6, 4 | 30.8, 31.2, 31.9 | 31.7, 31.2, 30.5 | 14.5 | 2.8, 2.3, 1.8 | 5.2 |
| **now**: normal speed, shorter reach, four lights for each tree, 6 shadows where they show | 152 | 6 | 35.4 | 27.5 | 11.2 | 2.3 | 5.0 |
| now, with bounced light at four times the speed | 152 | 6 | 32.7 | 29.7 | 11.4 | 2.4 | 7.2 |

Measured on 25 December 2026 with a moving test signal in an editor window of 1938 × 1090, on mains power, at 67% of the resolution. All numbers are in `pictures/live-2026-12-25/measurements.json`, those of 23 December in `pictures/live/live.json`. Edge smoothing takes another 4.8 ms.

- **Bounced light** follows the LEDs at normal speed. After a blackout a faint glow is still there after three seconds (`pictures/live-2026-12-25/blackout.jpg`, normal speed above). For a show with hard cuts, `STAGE_TUNING=update=4 run.sh live` makes it fade faster, so that the same picture is black after three seconds (lower row), and costs about 2 ms a frame.
- **Reach** is the largest gain. Lights at the edge (small pyramids and deck, trees, flowers, umbrellas, clouds) reach 25 to 35% less far. Those that light the booth, the tent and the containers keep their reach.
- **Trees**: each of the four has four lights, one for each part of it, instead of eleven or twelve. The LEDs still show every pixel, and the colours of a part mix as light does.
- **Shadows** come from the main pyramid and the sign, where they fall on the DJ, the booth and the speakers. Before, the brightest lights had them, which were the small pyramids and the garland. Such a shadow covers more of the picture, so six cost as much as the twelve before. The choice depends only on where the lights are, so no shadow comes and goes during a show.
- The pictures `before_*.jpg` and `now_*.jpg` show every LED in the colour of the plan. The tent and the containers look the same; at the booth the new shadows show.

`Scripts/tuning.py` has these settings, for `live.py` and `speed.py` alike. `STAGE_TUNING=before run.sh live` brings back the old ones, and single values can be changed: `STAGE_TUNING='now, shadows=4, reach.Trees=.5' run.sh live`.

To measure again: `run.sh live-test`, about 15 minutes, and **leave the Unreal window in front**. While another window covers it, macOS lets it draw about six times more slowly; such rounds do not count. `run.sh speed` needs the window in front as well, but does not notice when it is covered. `STAGE_TRY='now; now, shadows=4' run.sh live-test` compares settings of your own.

- `tools/bridge` receives the light data, as for our own page, and `run.sh` starts it. It needs Node (`mise install`) and `pnpm install`.
- `Scripts/live_data.py` turns every frame into a small picture with one dot per LED and a colour for each light. The surfaces that shine (strips, flowers, clouds, stars, umbrellas and the sign) look up their dots through the model's second texture coordinates, which `prepare.ts` writes. `Scripts/live.py` hands both to Unreal. `python3 Scripts/test_tuning.py` checks how the lights are worked out, and `pnpm test` runs it too; `Scripts/test_live_data.py` needs a running bridge and a signal.
- The cloth of a flower shows the LED spiral behind it, as on our own page. `scene.test.ts` checks that every light has a surface that shows it.
- The laser and the fourth channel of the sign's filled areas are not shown.

## Folders

- `StageSimulator/`: the stage as an app of its own, without the editor and with simpler camera controls. It has its own [README](StageSimulator/README.md).
- `StageSimulator/StageBuilder/`: an Unreal project of its own that builds the stage for the app. `Scene/` holds the model and the list of lights, both made by `prepare.ts`. `Places/` holds the same for the two stages under Fun.
- `pictures/`: the same three views from our own page and from Unreal, and what the speed tests of each day found.
- `prepare.ts`, `page.ts`: make both again after the stage has changed. This needs Playwright, which is not part of this repo.

The brightness of the LEDs is a guess: about 18 lumens for a fully white pixel.
