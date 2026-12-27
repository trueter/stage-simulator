# Why Not: open items for the real light setup

Status on 23 December 2026: paused. Nothing here is decided. AfrikaBurn runs from [26 April to 2 May 2027](https://tickets.afrikaburn.org/afrikaburn-2027-theme/).

What is known about the gear and its power, and what is only assumed, is in [`facts.md`](facts.md). Record measurements there.

## Questions to answer first

- [ ] Which controllers, strips and power supplies do we already own?
- [ ] Is the old show's gear coming: the Falcon F16V5, the two Dig-Quads and the umbrellas?
- [ ] Which lights are must-have and which are a wish? See the table below.
- [ ] How thick are the pyramid legs, and how long are those of the small pyramids above the deck? The model guesses 11 cm, and 3.5 m of strip on each small leg. The strips are straight. On the DJ's pyramid they are 5 m on each leg, as the "Lights 2k27" notes plan it.
- [ ] Does the Why Not sign get addressable LEDs? The model has 680 pixels in it. The production sheet says two DMX circuits and no pixel control.
- [ ] What does AfrikaBurn require for lasers? A quick search found no rule, so ask the organisers.

## Next steps, in this order

1. [ ] List the gear and split the lights into must-have and wish.
2. [ ] Test one real strip in January, before ordering anything: MadMapper to a Dig-Quad over Art-Net, then to 5 m of pyramid strip. Measure the watts at full white. The [MadMapper demo](https://docs.madmapper.com/madmapper/6/faqs) is enough, but it can't save and blacks out DMX lights every 30 seconds.
3. [ ] Decide where controllers and power supplies go. ENTTEC advises [at most 3 m of data wire](https://support.enttec.com/pixel/pixel-controllers/pixel-controller-cabling) from a controller to its first pixel. Longer runs need [differential senders and receivers](https://kno.wled.ge/advanced/longdata).
4. [ ] Work out the total power, with the watts measured in step 2.
5. [ ] Set the final addresses, run `pnpm export`, and import [`exports/madmapper-lights.svg`](exports/madmapper-lights.svg) into MadMapper. The README says how. The import already works with the placeholder addresses.

## Problems in the current plan

- [ ] **Pyramid controller.** The notes plan an SP608E. We found only app, remote, sound and trigger control for it, and no DMX or network input, so MadMapper can't drive it. A [Dig-Quad](https://quinled.info/quinled-dig-quad-pre-assembled-v3-1-specifications) can, and it accepts 5 to 24 V.
- [ ] **Falcon F16V5 and 24 V.** Its power inputs [take 5 to 13 V](https://pixelcontroller.com/store/featured/88-f16v5.html), but the pyramid and star strips are 24 V. It could send them data, with separate 24 V power. Its [spec sheet](https://docs.google.com/spreadsheets/d/1LTQzdvSYMrRGI62KTGdh5EmUhVB9uZZMQ4iwWtK7yYk/edit) gives 680 pixels per output at 40 frames per second, or 1,024 at 20.
- [ ] **Star power.** The notes feed a strip of at least 52 m from one end. 24 V strip typically needs [power about every 10 m](https://support.enttec.com/pixel/pixel-strip/5v-vs-12v-vs-24v-pixel-tape-how-to-choose). Check the data sheet of the strip.
- [ ] **Star length.** The notes say 99 m and we have 100 m. The model measures 103.5 m in straight lines, before any sag.

## How many pixels

The "Lights 2k27" notes cover only about 920 pixels: 400 on the main pyramid (4 strips of 5 m, 20 pixels per metre) and about 520 on the star (5 per metre). The model has 7,470. The rest comes from the design pictures and our guesses.

| Part | Pixels in the model | Strip | In the notes |
| --- | ---: | ---: | --- |
| Main pyramid | 400 | 20 m | Yes |
| Star | 518 | 104 m | Yes |
| Why Not sign | 680 | 18 m | Yes, but without pixels |
| Flowers (16) | 1,920 | 109 m | Idea only |
| Trees | 1,272 | 64 m | Idea only |
| Front stage: deck edges and small pyramids | 936 | 47 m | No |
| Neon clouds (2) | 252 | 12 m | No |
| Containers, both | 1,492 | 75 m | Idea only |
| **Total** | **7,470** | **447 m** | |

Lengths are rounded. The model also has 52 lights without pixels, such as uplights and the clouds below the tent, and a laser. Seven of them, behind the DJ and in front of the booth, only follow the first design picture. Everything together takes 62 universes.

The numbers come from [`exports/light-list.csv`](exports/light-list.csv). The addresses in it are placeholders until step 5, and they differ from the [old show's](reference/old-show/old-light-list.csv).
