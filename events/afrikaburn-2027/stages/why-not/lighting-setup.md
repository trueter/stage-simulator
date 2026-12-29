# Why Not: open items for the real light setup

Status on 30 December 2026: there is a first draft of the [wiring](#wiring-a-first-draft). Little is decided, and nothing is measured. AfrikaBurn runs from [26 April to 2 May 2027](https://tickets.afrikaburn.org/afrikaburn-2027-theme/).

What is known about the gear and its power, and what is only assumed, is in [`facts.md`](facts.md). Record measurements there.

## Questions to answer first

- [ ] Which controllers, strips and power supplies do we already own?
- [ ] Is the old show's gear coming: the Falcon F16V5, the two Dig-Quads and the umbrellas?
- [ ] Which lights are must-have and which are a wish? See the table below.
- [ ] How thick are the pyramid legs, and how long are those of the small pyramids above the deck? The model guesses 11 cm, and 3.5 m of strip on each small leg. The strips are straight. On the DJ's pyramid they are 5 m on each leg, as the "Lights 2k27" notes plan it.
- [ ] Does the Why Not sign get addressable LEDs? The model has 680 pixels in it. The production sheet says two DMX circuits and no pixel control.
- [ ] Which LED spiral do the flower umbrellas get: how wide, how close together, and how many umbrellas? The model tries one of the options. See [Flower umbrellas](#flower-umbrellas-not-decided).
- [ ] What does AfrikaBurn require for lasers? A quick search found no rule, so ask the organisers.

## Next steps, in this order

1. [ ] List the gear and split the lights into must-have and wish.
2. [ ] Test one real strip in January, before ordering anything: MadMapper to a Dig-Quad over Art-Net, then to 5 m of pyramid strip. Measure the watts at full white. The [MadMapper demo](https://docs.madmapper.com/madmapper/6/faqs) is enough, but it can't save and blacks out DMX lights every 30 seconds.
3. [ ] Decide where controllers and power supplies go. The [first draft](#wiring-a-first-draft) has the controllers on the left container. ENTTEC advises [at most 3 m of data wire](https://support.enttec.com/pixel/pixel-controllers/pixel-controller-cabling) from a controller to its first pixel, the stage lead says under 4 m. Longer runs need [differential senders and receivers](https://kno.wled.ge/advanced/longdata).
4. [ ] Work out the total power, with the watts measured in step 2.
5. [ ] Set the final addresses, run `pnpm export`, and import [`exports/madmapper-lights.svg`](exports/madmapper-lights.svg) into MadMapper. The README says how. The import already works with the placeholder addresses.

## Wiring: a first draft

Draft of 30 December 2026, for the star and the three pyramids. It is the mode Wiring on the stage page and in the app: `pnpm dev afrikaburn-2027` and `#wiring`. **It is a proposal to argue with, not an instruction to build from.** All lengths are worked out from the model, so they are only as sure as its heights, which are assumed.

- **Controllers** on the roof of the left container, all together.
- **Line A**, 638 pixels: from the rear left post, with the main pyramid right after the first strip of the star.
- **Line B**, 840 pixels: from the front left post, with both small pyramids between the strips of the star. The page has the exact order.
- **A pixel is not an LED**: on the pyramids 36 LEDs show one colour and count as one pixel, says the stage lead. The numbers above are pixels, and only they count for the controller. For power every LED counts.
- **24 V** goes in at several places, not only at the start of a line.
- **Network** from the light desk in the right small pyramid to the controllers, about 23 m. A second cable lies beside it as a spare. Cables should not catch the eye: no yellow or other odd colours.
- **Mains** from behind the left container to the controllers, both sides of the stage and the desk. An electrician has to plan and check it.

Not in it yet: the sign, the flowers and trees, the containers, the deck edges and the clouds.

Problems we know of:

- [ ] **The data wire is too long.** From the controllers down to the first LED it is about 4.4 m in the model, because the star begins on top of the post, 1.3 m above the roof. That is more than both limits, 3 and 4 m. Three ways out. The simplest: let the strip begin at the foot of the post, on the roof, which leaves about 3.1 m and adds 1.3 m of strip to each line. Or a receiver at each post with a sender at the controllers. Or the controllers at the front corner of the roof, beside the front left post, so that everything starts there. The last one needs another order of the strips and probably a third output. The first test is Q7.
- [ ] **Line B has more than 680 pixels.** That is under the 1,024 that the stage lead calls normal for one output. By its spec sheet a Falcon F16V5 then sends about 20 pictures a second, not 40. Try it first (Q6). If fast programs look choppy, split it over a third output, which needs one more data wire.
- [ ] **One line for star and pyramids** needs strips with the same chip and voltage (Q1). One broken LED or plug can also darken everything after it.

What nobody knows yet is on the page under "Nobody knows yet", Q1 to Q8, with a button that copies it as a task for an agent. Answers go into [`facts.md`](facts.md), and into `wiring.ts` where they change the plan.

## Problems in the current plan

- [ ] **Pyramid controller.** The notes plan an SP608E. We found only app, remote, sound and trigger control for it, and no DMX or network input, so MadMapper can't drive it. A [Dig-Quad](https://quinled.info/quinled-dig-quad-pre-assembled-v3-1-specifications) can, and it accepts 5 to 24 V.
- [ ] **Falcon F16V5 and 24 V.** Its power inputs [take 5 to 13 V](https://pixelcontroller.com/store/featured/88-f16v5.html), but the pyramid and star strips are 24 V. It could send them data, with separate 24 V power. Its [spec sheet](https://docs.google.com/spreadsheets/d/1LTQzdvSYMrRGI62KTGdh5EmUhVB9uZZMQ4iwWtK7yYk/edit) gives 680 pixels per output at 40 frames per second, or 1,024 at 20.
- [ ] **Star power.** The notes feed a strip of at least 52 m from one end. 24 V strip typically needs [power about every 10 m](https://support.enttec.com/pixel/pixel-strip/5v-vs-12v-vs-24v-pixel-tape-how-to-choose). Check the data sheet of the strip.
- [ ] **Star length.** The notes say 99 m and we have 100 m. The model measures 103.5 m in straight lines, before any sag.

## Flower umbrellas: not decided

**Open question for AfrikaBurn 2027.** On 29 December 2026 our LED hardware person sent sketches of LED spirals on eight-sided umbrellas, and is not sure about the lights yet. They differ from the model as it was: no rays round the edge, and most have more LEDs than the 120 of the old show.

The options for an umbrella 66 cm wide, from the sketches. Pitch is the distance from one LED to the next, and between the rings. The last two columns are worked out from the number of LEDs, with 170 to a universe and the Falcon F16V5's 680 per output at 40 frames a second.

| Pitch | LEDs each | Strip each | LEDs per metre | Universes each | Umbrellas per Falcon output |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5 cm | 120 | 6.00 m | 20 | 1 | 5 |
| **2.5 cm, in the model** | **449** | **11.23 m** | **40** | **3** | **1** |
| 2 cm | 635 | 12.70 m | 50 | 4 | 1 |
| 1.5 cm | 1,103 | 16.55 m | 67 | 7 | none, too many for one output |

**The model has 66 cm and 2.5 cm for now**, so that we can see and program it. It is a trial, not a decision. We picked it because it is the smallest step up from the old 120 LEDs, one umbrella still fits on one Falcon output, and 2 cm costs about 40% more LEDs for little more detail. For 90 cm the sketches count 740 LEDs at this pitch, and for 120 cm 1,385: more than one output takes at 40 frames a second.

To settle:

- [ ] Width. The single sketches say 60 cm, the sheet with all four says 66 cm, and the price tables also have 90 and 120 cm. Measure an umbrella from corner to corner.
- [ ] How many. The price tables count 8, the model has 16, and the old show had 14 set up and 9 of them switched on.
- [ ] Pitch, and whether a strip with that many LEDs per metre can be bought. Build one umbrella and look at it from the dance floor before ordering the rest.
- [ ] Price. The two price tables disagree: 5 or 10 US cents for each LED, so $22.45 or $44.90 for one umbrella as in the model. LEDs only, without umbrellas, controllers, power supplies and shipping.
- [ ] Volts and watts of the strip. The model now needs 7,184 LEDs for the flowers alone, so power may decide this. [Measure a strip](facts.md#measure-a-strip).
- [ ] Where LED 1 is and which way the strip runs. The sketches do not say. The model starts at the centre and runs counterclockwise as the crowd sees it, like the old show.
- [ ] No rays or fringe at all, or some without LEDs? The sketches show none, the design pictures do.

The strip in the sketches runs in ten closed rings with a small step from one to the next. The model draws a steady spiral with ten turns instead, 10.8 m long. When the answer is known, change `flD`, `flPx` and `flTurns` in `stage.ts`. That moves the addresses of most strips, so the lights must be imported into MadMapper again.

## How many pixels

The "Lights 2k27" notes cover only about 920 pixels: 400 on the main pyramid (4 strips of 5 m, 20 pixels per metre) and about 520 on the star (5 per metre). The model has 12,734. The rest comes from the design pictures and our guesses.

| Part | Pixels in the model | Strip | In the notes |
| --- | ---: | ---: | --- |
| Main pyramid | 400 | 20 m | Yes |
| Star | 518 | 104 m | Yes |
| Why Not sign | 680 | 18 m | Yes, but without pixels |
| Flowers (16) | 7,184 | 173 m | Idea only, [not decided](#flower-umbrellas-not-decided) |
| Trees | 1,272 | 64 m | Idea only |
| Front stage: deck edges and small pyramids | 936 | 47 m | No |
| Neon clouds (2) | 252 | 12 m | No |
| Containers, both | 1,492 | 75 m | Idea only |
| **Total** | **12,734** | **511 m** | |

Lengths are rounded. The model also has 52 lights without pixels, such as uplights and the clouds below the tent, and a laser. Seven of them, behind the DJ and in front of the booth, only follow the first design picture. Everything together takes 94 universes, 48 of them for the flowers.

The numbers come from [`exports/light-list.csv`](exports/light-list.csv). The addresses in it are placeholders until step 5, and they differ from the [old show's](reference/old-show/old-light-list.csv).
