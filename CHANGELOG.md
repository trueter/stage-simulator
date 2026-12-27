# Change log

What changed for people who use the Why Not stage as an app, newest version first. The files are on the [releases page](https://github.com/trueter/stage-simulator/releases).

Whoever changes something that a user of the app notices adds a line under "Not released yet", in the same pull request. For a release, those lines move under its number and date.

## Not released yet

**New**

- An agent can ask for a restart of the app, for example into a new version it has built. A box says who asks and why, with Restart now and Later. If nobody has touched the app for 5 minutes, it counts down a minute and restarts by itself, but never while light data arrives. It comes back with the same view and settings.
- The DJ booth and the carpets look more like the first design picture: light wood with three large diamonds, and woven carpets with fine patterns and fringes. A wooden block joins the poles at the top of the main pyramid, and two short posts stand behind the DJ.
- In the app, the picture on the tent now lights the carpets, the floor and the people below it, as on the web page. They were nearly black.
- Seven new lights: four make a warm glow behind the DJ, three light the front of the booth. If you control the stage from MadMapper, import the light list again. No other light has a new address, only the laser.
- The LED strips on the DJ's pyramid and on the two small ones are straight, as in the first design picture, no longer wound round the legs. From the front you see one line on each side. Each strip has fewer LEDs, 100 and 70, so import the light list again. Every light keeps its first address.
- The lines of the two neon clouds can be controlled LED by LED, like the flowers: the outline and five curls of each, 126 LEDs per cloud. Before, a cloud had one color for all its lines. Front and back show the same, and the board behind the lines is darker. Import the light list again, and make sure that MadMapper sends universes 61 and 62 too. No other light has a new address, and channels 13 to 15 and 19 to 21 of universe 1 stay free.
- When all light from MadMapper goes to zero, the app says that MadMapper's demo does this by itself. It cannot tell such a blackout from one in your show for sure, so it only says that it may be the reason.

## 0.1.2, 26 December 2026

**New**

- The app says when there is a newer version, and a button puts it in place of the old one and starts it. The first update loads the whole app, later ones only what has changed. It asks GitHub once after the start, never while light data arrives, and changes nothing until you press the button. Version 0.1.1 cannot do this yet, so download this version by hand.
- The cats fly, between the people and over their heads, with the rainbow behind them. Before, they ran on the ground.
- On Windows the program to start is now called `Why Not Stage.exe`.
- The code is under the [MIT license](LICENSE). [NOTICE.md](NOTICE.md) says what it leaves out.

**Repaired**

- The help is as wide as its longest line, so nothing is cut off in a window of 1280 x 720.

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
