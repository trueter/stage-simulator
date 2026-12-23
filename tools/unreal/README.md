# Unreal test

A test, not a second simulator: does the stage look better in Unreal Engine 5.9 than on our own page? It shows one moment at night with only the main pyramid and the Why Not sign lit, so that their light on the DJ booth, the tent and the containers can be compared.

Both pictures use the same model, painted textures, cameras, LED colours and light strengths. What differs is how the light travels: Unreal adds shadows from the LEDs and light that bounces off the tent and the floor. The crowd, candles, laser and disco balls are left out of both.

## Run it on a Mac

Needs Unreal Engine 5.9 from the Epic Games Launcher, Xcode, and Apple's shader compiler (`xcodebuild -downloadComponent MetalToolchain`).

    tools/unreal/StageTest/run.sh        # Lumen in software: any Apple Silicon Mac
    tools/unreal/StageTest/run.sh full   # with hardware ray tracing and MegaLights: M2 or newer

It imports the model, builds the level, takes three pictures and closes. They land in `StageTest/Saved/StageTest/<mode>/`, with a `report.json` that lists what did not work. The options are at the top of `StageTest/Scripts/build.py`. To look around afterwards, open `StageTest.uproject`.

## Folders

- `StageTest/`: the Unreal project. `Scene/` holds the model and the list of lights, both made by `prepare.ts`.
- `pictures/simulator/`: the same three views from our own page.
- `prepare.ts`, `page.ts`: make both again after the stage has changed. This needs Playwright, which is not part of this repo.

The brightness of the LEDs is a guess: about 18 lumens for a fully white pixel.
