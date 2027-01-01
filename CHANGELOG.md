# Change log

What changed for people who use the Stage Simulator app, newest version first. The files are on the [releases page](https://github.com/trueter/stage-simulator/releases).

Whoever changes something that a user of the app notices adds a line under "Not released yet", in the same pull request. For a release, those lines move under its number and date.

## Not released yet

Nothing yet.

## 0.2.0, January 2027

The first release called Stage Simulator. Until now the app was Why Not Stage.

**When you come from 0.1.1**

- Download this version by hand. From here on the app says when there is a newer one, and a button puts it in place of the old one and starts it. The first update loads the whole app, later ones only what has changed. The app asks GitHub once after the start, never while light data arrives or somebody plays live, and changes nothing until you press the button.
- At its first start it takes over your settings, favourites and measurements from the old app, which can be deleted afterwards. macOS or Windows may ask once more whether it may use the network, and macOS whether it may listen to the music.
- **If you light the stage from MadMapper, import the light list again.** Most strips have new addresses, and there are more lights. Make sure that MadMapper sends universes 61 and 62 too.

**Finding your way**

- Three modes at the top right: Stage for the picture and the lights, Planning for the measured drawing, and DMX (new) for light data and fixtures. Command with 1, 2 or 3 changes between them, Control on Windows. G no longer opens the plan.
- One choice says who runs the lights (M): Live by hand, Autopilot after the music, Demo with the built-in programs, or MadMapper. The line at the top left always says who it is. Light data takes the lights by itself when it arrives, and "Take back" returns them.
- An opening: the first time you start the app, you arrive on the dark plain and the lights of the stage come on one after the other. Later they only come on in the view you had last, in two seconds. Any key or click skips it. It has no sound, and does not play while light data arrives. While the app starts, its window shows a picture of the dark stage instead of black.
- A guide shows the three most important things the first time, and you learn them by trying. "Show the guide" in the help (H) brings it back. The help no longer covers the stage at every start.
- Less to look at: a smaller panel with icons, button groups and dropdowns, in the colours and letters of the web page. Orange is what is on or chosen, with an outline. A second press on a tab closes the panel.
- "All views" opens a list above the numbers. Demo shows the programs first, with speed, tent video, laser and patterns behind "Fine-tune".
- Favourites: a star beside every view and light demo puts it first in its list.
- Show and hide: a low bar hides parts of the stage, such as the trees, the tent, the people or the fire, and shows them again. What you hide stays hidden when the app opens again.
- Z hides everything but the picture. In Planning it leaves only the drawing with its numbers. Z or Escape brings it all back.
- The app opens at dusk, 18:33, with one light program instead of all in turn. It remembers the last view, the last light demo and the flash limit.
- The web page has the same modes, keys, mouse and help (H), with Option or Alt instead of Command for the modes.
- Developer mode, at the bottom of the help or with Control and D: a bar with the debug view, the speed, a log of slow frames, agents, the opening to play again, and a way to start like the first time. The keys Control and R, G, K and L, and X, work only with it.

**Playing the lights**

- Live: play the lights to music. Tap the beat or type its speed, pick how strong the light is, let it build up and drop, and set accents on top. Shift and 1 to 4 pick the level, Shift and Q W E R are the accents, and Shift and 0 is the safe light, a steady one to walk by.
- What you pick in Live shows within a second: how strong the light is, the look and the colours. What changes by itself still fades in slowly. Every look has one thing that leads, such as the flowers, the star or a band of light, while the rest is dark or still. The accents Star, Sign and Flowers pull the rest of the stage down while they last.
- Four sets of colours for Live and Autopilot: Ember, Ocean, Dusk and Oasis. The colours hold for minutes, and the beat only moves how bright the light is. The laser goes with it and rests in calm parts, or takes the pattern and colour you pick, until "Follows the show" gives it back.
- Blackout, in Live: everything is dark, also the laser, for as long as you hold the button. The show goes on underneath, so the light comes back where the music is.
- Autopilot: the lights listen to what the computer plays, for example Spotify or a DJ program, or to a microphone. The app finds the tempo and the parts of a song, builds up and drops by itself, and bass, middle and treble each move their own lights. Each new chapter brings another movement and other main colours. A refrain that comes back gets the ones it had before. On a Mac this needs macOS 14.2, and macOS asks first. The sound is not saved or sent.
- Ableton Link, under Autopilot: the lights take the exact tempo and beat from rekordbox, Ableton Live and other music programs that share them. The app only reads them and never changes the tempo there.
- No part of the stage flashes more often than three times a second, whatever a light demo does. You can lower it to two or one in the help. The laser, the fires and live light data are not limited.
- If the computer is set to less motion, the opening does not play and the camera no longer flies. Light demos, people, animals and fire stand still at first, and one flash a second is the most. Light data still plays as it arrives.

**Light data and fixtures**

- Fixtures, in the mode DMX: click a light on the stage or search for it by name, universe or channel. Then show it alone, run a pixel along it, look at it, and see whether light data arrives for it. It says where its address begins and ends, for example "universe 17, channels 169 to 300", and what its channels do.
- Incoming data, in the same mode: which program sends light data and from which computer, what is wrong with it, every universe, and all 512 channels of one of them with their values.
- When all light from MadMapper goes to zero, the app says that MadMapper's demo does this by itself. It cannot tell such a blackout from one in your show for sure, so it only says that it may be the reason.

**The stage**

- The flowers are eight-sided umbrellas without rays, all 66 cm wide, and have 449 LEDs each instead of 120, so patterns on them are finer. This tries one of several options and is not decided.
- The LED strips on the DJ's pyramid and on the two small ones are straight, no longer wound round the legs.
- The lines of the two neon clouds can be controlled LED by LED: the outline and five curls of each, 126 LEDs per cloud.
- Seven new lights: four make a warm glow behind the DJ, three light the front of the booth.
- The DJ booth and the carpets look more like the first design picture, and a wooden block joins the poles at the top of the main pyramid.
- The picture on the tent lights the carpets, the floor and the people below it. They were nearly black. The haze round the laser glows in its colour.
- People also dance on the carpets in front of the DJ, and step aside when the demo's camera flies through.

**Fun**, in Scene (T)

- Dune has moved here.
- Thai puts the stage on a small island with palm trees and a warm sea. Coconuts take the place of the cats and bunnies, and there are long-tail boats, massage huts, barbecues, a durian cart, street dogs, flying lanterns and a green pot of yadom as high as a house. The lights turn red, white and blue, like the Thai flag.
- Japanese: a bay below Mount Fuji with cherry trees in blossom, lanterns that glow, and a torii gate in the water. Carps fly and lucky cats hop between the people, and the lights turn red, white and pink.
- Light data from MadMapper keeps its own colours in both. Press a theme again for the desert.
- Two more places: the Playground, a party in the courtyard of a finca, and the prayer grove, a tent of prayer flags between trees. Each has its own views, light programs and demo flight. In the grove, the keys 1 to 6 or a click play six drums, and every beat sends light through the trees. Another press brings you back to Why Not.
- The cats fly, between the people and over their heads, with the rainbow behind them.

**Agents**

- Agents can use all of this over MCP too. They can also look at the light data as it arrives: what gets lost, comes twice or comes late, and a recording of up to 30 seconds.
- An agent can ask for a restart of the app. A box says who asks and why, with Restart now and Later. If nobody has touched the app for 5 minutes, it counts down a minute and restarts by itself, but never while light data arrives or somebody plays live. It comes back with the same view and settings.

**Repaired**

- On a Mac with a Retina display the letters, icons and buttons are sharp.
- Lights from MadMapper no longer flicker when its data arrives twice, as it can over Wi-Fi.
- On Windows the buttons now fade while the mouse rests over the window. The mouse pointer goes away with them.
- The plan can be turned and moved when it was opened at the burning heart. Before, it jumped back towards the stage.
- The help is as wide as its longest line, so nothing is cut off in a window of 1280 x 720.

**Known**

- The app is not notarised by Apple and not signed for Windows, so both warn at the first start. The [README](README.md#get-the-app) says what to do.
- Mac: started in full screen while the screen is locked, the app hangs, as before.

**For those who build the app themselves**

- Prepared for Linux, but nobody has built or started it there yet, and there is no file to download.
- The code is under the [MIT license](LICENSE). [NOTICE.md](NOTICE.md) says what it leaves out.

## 0.1.2

Built on 26 December 2026 but never published. What it would have brought is in 0.2.0.

## 0.1.1, 26 December 2026

**New**

- People dance around the stage, up to 110, depending on the time of day. Cats with rainbows and bunnies run between them. Two sliders under Time of day (T) change how many.
- Four symbols burn in the sky, and a wooden heart burns on the playa. The button Fire switches them, and More views has a view of each.
- Light settings: brightness, speed and patterns for the light demos. They do nothing to live light data.
- The laser can turn, one way or the other.
- Play Dune, in the panel of the demo flight: sandworms. And a Moop level under Time of day.
- While the help is open (H), the version stands at the bottom left.
- Agents can use all of this over MCP too, except the Moop level, which does nothing.

**Repaired**

- The stage has the right size in windows that are not 16:9. Before, it was drawn too large on many screens.
- G in the middle of a drag no longer stops the turning.
- Back from the 3D drawing, the camera stays where you have turned it.
- A drag by an agent goes on while another program is active.

**Known**

- Mac: started in full screen while the screen is locked, the app hangs. 0.1.0 does the same.

## 0.1.0, 25 December 2026

The first release, for Macs with an Apple chip and for Windows.

- Receives sACN and Art-Net. Without light data it plays the light demos of the stage page.
- Sky, sun and mountains for every hour, the streets and the dry grass of the plain
- Laser, disco balls, candles, and the video on the tent
- The demo flight through a whole day
- Plan mode: the measured drawing, where you can measure too
- Control by AI agents over MCP, off until you allow it
