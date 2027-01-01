# Change log

What changed for people who use the Why Not stage as an app, newest version first. The files are on the [releases page](https://github.com/trueter/stage-simulator/releases).

Whoever changes something that a user of the app notices adds a line under "Not released yet", in the same pull request. For a release, those lines move under its number and date.

## Not released yet

**New**

- The app asks once whether it may send usage numbers: which modes, themes and kinds of light are used, how fast it runs and on what kind of computer. Nothing is sent before a yes, and never names, songs or files. A switch in the help (H) changes it. [What is counted](docs/usage.md).
- The flowers are eight-sided umbrellas without rays, all 66 cm wide, and have 449 LEDs each instead of 120, so patterns on them are finer. This tries one of several options and is not decided. Most strips have new addresses: import the lights into MadMapper again.
- Prepared for Linux, for whoever builds the app themselves: nobody has built or started it there yet, and there is no file to download. Lyrics and chapters from rekordbox say that they are not available there.
- The app is now called Stage Simulator instead of Why Not Stage. At its first start it takes over your settings, favourites and measurements from the old one. The old app can be deleted afterwards. macOS or Windows may ask once more whether it may use the network, and macOS whether it may listen to the music.
- An opening: the first time you start the app, you arrive on the dark plain and the lights of the stage come on one after the other. Later they only come on in the view you had last, in two seconds. Any key or click skips it. It has no sound, and does not play while light data arrives or if the computer is set to less motion. The web page has it too.
- While the app starts, its window shows a picture of the dark stage instead of black.
- A guide shows the three most important things the first time, and you learn them by trying: go anywhere, the three modes, and who runs the lights. "Show the guide" in the help (H) brings it back. The help no longer covers the stage at every start.
- Developer mode, at the bottom of the help (H), or in the app with Control and D: a bar with the debug view, the speed, a log of slow frames, agents, the opening to play again, and a way to start like the first time. The keys Control and R, G, K and L, and X, work only with it. The web page has it too, with fewer tools.
- The app's mouse pointer goes away together with the buttons while the mouse rests.
- Three modes instead of a row of buttons, at the top right: Stage for the picture and the lights, Planning for the measured drawing, and DMX (new) for light data and fixtures. Command with 1, 2 or 3 changes between them, Control on Windows. G no longer opens the plan. The switch is at the same place in all three. The web page has the same modes with Option or Alt.
- One choice says who runs the lights (M): Live by hand, Autopilot after the music, Demo with the built-in programs, or MadMapper. The line at the top left always says who it is. Light data takes the lights by itself when it arrives, and "Take back" returns them.
- Less to look at. "All views" opens a list above the numbers instead of a tab of its own, in Stage and in DMX. Demo shows the programs first, with speed, tent video, laser and patterns behind "Fine-tune". What steers the demo flight comes only while it flies. The stars for favourites show under the mouse. The flash limit is in the help, which is now "Help and settings" (H). The web page is the same.
- The panel at the right is smaller, with icons, button groups and dropdowns. A second press on its tab closes it.
- Live: play the lights to music. Tap the beat or type its speed, pick how strong the light is, let it build up and drop, and set accents on top. The safe light is a steady one to walk by.
- What you pick in Live shows within a second: how strong the light is, the look and the colours. What changes by itself still fades in slowly. Every look has one thing that leads, such as the flowers, the star or a band of light, while the rest is dark or still. The accents Star, Sign and Flowers pull the rest of the stage down while they last, and Star lights up the whole star. The calm colours of Oasis are greener. Two new looks make use of the LED spirals in the flowers: Spirals winds a light along them, and Pinwheels turns three arms in each.
- When a new chapter of the song begins, the light on the stage moves in a new way: from side to side, from the ground into the roof, round the stage or in rings from the sign outwards. Only the legs of the pyramid keep the beat, and softly, so the other lights no longer blink with it. The main colour and the second one change places too, so that a new chapter can be seen from far away.
- The app hears most changes from one part of a song to the next, also where the music stays as loud. A fuller part gets a stronger look, a calmer one a softer look.
- In a slow song, whose tempo the app often hears twice as fast, the look no longer changes twice as often. New looks there come about ten seconds apart at the earliest, unless the bass stops or comes back.
- The lights know a refrain again when it comes back, by its melody: a new chapter begins, with the same movement and the same colours as the last time. The debug view says which part it is, for example "the part from 0:36 is back".
- Blackout, in Live: everything is dark, also the laser, for as long as you hold the button. The show goes on underneath, so the light comes back where the music is.
- The laser is in Live too, with "Follows the show" to give it back after you have picked a pattern or a colour yourself.
- Playing live has four sets of colours: Ember, Ocean, Dusk and Oasis. The colours hold for minutes, and the beat only moves how bright the light is. The laser goes with it, in the same colours, and rests in calm parts.
- Autopilot: the lights listen to music: to what the computer plays, for example Spotify or a DJ program, or to a microphone. The app then finds the tempo and the chapters of a song, such as the groove, the break and the peak, builds up and drops by itself, and bass, middle and treble each move their own lights. On a Mac this needs macOS 14.2, and macOS asks first. Nothing is saved or sent.
- Ableton Link, under Autopilot: the lights take the exact tempo and beat from rekordbox, Ableton Live and other music programs that share them. The app only reads them and never changes the tempo there. It goes together with listening to the sound.
- A debug view for the autopilot (X, in developer mode): what sound arrives, what the app makes of it, the chapters of the song so far with their colours, and what the lights do and why. Marks over the bass show each hard low note, bright on the beat and dim between two beats.
- While playing live, Shift and 1 to 4 pick the level, Shift and 0 is the safe light, and Shift and Q W E R are the accents.
- Japanese, under Fun: a bay below Mount Fuji with cherry trees in blossom, lanterns that glow, and a torii gate in the water. Carps fly and lucky cats hop between the people, and the lights turn red, white and pink.
- Fun, in Scene (T), with Dune, Thai and Japanese. Thai puts the stage on a small island: palm trees around it, a warm sea instead of the desert and its streets, a tropical sky, and rocks on the horizon. Two dancers dance in the main pyramid, happy coconuts take the place of the cats and bunnies, and carpets and seats have patterns as from Isan, Thailand's north-east. The containers, umbrellas, clouds, neon flowers and couches make room for woven chairs, racks of colourful rice baskets, bamboo lamps under the tent and paper lanterns along its edge, and the candles on the tables for beer towers, full glasses and boxes of pink tissue. Long-tail boats lie at the shore, thatched huts near the water offer a massage, two barbecues glow, a cart sells durians, street dogs sleep in the way, and a green pot of yadom as high as a house stands beside the stage. Glowing lanterns fly up into the sky, neon wheels and fans of a temple fair stand around the stage, and a small shop on the beach is always open. The light demos, playing live, the laser and the picture on the tent turn red, white and blue, like the Thai flag. Press it again for the desert. The web page has it too. Light data from MadMapper keeps its own colours.
- Two more places under Fun, on the web page too: the Playground, a party in the courtyard of a finca, and the prayer grove, a tent of prayer flags between trees. Each has its own views, light programs and demo flight. In the grove, the keys 1 to 6 or a click play six drums, and every beat sends light through the trees. Another press brings you back to Why Not.
- The sea of an island mirrors what burns in the sky: the symbols, and in the app the words of a song. The light of the stage breaks up into glitter on it.
- The web page has the same keys and mouse as the app, and the same help (H).
- Z hides everything but the picture: buttons, panels, compass and messages. In Planning it leaves only the drawing with its numbers. Z or Escape brings it all back. On the web page too.
- The app opens at dusk, 18:33, as the web page does, instead of at 23:00.
- It begins with one light program instead of all in turn, and remembers the last view, the last light demo and the flash limit until the next time. All in turn is still the first choice under Lights > Demo, and now on the web page too.
- A meter under Autopilot shows how loud the sound is that arrives.
- The panel says which program sends light data and from which computer.
- While somebody plays live, the message about a newer version stays away.
- Fixtures, in the mode DMX: click a light on the stage or search for it by name, universe or channel. Then show it alone, run a pixel along it, look at it, and see whether light data arrives for it. In another mode all lights are back, and with DMX the light you were checking is alone again.
- A light says where its address begins and where it ends, for example "universe 17, channels 169 to 300", and what its channels do, such as red, green and blue.
- Show and hide: hide parts of the stage, such as the trees, the tent or the people, and show them again. A low bar has a checkbox for each part and for each group of parts, and what you hide stays hidden when the app opens again. The fire is in this bar too, no longer in the top row. The web page has the same groups and remembers them too.
- The app has the colours and letters of the web page: warm and dark, and orange for what is on or chosen.
- A button that is on has an outline, not only coloured letters.
- Favourites: a star beside every view and light demo puts it first in its list.
- If the computer is set to less motion, the camera no longer flies, light demos, people, animals and fire stand still at first, and one flash a second is the most. Light data still plays as it arrives.
- The haze round the laser glows in its colour, as on the web page.
- The plan can be turned and moved when it was opened at the burning heart. Before, it jumped back towards the stage.
- No part of the stage flashes more often than three times a second, whatever a light demo does. Lights has one, two or three. The laser, the fires and live light data are not limited.
- An agent can ask for a restart of the app, for example into a new version it has built. A box says who asks and why, with Restart now and Later. If nobody has touched the app for 5 minutes, it counts down a minute and restarts by itself, but never while light data arrives or somebody plays live. It comes back with the same view and settings.
- The DJ booth and the carpets look more like the first design picture: light wood with three large diamonds, and woven carpets with fine patterns and fringes. A wooden block joins the poles at the top of the main pyramid, and two short posts stand behind the DJ.
- In the app, the picture on the tent now lights the carpets, the floor and the people below it, as on the web page. They were nearly black.
- Seven new lights: four make a warm glow behind the DJ, three light the front of the booth. If you control the stage from MadMapper, import the light list again. No other light has a new address, only the laser.
- The LED strips on the DJ's pyramid and on the two small ones are straight, as in the first design picture, no longer wound round the legs. From the front you see one line on each side. Each strip has fewer LEDs, 100 and 70, so import the light list again. Every light keeps its first address.
- The lines of the two neon clouds can be controlled LED by LED, like the flowers: the outline and five curls of each, 126 LEDs per cloud. Before, a cloud had one color for all its lines. Front and back show the same, and the board behind the lines is darker. Import the light list again, and make sure that MadMapper sends universes 61 and 62 too. No other light has a new address, and channels 13 to 15 and 19 to 21 of universe 1 stay free.
- Incoming data, in the mode DMX: who sends the light data, what is wrong with it, every universe, and all 512 channels of one of them with their values. Choose a light and its universe opens; click a channel and its light is chosen. The web page has it too, with the bridge.
- Agents can look at the light data as it arrives: who sends which universe, what gets lost, comes twice or comes late, the values of every channel, and a recording of up to 30 seconds. That helps to find out why a real light does not do what MadMapper sends.
- When all light from MadMapper goes to zero, the app says that MadMapper's demo does this by itself. It cannot tell such a blackout from one in your show for sure, so it only says that it may be the reason.

**Repaired**

- On a Mac with a Retina display the letters, icons and buttons are sharp. Before, macOS enlarged them from half the resolution.
- When an agent takes back its question for a restart, the question no longer comes back by itself now and then.
- People also dance on the carpets in front of the DJ. Before, the middle stayed empty, because the demo's camera flies through there. Now they step aside for it.
- On Windows the buttons now fade while the mouse rests over the window. Before, they stayed.
- Lights from MadMapper no longer flicker when its data arrives twice, as it can over Wi-Fi. The late copy put old light back for a moment. The app now leaves it out, and so does the bridge for the web page.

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
