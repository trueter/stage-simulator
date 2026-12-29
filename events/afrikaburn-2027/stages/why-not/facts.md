# Why Not: facts and assumptions

What we know about the devices, lights and power of the real stage, and what we only assume. [AGENTS.md](../../../../AGENTS.md) explains the states and how to record a fact. [`lighting-setup.md`](lighting-setup.md) has the plan and the reasons behind it.

Sizes are not repeated here. They are in the measured drawing, `#plan-list` on the stage page, each with a code and a source. The cables are in the wiring plan, `#wiring-list`, in the same way.

**You know one of these?** One reading helps more than anything else in this repo. Tell your agent, or type it into the page and press "Copy corrections". **You are an agent?** Ask the person you work with, see [AGENTS.md](../../../../AGENTS.md#if-you-are-an-agent-ask-for-facts).

Status on 30 December 2026: **nothing in this file has been measured yet.** "The notes" are our own "Lights 2k27" notes, which are not in this repo.

## Find out first

The order is by how much depends on the answer.

| | What | How | What it settles |
| --- | --- | --- | --- |
| 1 | Which controllers, strips and power supplies do we own? | Photograph every label. Fill in the table under [Devices](#devices). | What can be used, and what must be bought |
| 2 | Watts per metre of each strip | [Measure a strip](#measure-a-strip) | Power supplies, cables, generator |
| 3 | Heights: main pyramid (M2) and container corner posts (C6) | Tape or laser measure, from the ground to the top. If they are not built yet, ask the builder for the planned height. | The conflict in L1 and L2: the notes' 6.50 m and 8.50 m need the pyramid top about 3.6 m above the posts, and the model has 1.2 m |
| 4 | Pyramid legs: thickness (M8), and how long those of the small pyramids are from the top to the deck | Tape. If they are not built yet, ask the builder. | Strip to buy: the model needs 3.5 m for each small leg |
| 5 | What power do we get on site: source, volts, amps, sockets, hours a day? | Ask whoever organises power for the camp | The upper limit for everything |
| 6 | Do star and pyramid strips have the same LED chip and voltage? (Q1) | Photograph both labels | Whether they can share one line, as the [wiring plan](lighting-setup.md#wiring-a-first-draft) assumes |
| 7 | How long can the data wire to the first LED be? (Q7) | Try 3, 4 and 5 m with the real controller and strip | Where the controllers can stand. The way in the model is 4.4 m, longer than both opinions |
| 8 | Diameter of the Why Not sign (W1), and does it get single LEDs that can be controlled? | Ask whoever builds the sign | 0.80 m or 1.40 m, and two circuits or 680 pixels |

The other heights are assumed as well: small pyramids (S3), deck (D4) and booth (B2). Q1 to Q8 are the questions of the wiring plan. The page lists them all under "Nobody knows yet", and copies them as a task for an agent.

## Devices

Add a row for every device. "Have it" is yes only when someone has seen it.

| Device | Have it | How many | What we know | State and source |
| --- | --- | --- | --- | --- |
| Falcon F16V5 (controller) | ? | ? | Power inputs take 5 to 13 V. 680 pixels per output at 40 frames a second. | Documented: [shop page](https://pixelcontroller.com/store/featured/88-f16v5.html) and spec sheet, see `lighting-setup.md` |
| QuinLED Dig-Quad V3 (controller) | ? | ? | Takes 5 to 24 V. | Documented: [maker's specifications](https://quinled.info/quinled-dig-quad-pre-assembled-v3-1-specifications) |
| SP608E (controller) | ? | ? | We found no DMX or network input, so MadMapper could not drive it. | Assumed: nothing found in a search. Check the device and its manual. |
| Flower umbrellas, new | ? | 8 or 16 | An eight-sided umbrella with an LED spiral, no rays. Width, pitch and number are open. | Assumed: sketches of our LED hardware person, 29 December 2026, who is not sure yet. The options are in [`lighting-setup.md`](lighting-setup.md#flower-umbrellas-not-decided). |
| Flower umbrellas of the old show | ? | ? | 120 RGB LEDs each | Documented: the old show's MadMapper project, `reference/old-show/`. Not counted on a real one. |
| Why Not sign | ? | ? | 0.80 m, two DMX circuits, no control of single pixels | Documented: production sheet. **Conflict**: the model has 1.40 m and 680 pixels. |
| Power supplies | ? | ? | Nothing | Open |
| Laser | ? | ? | Nothing. The one in the model stands for no real device. | Open |

For each device, write down maker and exact model, volts, highest amps or watts, inputs and outputs, and whether it was tested, with the date. For a strip also the LED chip, pixels per metre, colour order and the length you have.

## Lights

| What | Number | State and source |
| --- | --- | --- |
| Main pyramid strips | 4 of 5 m, 20 pixels per metre, 24 V | Documented: the notes |
| Pyramid strips, LEDs in one pixel | 36, which all show the same colour. Our counts are pixels, not LEDs. | Assumed: the stage lead in a message, 30 December 2026. The strip's label or data sheet would make it documented. With 20 pixels per metre that is 720 LEDs per metre, worked out. |
| Pyramid strips, how they lie | Straight along the legs, on the main and the small pyramids. One line on each side as seen from the front. | Decided by Torsten, 27 December 2026, the main one after the first design picture. Before, the model wound them round the legs. |
| Small pyramid strips in the model | 8 of 3.5 m, 20 pixels per metre, from the top down to the deck | Assumed: the length comes from the assumed heights S3 and D4. Not in the notes. |
| Pyramid strips, side of the leg | Front legs: the front. Rear legs: the rear, so that they do not show as a second line. | Assumed for the rear legs: the picture does not show them. |
| Star strips | 5 pixels per metre, 24 V | Documented: the notes |
| Star, length | 99 m needed and 100 m there, or 103.5 m | **Conflict**: the notes, and the model in straight lines without sag |
| Containers, trees, front stage | 20 pixels per metre, 185 m together | Assumed: the density is a guess, the length comes from the model |
| Lights behind the DJ and on the booth | 4 behind, 3 in front of the booth, single RGB lights | Assumed: suggested by the first design picture, 26 December 2026. Not in our notes. Number, places and strength are guesses. The builder and whoever plans the lights would have to agree. |
| Flowers | 16, 66 cm wide, with 449 LEDs each, 2.5 cm apart | Assumed: one of several options in the sketches of 29 December 2026, chosen for a trial. **Not decided**, see [`lighting-setup.md`](lighting-setup.md#flower-umbrellas-not-decided). The sketches' price tables count 8, not 16. |
| Channels of a strip | 3 for every pixel: red, green, blue | Documented for the flower umbrellas of the old show, see Devices. Assumed for all other strips, the new umbrellas too: a strip with white LEDs as well needs 4, which would move most addresses. Read the strip's label. The order of the colours is not known either. |
| Channels of single lights | 3 each: red, green, blue | Assumed: no device is chosen |
| Channels of the sign's filled areas and of the laser | 4 and 16 kept free | Assumed. The model colours the sign with the first three. What the others do depends on the devices. |
| Neon clouds between the small pyramids | 2, each with an outline and five curls, 126 pixels, 20 per metre. Front and back show the same pixels. | Pixels asked for by Torsten, 27 December 2026. Everything else is assumed: shape and size follow the design picture, number and density of the pixels are a guess, and so is one address for both sides. Not in the notes. To settle it: ask whoever builds them, before ordering strip. |
| Whole stage | 12,734 pixels, 511 m of strip, 94 universes | Assumed: worked out from the model. The notes cover only about 920 pixels. |
| Brightness of a white pixel | about 18 lumens | Assumed: a guess for the Unreal picture |

## Power

| What | Number | State and source |
| --- | --- | --- |
| Pyramid strip, watts per metre at full white | ? | Open |
| Star strip, watts per metre at full white | ? | Open |
| Flower umbrella, watts at full white | ? | Open |
| Why Not sign, watts | ? | Open |
| Controllers, computer, network, watts | ? | Open |
| Sound system, watts | ? | Open |
| How far a strip runs before it needs power again | about 10 m for 24 V strip | Assumed: [ENTTEC's advice](https://support.enttec.com/pixel/pixel-strip/5v-vs-12v-vs-24v-pixel-tape-how-to-choose) for strips in general. Check the data sheet of ours. The notes feed at least 52 m from one end. |
| Data wire from controller to first pixel | 3 m at most, or under 4 m | **Conflict**: [ENTTEC's advice](https://support.enttec.com/pixel/pixel-controllers/pixel-controller-cabling) in general, and the experience of the stage lead from earlier stages, 29 December 2026. Neither was tested with our gear. |
| Power on site | ? | Open |
| **Whole stage** | ? | Open. Do not estimate it from the 511 m above as long as the watts per metre are unknown. |

## Wiring

The order, the ways and the lengths are in `wiring.ts` and on the page, `#wiring`. The reasons are in [`lighting-setup.md`](lighting-setup.md#wiring-a-first-draft).

| What | Now | State and source |
| --- | --- | --- |
| Place of the controllers | Together on the roof of the left container | Decided in a call between Torsten and the stage lead, 29 December 2026. Where on the roof is assumed. |
| Place of the light desk | In the right small pyramid | Decided by Torsten, 30 December 2026 |
| Star and pyramids as few long lines, not one line for each strip | Two lines, of 638 and 840 pixels | The idea comes from the stage lead, 29 December 2026. That it is two, and their order, is our proposal: assumed. The numbers of pixels are worked out from the model. |
| Pixels on one output of the controller | 1,024 at most | Assumed: the stage lead says that it is normally easy, 30 December 2026. The Falcon's spec sheet has the same number, at 20 pictures a second, and 680 at 40. Not tried with our gear, Q6. |
| Chip of new lights | WS2811 at 24 V, three-pin xConnect plugs | Documented as a design target: the flower umbrellas' design review of 29 December 2026. What we own may differ, Q1. |
| Strips at 24 V | Yes | Documented for the main pyramid and the star: the notes. Assumed for the small pyramids. |
| Ways and lengths of all cables | See the page | Assumed: worked out from the model, whose heights are assumed |
| Where the mains power arrives | Behind the left container | Assumed. Open, Q4 |
| The computer with MadMapper | At the light desk | Assumed. Open, Q8 |

### Measure a strip

You need the strip, its power supply, a controller, and a DC power meter between supply and strip, rated for the volts and amps of the strip. Stay on the low-voltage side. For the mains side use a plug-in energy meter, and never open mains wiring for a measurement.

1. Lay the strip out flat. On its reel it gets too hot at full power. Write down the strip's label, its length in metres and its pixels per metre.
2. Set every pixel to full white, without a brightness limit in the controller. Many controllers have one switched on.
3. Read volts and amps at the start of the strip. Read them again after ten minutes.
4. Read the volts at the far end. A large drop means that this length needs power from more than one place.
5. Do the same with all pixels black, and with one typical light program.
6. Read the plug-in meter too. It includes what the power supply loses.

Watts are volts times amps. Divide by the length for watts per metre. Copy this into the log below:

    Date, who (role), strip and its label:
    Length, pixels per metre:
    Full white: ... V, ... A at the start, ... V at the end. After 10 minutes: ... V, ... A
    Black: ... A. Program "...": ... A
    Plug-in meter at full white: ... W
    Brightness limit in the controller: off, or ...

## Log of measurements

The newest first. Keep the raw readings here, and use the results in the tables above.

None yet.
