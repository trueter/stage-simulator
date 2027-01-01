# Stage Simulator, the app

The Why Not stage on its plain at any time of day, lit by what MadMapper or a lighting desk sends, with a camera that is easy to steer. No Unreal editor, no bridge.

It listens to Art-Net (port 6454) and sACN by itself. Until light data arrives, it plays the light programs of the stage page, one of your choice or all in turn. It remembers the last one, the last view and the flash limit until the next time, also what an agent has picked. What it had remembered under its earlier name, Why Not Stage, comes along at the first start, with what was measured in plan mode (`Source/StageLight/OldSettings.cpp`). A test neither reads nor changes that. The list also has Pixel test and Lights off, which are not among those that come in turn. Light data takes over at once. When the data stops, the last light stays and the app says so. When all of it goes to zero, the app says that [MadMapper's demo may be the reason](../../../README.md#live-light-data). The laser and the video on the tent are dark meanwhile, because the app does not read the laser's channels and the video comes with the light programs. The fourth channel of the sign's filled areas is not shown.

The app and the stage page work the same, except for [what this list says](../../../docs/web-and-unreal.md).

## Looking around

| Hand | What it does |
| --- | --- |
| Drag | Turns round the stage |
| Two fingers up or down, pinch, mouse wheel | Closer or further away |
| Shift and drag, or drag with the right button | Moves sideways, up and down |
| Option and drag, on Windows Alt and drag | Looks around from where you stand |
| Arrow keys or W A S D, and Q E | Walks, and goes down or up |
| 1 to 9, or the buttons at the bottom | Flies to a view. In [the prayer grove](#the-other-stages), 1 to 6 play the drums instead. "All views" beside them opens the whole list above, in Stage and in DMX, also with those without a key, such as Streets from 1,500 metres up. From there the same hand turns, moves and zooms over the whole city. It also has Burning sky and Burning heart |
| 0, or a double-click | Back to the first view |
| N and B | Next light program, or the one before. The list of them is in the tab Lights, under Demo. "Fine-tune" below it has their speed, [the video on the tent](#the-video-on-the-tent), the laser and the patterns. A star shows beside a name while the mouse is there and makes it a favourite |
| Command and 1, 2 or 3, on Windows Control | [The three modes](#the-three-modes): Stage, Planning and DMX. Control works on a Mac too |
| M | The tab Lights: [who runs the lights](#who-runs-the-lights). In Live and Autopilot, J taps the beat, U builds, I drops. With Shift, 1 to 4 pick the level, 0 is the safe light, and Q W E R are the accents. X shows the [debug view](#listening-to-music) in Autopilot and developer mode |
| T | The tab Scene: the clock with buttons for the best moments from sunrise to night, clouds, haze, how many [people](#the-people) and [animals](#the-animals) are out, and Fun with [the sandworms](#the-sandworms), [the themes Thai and Japanese](#the-themes) and [two other stages](#the-other-stages) |
| Comma and full stop | A little earlier, a little later. Hold them to let the day pass |
| P | Pauses the scene and goes on. The last picture stays, in grey, and the graphics chip has nothing to do |
| Z | Hides everything but the picture: buttons, panels, compass and messages. Z or Escape brings it all back, and so does a key that opens a panel or the help. Views, light programs and playing live go on working meanwhile, but a click no longer chooses a light. Only the box about an agent at work and the question for a restart still show |
| Escape | Brings back what Z has hidden, closes the list of views, the help or the guide, leaves full screen, or goes back to Stage, one after the other |
| F, H | Full screen, help and settings: the keys, [the flash limit](#the-light-settings) and developer mode |
| Space, or Play demo | [The demo flight](#the-demo-flight) through a whole day. Space again holds it, and goes on. While it flies, what steers it is above that button |
| L | [The laser](#the-laser), in the tab Lights under Live or Demo: on or off, pattern, colour and how it moves |
| A click on a light | Names it, with a way to [its details](#checking-the-patch) in DMX: where its address begins and ends, what its channels do, only this one, a pixel that runs along it, and whether its light data arrives |
| The eye at the bottom left | Show and hide: hides parts of the stage, such as the trees, the tent or the people, and [the fire](#the-fire), and shows them again. A low bar has a checkbox for each part, and one above them for the whole group. What is hidden stays hidden when the app opens again |
| The star beside a view or a light demo | Makes it a favourite. Favourites come first in their list: the next time it opens. They stay when the app opens again |
| Control and D | Turns [developer mode](#developer-mode) on or off. The keys with Control below and X work only while it is on |
| Control and L | Switches between Unreal's own lights and [one shader for all LEDs](#one-shader-for-all-leds) |
| Control and comma, Control and full stop | [The lyrics in the sky](#lyrics-in-the-sky) come a quarter of a second earlier or later, for this song. Not in a released version |
| Control and G | Starts and ends a [log of slow frames](#frame-drops) |
| Control and K | Lets [agents](#agents) on this computer control the app, or stops that |
| Control and R | Shows or hides frames a second, CPU (share of the whole processor that the app takes) and GPU (share of a frame's time that the graphics chip works on it) |

If the computer asks for less motion (Reduce motion on a Mac, Animation effects off on Windows), nothing moves by itself: the camera is at once where it is to go, the demo flight leaves it where it is, people, animals and fire stand still, light demos wait until you give them a speed under Demo, and one flash a second is the most until you pick another number. Light data always plays as it arrives. The app asks once, at the start; `-StageLessMotion` tries it on any computer.

## The three modes

The switch at the top right, the same as on the page. No mode shows what belongs to another.

- **Stage**: the picture, with the tabs Lights and Scene. A second press on a tab closes its panel, and the picture has all the room.
- **Planning**: [the measured drawing](#plan-mode).
- **DMX**: which light data arrives, and [finding and checking a light](#checking-the-patch).

At the top left the app always says who runs the lights. The buttons there and everywhere else go away while the mouse rests. A message that waits for somebody stays, with a yellow edge.

### Who runs the lights

Always exactly one of these four, chosen in the tab Lights. The app remembers it.

- **Live**: somebody [plays by hand](#playing-live).
- **Autopilot**: the lights [follow the music](#listening-to-music), from this computer, a microphone or [Ableton Link](#ableton-link). The keys of Live work here too: a level, look or moment that somebody picks holds until the next part of the song.
- **Demo**: the light programs, [the demo flight](#the-demo-flight), [the laser](#the-laser) and [the patterns](#the-light-settings).
- **MadMapper**: light data over Art-Net or sACN, from MadMapper or a lighting desk.

Light data takes the lights by itself when it arrives. The app says so, and Take back returns them to whoever had them. A hand always wins: after Take back, or after choosing another one, light data has to stay away for a minute before it takes the lights by itself again. "Take over when data arrives", under MadMapper, turns that off.

`Modes.h` has the rules and knows nothing about Unreal. The page has the same in `packages/viewer/src/modes.ts`, and `modes.test.ts` compares the two. `StageUi` makes the button groups, dropdowns and switches of all panels. The icons come from `packages/viewer/src/icons.ts`; `app.ts` writes them to `Content/Data/Icons`. Agents have `set_mode` and `run_lights`.

## Plan mode

The measured drawing for the people who build the stage, as in the Plan tab of the stage page: from above, from the front, from the side and in 3D, with every measurement, where its number comes from, and which ones to check first. The numbers come from the same source as the page's.

The mode Planning. It opens in 3D, from the place where the camera is, and everything lies at the same place in the window as on the stage. The list covers the right side: drag to turn, or press 0 for the whole drawing without perspective, where a metre is as long everywhere. Command and 1 goes back to the stage, seen from where you have turned the drawing to. If you have not touched the 3D drawing, or after 0, the camera is where it was. You can change the mode in the middle of a drag, in both directions: the hand just goes on turning.

| Hand | What it does |
| --- | --- |
| Click two points | Measures between them. The pointer catches corners, the middles of edges, ends of lines and a grid |
| Hold Option (Alt on Windows) | Takes any point |
| Hold Shift | Keeps the line straight. In 3D it goes straight up from a spot |
| Delete, or Command and Z | Removes the last measurement |
| Escape | Brings back what Z has hidden, starts again, then closes the card, then goes back to the stage |
| Drag, and two fingers, pinch or mouse wheel | Moves the drawing, or turns it in 3D, and zooms |
| 1 to 4 | Plan, Front, Side, 3D |
| M, H | Measuring on and off, its explanation |
| 0, + and − | Shows all, closer, further away |
| Z | Leaves only the drawing with its numbers. Z or Escape brings the rest back. The keys go on working meanwhile |

A click on a number or on a line of the list opens its card. The real size, typed there, becomes part of a text for a message: Copy corrections. Measurements and corrections stay in `Saved/Plan.txt` on this computer. The stage is not drawn meanwhile and its light stands still.

## Checking the patch

For the question "which light is this, and does its data arrive?". It is in the mode DMX, as on the stage page.

- Click a light on the stage, or search for it in DMX: by name, `u12` for a universe, `ch 100` for a channel, or `12.100` for both. A white line marks it, also through what stands in front of it.
- **Light data** says whether anything arrives for the universes of this light, and which one is missing.
- **Only this light**, or only its group, turns everything else dark, the laser and the picture on the tent too.
- **Pixel chase** runs one white pixel along it, 1 to 60 pixels a second, and says its universe and channels.
- **Look at it** turns the camera there.
- In Stage and Planning all lights are as they should be. Back in DMX, the light is alone again and the pixel goes on where it was.

All of it lies on top of the light demo or the light data and changes only the picture: nothing is sent to a light. The addresses are the suggestions of the light list. Agents have `find_lights` and `check_light`. `Source/StageSimulator/Fixtures.h` does the searching and checking, and `fixtures.test.ts` compares it with the page's `find.ts` and `check.ts`.

## The light data as it arrives

For the question "is the fault on the way, or in the lamp?". MadMapper shows what it sends, the app counts what really arrives, packet by packet. If the two differ, something on the way is wrong. If they agree and the real lamp is still wrong, look at its address, its wiring or the lamp.

In DMX, **Incoming data** at the left shows it, as on the stage page: who sends it, warnings, a tile for each universe (green: arrives, yellow: with a warning) and the 512 channels of the chosen one. A channel has the colour that it lights, or yellow where no light is, and a white line while it changes. Point at one to read its value and its light, click it to choose that light. The switch is under Light data.

Tried with MadMapper's demo 6.2.2 on a Mac on 1 January 2027, both on the same computer: in a still picture none of the 31,744 channels differed from what a second program had received just before. MadMapper sends each universe 60 times a second. In ten seconds of movement, none of the 37,200 packets was lost, late or came twice. That says nothing about a network with cables or Wi-Fi. During the demo's own blackouts the data goes on, all at zero.

[Agents](#agents) read the same with `light_data`, and can write it down with `record_light_data`:

- **Who sends**: every program that sends a universe, with its computer, its priority (sACN) and how many packets a second.
- **What went wrong in the last 10 seconds**: packets that are missing, that came twice, or that came after newer ones, and how late.
- **Warnings**: two programs send the same universe, lights get no data, a universe has too few channels, or channels are above zero where no light has its address.
- **The values** of a universe or a light, and which channels changed in the last seconds. Move one control in MadMapper, and see which channel moves.

Some limits:

- The app sees what reaches this computer, not what a controller passes on to a lamp.
- sACN for a universe that no light of the stage uses may not reach the app, because it asks the network only for its own universes. Art-Net for other universes does show.
- Art-Net has no name for its sender, only an address and a port. A program that numbers all its packets together, not each universe by itself, cannot be checked for missing or late packets.

`pnpm fake-madmapper sacn afrikaburn-2027 why-not --interface 127.0.0.1 --copies 100` sends every packet twice, to try it out. `Source/StageSimulator/Arrivals.h` does the counting, and `arrivals.test.ts` compares it with `packages/core/src/arrivals.ts`, which the bridge uses.

## Agents

AI agents such as Claude Code can use the running app through an MCP server, `tools/mcp`. For example: "Show me the booth at sunset with only the pyramids lit."

1. Once: `mise install` and `pnpm install`. Claude Code finds the server through `.mcp.json` in this repo and asks before it uses it the first time. Other programs start it with `mise exec -- node tools/mcp/server.ts`.
2. Turn on [developer mode](#developer-mode) and press Control and K in the app, or start it with `-StageControl`. An agent can also start the packaged app by itself. While agents have access, a box at the bottom left says so, in plan mode at the bottom in the middle. Its Stop button takes the access away, as Control and K does.
3. The agent says who it is, what it wants and in which steps. The box shows that, the step it is at, and what it does right now.

| Tool | What it does |
| --- | --- |
| `check_light` | [One light](#checking-the-patch): its address and channels, alone, with a pixel that runs along it, and whether its light data arrives |
| `light_data`, `record_light_data` | [The light data as it arrives](#the-light-data-as-it-arrives): who sends it, what gets lost or comes twice, warnings, and the values of a universe or a light. The second writes down every packet for up to 30 seconds |
| `start_app`, `get_status` | Starts the packaged app. Says what it shows, which light data arrives, and how fast it is |
| `restart_app` | Asks in the open app for [a restart](#a-restart-for-an-agent), for example into a new build |
| `begin_work`, `next_step`, `finish_work` | Takes control under a name, with a goal and steps, says which step it is at, and gives control up |
| `take_picture` | A picture from a view or from any place, or of plan mode. The buttons are in it only on request |
| `set_camera`, `play_demo`, `pause` | As with the keys. `play_demo` also sets how bright the video on the tent is |
| `set_light_settings` | [Brightness, speed, patterns and the flash limit](#the-light-settings) of all light demos |
| `play_live` | [Plays the lights live](#playing-live): tempo, taps, level, look, build, drop, accents, moments, the safe light and the blackout. Lets the lights [listen to music](#listening-to-music) or follow [Ableton Link](#ableton-link), and opens the debug view |
| `set_time_of_day` | Clock time or a moment such as Sunset, clouds and haze |
| `set_people` | How many [people](#the-people) are out |
| `demo_flight` | Plays, stops or holds [the demo flight](#the-demo-flight), goes to a part or a second of it, and gives the camera to it or takes it back |
| `play_opening` | Plays [the opening](#the-opening), or ends it |
| `go_to_stage` | Goes to [another stage](#the-other-stages) or back to Why Not, and waits until it is there |
| `play_drum` | Hits a drum of the prayer grove |
| `play_dune` | Lets [the sandworms](#the-sandworms) come or go, or shows them at a second |
| `set_fire` | [The symbols in the sky and the heart on the playa](#the-fire), each on or off |
| `burn_lyrics` | [Lyrics in the sky](#lyrics-in-the-sky): of the song that Spotify plays, or any words once |
| `use_saved_chapters` | [Chapters from rekordbox](#chapters-from-rekordbox) for songs that Spotify plays, on or off |
| `look_for_update` | Asks GitHub for [a newer version](#new-versions), or takes the message about it away. The status says what it found |
| `stop_usage_numbers` | Turns [usage numbers](#usage-numbers) off. Only a person can turn them on |
| `set_laser` | On or off, pattern, colour, beams, spread, tilt, rotation, speed and brightness |
| `set_light_colours` | Gives lights, zones or single pixels a fixed colour |
| `set_mode` | Goes to Stage, Planning or DMX. In Stage also to one of its tabs, or closes the panel. `interface` hides everything but the picture, or in Planning but the drawing, as Z does. `views` and `help` open or close the list of all views and the help. In DMX it shows or hides the incoming data |
| `run_lights` | [Who runs the lights](#who-runs-the-lights), and whether light data may take them by itself |
| `press_key`, `click`, `type_text` | The keyboard and the mouse, for testing the app itself. They only reach this app |
| `log_slow_frames` | Starts or ends the [log of slow frames](#frame-drops), and gives back the slow ones |
| `engine_setting` | Reads or changes any setting of Unreal, such as `stage.LedShader`. On purpose without limits, for finding out what makes the app faster. A change lasts until the app closes |
| `plan_mode`, `draw_measurement`, `correct_size` | Opens [plan mode](#plan-mode) on a sheet or with the card of a size, draws a measurement into it, and writes down a real size. What people have measured and corrected stays |
| `mark_favourite` | Marks a view or a light demo as a favourite, or takes that away |
| `show_parts` | Hides parts of the stage, or shows them again |
| `find_lights`, `list_sizes`, `measure_distance` | Lights, and sizes with how sure they are. They work without the app |

- It is off whenever the app starts, and nothing is remembered. Only programs on the same computer can connect, and they need a token that changes each time. The app writes it to `control.json`, on a Mac in `~/Library/Application Support/Stage Simulator`, on Windows in `%LOCALAPPDATA%\Stage Simulator`, on Linux in `~/.local/state/Stage Simulator`.
- It never sends anything to real lights. Colours are refused while light data arrives, because that would take over at once.
- One agent controls the app at a time. Another one is told who has it, and can only look meanwhile: the status, a picture of what is on the screen, a setting. Control ends when the agent does. After two minutes of silence the next agent may take over. Agents that share one MCP server, such as subagents of one session, count as one.
- `Source/StageSimulator/ControlDoor` takes the connections and knows nothing about Unreal, so `tools/mcp/mcp.test.ts` checks it without. So does `ControlTurn`, which knows whose turn it is. `SControlBox` is the box. `StageControl` answers the questions, `tools/mcp/tools.ts` has the tools. New features need both, see [AGENTS.md](../../../AGENTS.md#agents-and-the-app).

### A restart for an agent

An agent never closes an app that a person has opened. It asks in the app with `restart_app`, and anybody can do the same in a terminal with `pnpm app restart "why"`. A box in the middle of the window shows who asks and why:

- **Restart now** closes the app and starts it again at once. **Later** keeps it open, and nobody can ask again for 15 minutes.
- Without an answer it waits until nobody has touched the app for 5 minutes, then counts down 60 seconds and restarts. Any touch of the app ends the countdown. It never restarts by itself while light data arrives, or while another agent controls the app.
- It comes back with the same view, time of day, light demo, settings, hidden parts, checked light, demo flight, sandworms, pause or plan mode, and agents have access afterwards if they had it before. Colours that an agent gave to lights are lost.

`pnpm bundle` works while the app is open. The new app then waits in `Saved/New`, and takes the place of the old one at the next restart or start.

The app always listens for this one question on this computer, also when agents have no access. It has a door and a token of its own for that, `restart.json` beside `control.json`, and answers with its version and how the question stands. `RestartAsk` decides when it restarts, and has the times at its top. `tools/mcp/restart.ts` asks, waits until the app has closed, swaps the apps and starts the new one. It does that in a process of its own, and if that ends, the app forgets the question and stays open. `resume.json` keeps what the app showed.

## Two ways to run it

This is for a Mac. [Windows](#on-windows) and [Linux](#on-linux) come after it. Both ways need Unreal Engine 5.9, Xcode and Node (`mise install`, `pnpm install`). The first time, and when `StageBuilder/Scene` has changed, `app.sh` builds the stage as well: Unreal's window opens and closes by itself.

For daily use there are [short commands](../../../README.md#open-and-bundle): `pnpm app` opens the packaged app, `pnpm bundle` packages it. All the others:

    ./app.sh run     # for work on the app: builds what has changed and starts it at once
    ./app.sh         # to use it or hand it on: packages App/Stage Simulator.app, which needs no Unreal
    ./app.sh full    # the same from the beginning, if something seems stale
    ./app.sh test    # runs the packaged app with a test signal that stays on this Mac, measures and takes pictures
    ./app.sh compare # the test once for each engine setting in question, about seven minutes
    ./app.sh shader  # the test with Unreal's own lights and with one shader for all LEDs, and pictures of both
    ./app.sh plan    # uses plan mode by itself, as a hand would, and takes pictures of it
    ./app.sh day     # goes through a whole day, with the speed and a picture at every stop
    ./app.sh drops   # what the last log of slow frames says
    ./app.sh waits   # how long the graphics chip stands still between drawing steps, without Unreal

On an M1 Max packaging takes about three and a half minutes the first time and one to one and a half after that. Packaging again does only what has changed. The app is signed for the Mac that built it. Another Mac will warn before opening it, because it is not notarised by Apple.

## On Windows

Built, packaged and run on a PC on 25 December 2026: Windows 11, Unreal 5.9.0, Visual Studio 2022 with MSVC 14.44, GeForce RTX 4090, Core i9-12900K. Light data over sACN and Art-Net from the same PC, light demos, pause and the check for a covered window work there. Not checked yet: light data from another computer, MadMapper itself, and other graphics cards.

As far as we know, a Windows app has to be built on a PC: Unreal on a Mac does not offer Windows as a target. The PC needs:

- Unreal Engine 5.9 from the Epic Games Launcher
- Visual Studio 2026, or 2022 from 17.14 on, with "Desktop development with C++" and "Game development with C++", MSVC 14.44 or 14.50 (not 14.51) and a Windows SDK from 10.0.22621 on
- Node 26 and pnpm (`mise install`, `pnpm install`)
- a graphics card for Direct3D 12 with shader model 6

Then, in a folder with a short path, because Unreal makes long ones:

    node tools/unreal/StageSimulator/windows.ts run    # builds what has changed and starts it at once
    node tools/unreal/StageSimulator/windows.ts        # packages the folder App\Stage Simulator, which needs no Unreal
    node tools/unreal/StageSimulator/windows.ts full   # the same from the beginning
    node tools/unreal/StageSimulator/windows.ts test   # measures the speed and takes pictures
    node tools/unreal/StageSimulator/windows.ts plan   # tries plan mode and takes pictures of it
    node tools/unreal/StageSimulator/windows.ts day    # goes through a whole day, with the speed and a picture at every stop
    node tools/unreal/StageSimulator/windows.ts drops  # what the last log of slow frames says

It builds the stage of `StageBuilder` by itself, so `run.sh` is not needed. To hand the app on, give away the whole folder, about 490 MB or 330 MB as a zip, and start `StageSimulator.exe` in it. The other PC needs no Unreal, but a graphics card for Direct3D 12 with shader model 6. Microsoft's C++ runtime is in the folder, in case it is missing there. This has not been tried on a second PC yet. The app is not signed, so Windows will warn before the first start. The Windows firewall may ask too: without "Allow", light data from other computers does not arrive. If nobody answers, Windows may keep a rule that blocks the app, and does not ask again: look for "Stage Simulator" under the allowed apps of the firewall.

On that PC the first build took about three minutes with the stage and the level, and packaging 88 seconds. In a window of 1600 × 900 all nine views had 159 to 167 frames a second, with live data and with demos. The display has 164 Hz, which is probably what limits it. Right after the first start of a new package the first two views had only 67 to 82, with the processor at 88%; from the second start on that was gone.

Unreal's log says that 43 materials have no permission for Nanite. In the pictures all of them look right.

What differs from the Mac: `LightSockets.cpp` (network), `ProcessorTime.cpp` (the CPU number, and how busy other programs are) and `DemoScript.cpp` (light demos) have a part for each. The demos run in `chakra.dll`, which belongs to Windows but knows only the JavaScript of 2017; if a Windows is without it, everything else works. Windows does not tell an app that its window is covered, so `Windows/WindowSight.cpp` looks at the windows in front of it four times a second. `Config/DefaultEngine.template.ini` has a section for Windows graphics, and the icon is `Build/Windows/Application.ico`, made from `icon.svg`. The speed settings were measured on an M1 Max, so another graphics card may want others.

## Usage numbers

A release asks once, a minute after the start, whether it may send usage numbers to PostHog. [What they are](../../../docs/usage.md). Until somebody says yes nothing is sent, and "Send usage numbers" at the bottom of the help (H) changes it at any time. The question does not come up while light data arrives, somebody plays live, or something else is in front.

- `Usage.h` has the events, and a test compares them with the page's. `StageUsage.cpp` sends them.
- Builds between two releases neither ask nor send, and neither does an app that agents may control. Without a token in `Usage.h` no app does.
- To try it with any build: `-StageUsage=http://127.0.0.1:8099` asks and sends there, also while agents have access. `node tools/usage/listen.ts` shows what arrives.

## On Linux

**Nobody has built or started the app on Linux yet** (30 December 2026). The code and the commands for it are there. GitHub's checks compile the parts that need no Unreal and run them on Ubuntu 24.04: the light data, the light programs, listening to a sound server, how busy the computer is. They also run `app.sh`, with an Unreal that is only pretended. Unknown are therefore: whether the rest of the code compiles, how our shaders look with Vulkan, the speed, and the window with its mouse and keys.

What this Linux needs, from [Epic's page for 5.9](https://dev.epicgames.com/documentation/en-us/unreal-engine/linux-development-requirements-for-unreal-engine):

- to run the app, a graphics card for Vulkan with shader model 6: NVIDIA with driver 570 or newer, or AMD with RADV 24.2.8 or newer
- to build it, Ubuntu 22.04 or Rocky Linux 8, Node 26 and pnpm (`mise install`, `pnpm install`), [Unreal Engine 5.9 for Linux](https://dev.epicgames.com/documentation/en-us/unreal-engine/linux-development-quickstart-for-unreal-engine), and the toolchain v26 (clang 20.1.8) from Epic's page, set up with `Engine/Build/BatchFiles/Linux/SetupToolchain.sh`. Unpack Unreal into `~/dev/unreal/UE_5.9`. Anywhere else, `UNREAL_ENGINE` has to say where its folder `Engine` is

Two packages that most desktops have already. The app starts without them, and says which one is missing:

- `libjavascriptcoregtk-4.1-0` for the light demos and playing live
- `libpulse0` to listen to music. It works with PulseAudio and PipeWire

Then the same commands as on a Mac:

    ./app.sh run     # builds what has changed and starts it at once
    ./app.sh         # packages the folder App/Stage Simulator, which needs no Unreal
    ./app.sh test    # measures the speed and takes pictures

**From Windows** it can be built too, but not from a Mac. In the Epic Games Launcher, add Linux under the options of Unreal 5.9, and install Epic's cross toolchain v26, which its page links too. Then `node tools/unreal/StageSimulator/windows.ts linux` packages `App\Stage Simulator for Linux`. Files from Windows have no right to be started, so on Linux the first start is `sh StageSimulator.sh`.

What Linux does not have. For the first one, the app says so:

- lyrics in the sky and chapters from rekordbox, because nobody asks Spotify for the song there, and rekordbox does not exist for Linux
- the button "Update", because Velopack only knows AppImages there. "Download" opens the releases, which have no file for Linux yet
- the setting for less motion: start the app with `-StageLessMotion` instead
- fewer frames while the window is covered: it always counts as seen

MadMapper does not exist for Linux either. It has to run on another computer in the same network.

The parts are in `Source/StageSimulator/Linux`. `LightSockets.cpp` is the same as on a Mac, `ProcessorTime.cpp` reads `/proc`, and `DemoScript.cpp` uses the same JavaScript engine as on a Mac, from WebKitGTK.

## New versions

Three seconds after the start the app asks GitHub for the newest release. If that is newer than the app, a message at the top left says so, with three buttons. "Update" loads the new version while the app goes on, and then becomes "Restart now", which closes the app and starts the new one with the same settings on its command line. "What is new" opens the list of changes in the browser. "Not now" takes the message away until the next start. Nothing is loaded or changed until somebody presses the button.

Only the app from a release can replace itself. One that you have packaged with `app.sh` or `windows.ts` has the button "Download" instead, which opens the browser.

- While light data arrives or somebody plays live, it neither asks nor shows the message, so nothing comes up during a show. Without internet it stays silent.
- It sends no more than any request to a web page does. GitHub sees the internet address of the computer, and "Stage-Simulator" as the name of the program.
- It does not ask in the tests of `app.sh` and `windows.ts`. An app that was built without the tags of git has no number to compare, and shows nothing.
- `-StageNewest=9.9.9` shows the message without asking anybody.
- `-StageUpdates=<folder or address>` takes the releases from elsewhere, to try an update.
- `StageUpdate` asks, `Versions.h` compares the numbers, and `Updater` replaces the app with the library of [Velopack](https://velopack.io), which `velopack.ts` fetches. The packages are made by `tools/release/pack.ts`.
- The first update loads the whole app. Its package then stays on the disk, about 350 to 430 MB, so that later updates load only what has changed. On Windows it is in the app's folder under `packages`, on a Mac in `~/Library/Caches/velopack`.
- On Windows, start `Stage Simulator.exe`. The app itself is in the folder `current`, which each update replaces, so keep nothing of yours in there. `Update.exe` does the replacing.
- On a Mac the app has to be in a folder where you may write, such as Applications.

## How it is made

- `app.ts` writes `Content/Data/stage.json`: channels, views, and the lights from `StageBuilder/Scripts/tuning.py`. So the app has the same lights as the editor, and `STAGE_TUNING` works here too.
- `Scripts/level.py` turns the level of `StageBuilder` into the one of the app.
- `Source/StageSimulator/LightReceiver` receives the light data through `LightSockets`. Both know nothing about Unreal. `app.test.ts` checks that they give the same frame as `tools/bridge`, and does the same with the Windows version where mingw and Wine are installed (Linux). `app-sh.test.ts` runs `app.sh` as on Linux and as on a Mac, with an Unreal that is only pretended.
- `Source/StageLight` and `Shaders` are the [one shader for all LEDs](#one-shader-for-all-leds), [the sky](#the-sky-and-the-time-of-day), [mirror balls and candles](#mirror-balls-and-candles), [the laser](#the-laser) and [the people](#the-people).
- `demos.ts` takes the light programs of the stage page as they are. `app.ts` packs them into `Content/Data/demos.js`, and `Source/StageSimulator/DemoPlayer` runs that 40 times a second in the JavaScript engine that the system brings (`DemoScript.cpp`): on a Mac about 1 ms a frame. That needs the entitlement in `Build/Mac/Resources/App.entitlements`; without it, as with `./app.sh run`, one processor core is busy with it. `app.test.ts` compares the colours with those of the page. The colours of the video on the tent come after the channels in the same frame, and behind them is what people have chosen in the [light settings](#the-light-settings). The laser is not part of it.
- `Sharp` keeps letters and buttons sharp on a Retina display without drawing the 3D picture with four times the pixels, and keeps the size of the window. `Source/StageLight/WindowSize.cpp` gives that size to Unreal before the window opens. It needs `NSHighResolutionCapable` in `Build/Mac/Resources/Info.Template.plist` and `bAllowHighDPIInGameMode` in `Config/Mac/MacEngine.ini`. Sizes in `get_status` and in the tests are in pixels: a window of 1600 x 900 has 3200 x 1800 there.
- `WindowSight` (one each in `Mac`, `Windows` and `Linux`) says whether anything of the window can be seen. If not, because it is covered, hidden or on another desktop, the app draws 30 frames a second at most.
- `StageShow` puts a frame on the LEDs and the lights, `StageCamera` moves, `StageOverlay` takes mouse, trackpad and keys and draws the buttons.
- `plan.ts` writes `Content/Data/plan.txt`, the drawing for plan mode, with `drawnParts` and `readings` from `@stage/core`, which the stage page uses too. In `Source/StageSimulator/Plan` only the files that begin with `S`, `PlanMode` and `PlanTest` know Unreal. The others are plain C++, so `plan.test.ts` can check them anywhere. `PlanPainter` draws the picture on the processor, and only when it changes.
- `icon.svg` is the emblem of the Why Not logo. The sizes in `Build/Mac/Resources/Assets.xcassets` are made from it.

## Speed

Measured with `./app.sh test` on an M1 Max with macOS 27.2.1, Unreal 5.9.0, a window of 1600 × 900, a moving show on every LED and 152 lights, on 25 December 2026:

| Packaged app | Frames a second, over the nine views |
| --- | --- |
| After four weeks without a restart | 4 to 8 |
| The same app after a restart of the Mac | 50 to 67 |
| With the two settings below | 60 to 80 |
| And with [one shader for all LEDs](#one-shader-for-all-leds), as it is now | 96 to 123 |

**If it is suddenly very slow, restart the Mac.** `./app.sh waits` shows whether that is the reason: its third line says how long 150 small drawing steps take that wait for each other. It should be about the same as the second one. Before the restart it took about 125 to 160 ms, after it 7 to 14 ms. What brings the graphics chip into that state is not known.

Two settings in `Config/DefaultEngine.template.ini`, averages over all views and three rounds on a quiet Mac, from 18.6 ms a frame:

| Setting | Saves |
| --- | --- |
| `r.AntiAliasingMethod=2`: temporal smoothing of edges instead of TSR | 2.4 ms |
| `r.LumenScene.SurfaceCache.CardCaptureRefreshFraction=0.01`: Lumen refreshes its copy of the surfaces less often | 0.7 ms |

Still pictures look the same. How thin strips look while the camera moves has not been judged by eye. Simple smoothing (FXAA) at 83% of the resolution saved nothing worth it, nor did a limit on Lumen's captures in a first, noisy comparison.

`./app.sh run` had 24 to 29 before the restart. After it, with the two settings, it has 67 to 94, and 99 to 123 with the shader.

### Frame drops

In [developer mode](#developer-mode), Control and G starts a log, and the app says at the top left how many slow frames it has seen. Use the app as usual, and press Control and G again to end it. The logs are in `~/Library/Logs/Stage Simulator`, on Windows in `%LOCALAPPDATA%\StageSimulator\Saved\Logs`, and `./app.sh drops` (`windows.ts drops`) sums up the last one.

- A frame counts as slow if it takes 1.8 times as long as usual, and at least 6 ms longer. Usual is the middle one of about the last second. The log holds each slow frame, the three before and the two after, a line every ten seconds, and when the window was covered or the scene paused.
- For each frame: how long the parts of the app, the graphics chip, the light and Unreal's clean-up of memory took, shaders being compiled, whether the camera moved, how busy the whole computer was, and its three busiest programs. Unreal knows the times of its parts only for a frame or two earlier. The list of programs is a second or two old, so one that has only just started is missing: look at the next line of ten seconds too.
- The first second is not judged, because the log has to learn first what is usual.
- "The app waited" means that no part of the app took longer.

Seen on 25 December 2026, on the M1 Max, with the demos:

- The last minute of a recording of three minutes, with the window visible and the Mac calm: about 5,400 frames, one of them slow.
- Slow frames came in bursts while other programs worked hard, such as builds. With ten programs at full load there were 50 to 470 in 75 seconds. Nearly all of them "waited", while the app and the graphics chip were on time. A higher priority for the app, tried on macOS, brought no clear gain in three rounds.
- The moment another window covers the app, one frame takes about a second. Nobody sees it, and the app is back at full speed with the first frames after it is uncovered.
- `./app.sh test` makes a slow frame of about 0.2 seconds every seven seconds, when it takes a picture. So do not judge drops by it.

### Finding out more

- `STAGE_TRY="stage.Crowd=0 stage.CrowdShadow=2 stage.Animals=0 stage.Ground=0 stage.Grass=0 stage.Balls=0 stage.Sparkle=0 stage.LaserGlow=0 stage.LedShader=0" ./app.sh compare` finds out what single parts of the picture cost: the people, their shadows from the stage's own lights (2 turns them on), the animals, the sand, patches and streets on the ground (without them it has the wrong colour), the dry grass, the mirror balls themselves, their spots together with the light of the candles, and the shader for the LEDs. An agent can turn them off and on in the running app with `engine_setting`.
- `./app.sh compare` tries the settings listed in `app.sh` one at a time, `./app.sh compare run` the same without packaging. `STAGE_SET=r.One=1+r.Two=0 ./app.sh test` tries your own. Close other programs first: builds and simulators in the background made single runs up to three times slower. Each result first says which value the engine really used, or that it has no such setting. Settings that the engine reads only while it starts, such as `rhi.Metal.*`, come too late this way.
- Let the app run for some seconds before recording a frame: at the start bounced light is still being built up, which looks like a slow app.

## The sky and the time of day

The app opens at 18:33, at dusk, as the page does. Tests run at 23:00, as they always have, so that their numbers can be compared. The sky, the sun, the mountains and the light of every hour are those of the stage page, for the end of April in the Tankwa Karoo.

- `sky.ts` asks the page's own code (`packages/core/src/sky.ts`) where sun, moon and stars stand and what light there is, for every minute of a day, and `app.ts` writes that to `Content/Data/sky.json`. Nothing about the sky is written down twice, and the app needs no JavaScript for it.
- `Shaders/Sky.ush` is the page's sky shader for Unreal: clouds, sun, moon, 7,000 stars, the Milky Way and the outlines of nine mountain ranges. `Source/StageLight/SkyPass.cpp` draws it in one step wherever Unreal has drawn no surface, before light and haze. Stars are sorted into a grid, so a pixel asks only the few that are near it.
- `Source/StageSimulator/StageSky.cpp` turns sun or moon, sets the light from the sky, the air and the exposure. The page dims its LEDs by day. Here they always give the same light, and by day sun and sky are 2.7 times as strong instead and the exposure is that much lower, which gives the same picture and leaves the LEDs alone (`Source/StageLight/SkyHours.h`).
`sky.test.ts` runs the shader on the processor and compares it with twelve pictures of the page's sky from midday to night, `Tests/sky.png`. They differ by 0 to 2.5%, most of it because clouds hide the stars here and do not on the page. If somebody changes the sky of the page, this test fails and says what to do.

On the M1 Max `./app.sh day` had 100 to 125 frames a second at all 23 stops, on 25 December 2026. At night the app had 98 to 114 over the nine views with the sky and 100 to 119 without, one run each.

## The plain, its streets and the way back

- `packages/core/src/plain.ts` knows where the streets run on the stage and where every tuft of dry grass stands. The page draws with it, and `plain.ts` writes the same for the app: two pictures that say how much of a spot is street, one sharp for 340 metres round the stage and one for the whole city, and one tuft with the places of all 1,500.
- `Shaders/Ground.ush` paints sand and streets as the page does. `Scripts/ground.py` puts it into a material. `StagePlain` lays the plain out to the horizon, 10 km in every direction, and builds the grass as one mesh.
- More than 100 metres up, `StageSky` thins the haze, and at night it lets in more light, as the page does. A sign shows where the stage is.
- The compass at the lower left turns with the camera: its top is where you look. `StageMarks` draws it and the sign.
- The view From above takes the tent away until the next view.

`sky.test.ts` compares the paint of the plain with four pictures of the page's (`Tests/ground.png`), from the ground to 1,500 metres up: 0 to 2.4% apart, without light and with an even colour in place of the painted sand. It also checks that every corner of the 24,000 blades is where the page has it.

## Mirror balls and candles

Six mirror balls hang over the booth. Each of their small mirrors shows what it points at: the stage lights, sky or ground, sun or moon. Two of the balls throw moving spots of light round the stage at night. Eight candles flicker in the lounges.

- They have no address of their own. `sparkle.ts` writes which channels light which zone of the stage, and `Sparkle.h` adds up how much light every zone gives now. So the balls follow a demo and light data from MadMapper alike.
- `Shaders/Mirror.ush` has the mirrors and the spots, as `mirror-shader.ts` has them for the page. What a mirror sees of the stage comes from the stage's own `look.ts`. `Scripts/ground.py` puts the mirrors into a material, and `Source/StageLight/SparklePass.cpp` adds the spots to everything round the balls.
- The same step adds the light of the candles (`Shaders/Candle.ush`), so they need no lights of Unreal's. The page works it out only at the corners of a surface. Here every pixel has its own, so a table is brighter right under the flame.
- The glow round a flame is a small picture that faces the camera. On the page the flame itself makes it, because the camera there lets everything bright glow. Here the LEDs are so much brighter that nothing of it was left.
- Spots and candlelight go through things that stand in their way, as on the page, and do not bounce.
- There is nothing to switch, so agents have no tool for them.

`sparkle.test.ts` runs all of this on the processor. Balls and spots are 0.2 to 1.4% away from pictures of the page (`Tests/mirror.png`), and the light of zones and candles is the page's.

## The laser

Behind the sign, as on the page: five patterns of single beams and two that are one sheet of light, in eight colours. It is on when the app starts. The part Laser of the tab Lights, in Live and in Demo (L), and the tool `set_laser` for agents change the same things.

- `Source/StageLight/LaserBeams.h` has the patterns and finds out what stops each beam: the ground, any part of the stage, or the tent. Where a beam lands, there is a spot. `laser.ts` writes what the beams can hit into `Content/Data/laser.json`, together with the patterns, colours and limits of the page, whose own code for this is `packages/renderer/src/laser-beams.ts`.
- `Shaders/Laser.ush` is the light of a beam in drifting dust, brightest when it comes towards you. `Source/StageLight/LaserPass.cpp` draws everything in one step after Unreal's haze. Before it, the haze would dim a beam by whatever is far behind it.
- The haze round the laser glows in its colour, by the same formula as on the page (`haze.ts` there, `LaserHaze` here). `stage.LaserGlow 0` leaves it out, to find out what it costs.
- By day it hardly shows, as on the page.
- **Rotation** turns the whole pattern round its middle. The slider is off in the middle. To the right the pattern turns clockwise as the audience sees it, to the left the other way, up to half a turn a second. Off brings it back to level, and a new pattern begins level. Until somebody moves the slider, Cone and Cross turn and the others do not. After that, all patterns turn as it says. The speed does not change it, the speed in the light settings does. A Tunnel is round, so only its rainbow shows the turning.
- The light demos do not choose a pattern, only [the demo flight](#the-demo-flight) and [playing live](#playing-live) do.

`laser.test.ts` runs both on the processor: every beam of all seven patterns ends within a tenth of a millimetre of where the page has it, and four pictures are 0.1 to 0.7% away from the page's (`Tests/laser.png`).

## The video on the tent

When it gets dark, every light demo projects three colours on the inner side of the tent, where they flow into each other. By day some of the sun comes through the cloth instead. Both are as on the page.

- `packages/lights/src/tent.ts` knows what a light program shows there and how bright it is at which hour. `demos.ts` writes that behind the channels of every frame, and `StageTent` gives it to the material.
- The pattern is the page's own shader code (`packages/renderer/src/tent-shader.ts`). `shader-code.ts` puts it into Unreal's words, and `Scripts/ground.py` into the material of the cloth, so nothing has to be written twice.
- The page adds an even light under the tent for the video and the LEDs. Here one large light without shadows under the roof does that, as strong as on the page, because Unreal's bounced light alone left carpets and floor nearly black. It hangs just below the lowest point of the roof and shines only down. The console command `stage.TentLight 0` switches it off, other numbers make it weaker or stronger.

`tent.test.ts` compares colours, brightness and speed with the page for every light program, and runs the pattern on the processor.

## The light settings

What the page has in its Lights panel, for all light demos: brightness and speed, one of 14 patterns along the wire for the flowers and the legs of the pyramids, and one of nine patterns and a direction for each of the two parts of the Why Not sign. In turn says how far one flower is behind the one before. In Demo, the tab Lights has the speed and the patterns; the brightness and the flash limit stand under All together, except with MadMapper. These and the tool `set_light_settings` for agents change the same things. They say nothing to live light data.

- Brightness is for the LEDs of the stage. The laser, the video on the tent and what people wear stay as they are, as on the page.
- Speed is for everything that moves with the lights: also the laser, the mirror balls, the candles, the video on the tent and the beat that people dance to. All demos still come in turn every 24 seconds. The clouds go on at their own speed, as on the page.
- During [the demo flight](#the-demo-flight) every program has its own patterns at the usual speed, and only the brightness counts. Whoever picks a pattern or a direction ends the flight.
- Flash limit, in the help (H): no part of the stage flashes more often, whatever a demo does. One, two or three, and it cannot be turned off. The laser, the fires and live light data are not limited. [How it counts](../../../README.md#playing-live).
- `looks.ts` writes the names and limits of the page into `Content/Data/looks.json`. `LightLook` knows what is chosen, and `LooksPanel` has the buttons. `DemoPlayer` keeps the clocks and hands everything to `demos.ts` in the frame itself, behind the video on the tent.

`looks.test.ts` compares the colours with those of the page for several choices, and tries the clocks.

## Playing live

Live, as on the page, with the same levels, looks, colours, accents and moments, for whoever stands at the app while music plays. Everything that moves with the lights then goes at the speed of the music: also the laser, the mirror balls and the dancers. The dancers do not hit the beat itself. The safe light also turns the laser off.

- Choosing Live or Autopilot begins it and ends [the demo flight](#the-demo-flight). Choosing Demo, a light program, a pattern or the flight ends it, and the program from before comes back.
- Light data may take the lights in the middle of it. See [who runs the lights](#who-runs-the-lights).
- The page and the app run the same code, `packages/lights/src/live-play.ts`. [How it works](../../../README.md#playing-live).
- The show runs the laser as well, in its own colours and dark in calm parts. Whoever picks a pattern, a colour, a direction, a speed or a rotation for the laser has it until playing live ends, or until "Follows the show" gives it back. The demo flight does the same. On and off and the brightness always count.
- `LivePanel` has the buttons, and `looks.ts` writes their names into `Content/Data/looks.json`. `DemoPlayer` hands on one press with each frame and says how long ago it was, so a tap counts at its own moment and not at that of the frame. `demos.ts` writes back how things stand, behind the video on the tent.

`live.test.ts` compares the app with the page after every button, also without what the JavaScript engine of Windows does not know.

### Listening to music

Autopilot listens, as on the page: it finds the tempo and the chapters of a song (rest, groove, lift, peak and break), knows a part of the song again that comes back, such as the refrain, and gives it the same look and colours, builds up and drops by itself, and bass, middle and treble each move their own lights. A level, look or moment that somebody picks holds until the next part of the song.

- **This computer** is what all its programs play: Spotify, a browser, a DJ program. On a Mac this needs macOS 14.2 or later, and macOS asks once.
- **Microphone** is the one that the computer uses now. Both systems let people forbid it, and the panel then says where to change that.
- **Test beat** is a made-up song that nobody hears, to try it out without any sound.
- **The debug view** (X, or the developer tools, in Autopilot and [developer mode](#developer-mode)) shows what arrives, what the app makes of it, the chapters of the last four minutes with their colours, what the laser does, what each part of the stage does, how much light the flash limit takes away, and the last things that happened and why.
- Nothing is saved, and nothing leaves the computer. Playing a music file is only on the page.
- With `./app.sh run` on a Mac only the test beat works: macOS lets a program listen only if its Info.plist says what for, and there that is the one of the editor.

`SoundIn` gets the sound, through a tap of Core Audio on a Mac (`Mac/SoundIn.mm`), WASAPI on Windows (`Windows/SoundIn.cpp`), and PulseAudio or PipeWire on Linux (`Linux/SoundIn.cpp`). `DemoPlayer` puts it into the next frame for `demos.ts`, which runs the page's own code, `packages/lights/src/listen.ts`, and writes back what `HearsView` draws. `Tests/sound.cpp` listens without Unreal and prints what came. The limits were set with made-up music; how it does with real songs is not known yet.

### Ableton Link

rekordbox, Ableton Live, MadMapper and many others share their tempo and beat over [Ableton Link](https://www.ableton.com/en/link/), on one computer or in one network. With "Exact beat from Ableton Link" on, in Autopilot, the lights take both from there, so they are exact where listening can only guess. It goes together with what the autopilot listens to: that then picks the level and moves bass, middle and treble.

- While a program shares its tempo, the field for the tempo and the buttons beside it do nothing. A tap says on which beat the bar begins.
- When the program is gone, the beat goes on as it was, or as the app hears it.
- The app only reads. It doesn't join, so other programs do not count it, and it can never change their tempo.
- `LinkIn` reads it, written by us and without Ableton's library, which is GPL or needs a license. `Tests/link.cpp` listens without Unreal and prints what it hears. On 26 December 2026 it agreed with Ableton's own library, on one Linux computer, to about a hundredth of a beat, also after changes of the tempo. Not tried with rekordbox yet.

## The guide

After the first opening, a card shows three things, each beside its place on the screen: go anywhere, three modes, and who runs the lights. It waits until you have tried a thing, or press Next. A last card speaks of the help. It comes by itself until somebody has gone to its end or pressed Skip, and "Show the guide" in the help brings it back. The app opens no help by itself any more.

It does not come in tests or after an agent has restarted the app, and it stays away while light data arrives, except for its third card. The words are in `Guide.h` and, for the page, in `packages/viewer/src/guide.ts`; `guide.test.ts` compares them.

## Developer mode

A switch at the bottom of the help, or Control and D. It is off at first and stays as you leave it. It adds a wrench at the bottom left with a low bar: debug view, speed, log of slow frames, agents, one shader for all LEDs, [lyrics in the sky](#lyrics-in-the-sky) and [chapters from rekordbox](#chapters-from-rekordbox) unless this is a released version, the opening to play again, and what this build and computer are, to copy into a report. While it is off, the keys of these tools only say where to turn it on. Control and K still sends agents away then, because everybody must be able to stop one.

"Like the first time" forgets what the app remembers: last view and light demo, favourites, what is hidden, the flash limit and developer mode itself. Then it plays the first opening. It asks before. The sizes and corrections of plan mode stay. The flash limit goes back at the next start.

Agents do not need developer mode, see `developer_mode` and the other tools. The code is in `DevBar.cpp`, and for the page in `packages/viewer/src/dev.ts`.

## The opening

The first time the app starts, the camera comes in from the dark plain to the view Crowd, and the lights come on one after the other: the sign, the pyramids, the star, the flowers and containers, the clouds, and at last the tent and the laser. That takes 6 seconds. At every later start only the lights come on, within 2 seconds, in the last view. Any key, click or turn of the wheel ends it, and does nothing else.

It does not play while light data arrives, after a restart for an agent, in tests, with `-StageDemo=`, or if the computer is set to less motion. From high above the city there is none either, because no light shows there.

While the engine loads, the window shows a picture of the same first moment instead of black. The module `Source/StageStart` shows it before anything of the stage exists, and `StageOverlay.cpp` fades it out once the stage has been drawn. When a theme is kept, it is black instead, because the picture shows the stage in the desert. The picture is `poster-app.jpg` in the event's folder, taken in the app itself at the first moment of an arrival, without buttons. Take it again when that moment looks different: the stage, the hour, the place of the camera in `show.ts`, the mountain or the fires. `get_status` says under `secondsToStart` how long the start took, until somebody goes to another stage.

- What comes when, and the way of the camera, are in the stage's `show.ts` under `opening`. The page and the app use the same.
- The lights are part of the light programs: `packages/lights/src/opening.ts` dims each pixel, and `demos.ts` does that in the app too.
- `opening.ts` writes the way into `Content/Data/opening.json`, `Source/StageSimulator/Opening.h` does the sums without Unreal, and `StageOpening.cpp` plays it. `opening.test.ts` compares the sums with those of the page.

## The demo flight

One whole day in 3 minutes 24, from sunset to sunset without a cut, as on the page: every light program and every laser pattern has its hour. While it flies, a small panel above the button at the bottom right has a slider for its seconds, Back and Next for its parts, Stand still and Fly along.

- Whoever moves the camera, or picks a view, has it from then on, while the day and the lights go on. Fly along gives it back. Whoever picks a pattern, a colour, a direction or a rotation for the laser has the laser. A light demo, a pattern from the [light settings](#the-light-settings) or a time of day that somebody picks ends the flight, and what shows just then stays.
- Live light data goes first here too. The camera and the day go on meanwhile, and the light demo comes back when the data ends.
- While it stands still, so do the light demo, the laser, the mirror balls and the clouds. The camera can look around.
- The route and its times are in the stage's `show.ts`, the curve through them is in `packages/core/src/flight.ts`. `flight.ts` writes the curve into `Content/Data/flight.json`. `Source/StageSimulator/Flight.h` flies it and knows nothing about Unreal. `StageFlight` leads camera, clock, light demos and laser with it, and `FlightPanel` has the buttons.
- Not taken over: the page shows single pictures instead of a flight if the computer asks for less motion.

`flight.test.ts` presses 3,000 buttons in the app's code and in the page's and wants the same second and state each time. It also compares camera and clock at 2,000 moments, and checks that the camera never jumps when the flight takes it.

## The people

Up to 110 people come from the plain, find a place, dance or stand together with friends, and leave again, as on the page. Everybody has a build, clothes, LEDs and a way of dancing of their own. Most are out at night, and one in five at midday. They walk round whatever stands in their way, and make room for the camera.

- The slider People in the tab Scene (T) and the tool `set_people` for agents say how many of those are out who would be at that hour. Only at 0 all are gone at once.
- `Source/StageSimulator/Crowd.h` decides who comes, where they walk and how they move. It is a translation of `packages/renderer/src/crowd.ts`, down to the order in which it throws its dice. `crowd.ts` writes what the page has worked out for this stage into `Content/Data/crowd.json`: where nobody can walk, 120 places to stand, the colours, and the shapes of the body and of 24 things to wear.
- `Shaders/Crowd.ush` bends the one body into everybody, on the graphics chip. It reads a small table with a row for each of them, and one for where they were in the last frame, so that Unreal can tell how every corner moves. `StageCrowd` fills the table and has one mesh for each thing to wear, drawn once for each of those who wear it.
- The LEDs of the stage light them as they do everything else. Only the sun and the moon give them a shadow, as on the page, besides a soft dark spot at their feet: for each of the six lights that throw one, Unreal would draw all of them in six directions in every frame. `stage.CrowdShadow` is 2 to see that, and 0 for no shadow. Their own LEDs light their clothes and skin, and a small spot at their feet, but nobody else. The light on the clothes is only in the app. Its strength is made by eye, not measured.
- `stage.Crowd` is 0 to hide them.
- What they cost, measured on 25 December 2026 with the packaged app over the nine views: on the M1 Max about 0.8 ms a frame, somewhere between 0.2 and 1.2, all of it for the graphics chip. With shadows from the stage's lights it was 1.4 ms more. On the PC with an RTX 4090 they take 2 to 3.5 of 150 frames a second.
- Where a leg has just uncovered the ground, there can be a pattern of fine dots for a moment. It comes from Unreal's smoothing over several frames, together with the soft dark that Lumen puts into corners.

`crowd.test.ts` lets the crowd of the app and that of the page dance for almost six minutes with the same dice, and nobody may be a millimetre away from where the page has them. It also bends all 3,000 corners for all 110 people with both shaders.

## The themes

The tab Scene (T) ends with Fun: Dune for [the sandworms](#the-sandworms), and the themes, each written in its own letters. One at a time, and pressing it again brings back the stage as it is. With Thai the stage stands on a small island with palm trees, in a warm sea and under a sky of its own, without the plain and its streets. Two dancers dance in the main pyramid, the crowd stays on the beach, the cats and bunnies turn into coconuts where they are, carpets and seats have other patterns, and woven chairs, racks of baskets, bamboo lamps, paper lanterns, lanterns that fly up, the neon of a temple fair, a small shop, and beer towers and tissue boxes on the tables come with it, as do long-tail boats, huts for a massage, barbecues, a durian cart, sleeping dogs and a huge green pot of yadom. People and coconuts walk round all of that: `stands` in `looks.json` says where it is. The containers, umbrellas, clouds, stars, flowers, light trees, couches, candles and the small lights at the containers are not there meanwhile: their boxes in the bar of the eye can't be ticked, and `get_status` lists them under `parts` as `notInThisTheme`. The light demos, playing live, the laser and the video on the tent are red, white and blue. Japanese is a bay below Mount Fuji, with cherry trees in blossom, lanterns that shine, a torii gate in the water, flying carps and lucky cats, and lights in red, white and pink. The app remembers a theme. Light data, "Pixel test", "Safe light" and a laser colour that somebody has picked keep their own colours.

- `events/afrikaburn-2027/stages/why-not/themes.ts` has the themes, for the page and the app, `island.ts` their places and the dancers of Thai, and `letters.ts` their names. `packages/core/src/island.ts` builds trees, gate, lanterns and podiums from it. `looks.ts` writes them into `Content/Data/looks.json`, `flight.ts` the colour of the laser into `flight.json`, `sky.ts` the light and the horizon of the place into `sky.json`, and `plain.ts` the palms into `growth.json`. `LightLook` knows which theme is worn and hands it to `demos.ts`, which paints the lights.
- `Shaders/Sea.ush` draws beach and sea for the app and the page. `StagePlain` puts them where the plain was, and hands the sea the lamps that it mirrors. `sea.test.ts` runs the shader and compares the beach with the page.
- `isan.ts` beside `themes.ts` draws the carpets of Thai and the cloth of its round seats. `plain.ts` writes which mesh gets which into `Content/Data/textiles.json`, `Scripts/ground.py` makes textures of them, and `StageTextiles` puts those into the material that a carpet or a seat already has. It knows the meshes by their names, so two patterns need two names.
- `without` in `themes.ts` says which parts of the stage a theme takes off. `FStageParts::DoWithout` hides their meshes, `AStageShow` leaves their lights dark in what shows, also when MadMapper sends data for them, and `AStageLaser` lets the beams through where the containers were. The light list and the light data stay as they are.
- Chairs, baskets, lanterns, neon and the shop are triangles with colours (`crafts.ts` in `packages/core`), in `growth.json` together with the palms. The last number of a corner says what it does (`Growth` in `packages/core/src/island.ts`): it goes with the wind, shines, shines when its turn comes, or flies up as a sky lantern does. The material in `Scripts/ground.py` does that, with the same sums as `materials.ts` of the page, so **the level has to be made again after a change there**.
- The two dancers are people of the crowd in rows of their own, with the same joints. `Crowd.h` moves them, and `crowd.test.ts` compares them.
- Agents change it with `set_theme`.

## The other stages

Play and Grove open two stages of other events: the Playground, a party in the courtyard of a finca, and the prayer grove, a tent of prayer flags between trees. They are a surprise: the buttons come under Fun once somebody types up, up, down, down, left, left, right, right on the arrow keys, which also walks a few steps. They stay until the app is closed or begins like the first time. The help does not tell. Agents go there without the keys, with `go_to_stage`, and that brings the buttons too. Another press, or "Back to Why Not" at the bottom, leads back. Each is a level of its own, so everything ends and begins again on the way. The app remembers the view, the light program, the favourites and what is hidden for each stage, but always starts with Why Not. `-StagePlace=playground` or `-StagePlace=prayer-grove` starts there, for tests.

They have what belongs to any stage: their own views, light programs and demo flight, the sky, people, patterns, DMX and pause. The laser, the tent video, Live and Autopilot, themes, sandworms, animals, fire, plan mode, the guide and the opening belong to Why Not and are not there.

The grove has six drums. The keys 1 to 6, the buttons in the tab Lights or a click on a drum play them, and each beat sends light out through the trees. So the digits pick no views there.

- `places.ts` lists them, after `events/afrikaburn-2027/extras/places.ts` of the page. **To add one,** write it there, and make its model with `node tools/unreal/prepare.ts <address> <id>`, which goes into `StageBuilder/Places`. The level also has to be in `Config/DefaultGame.ini`.
- `StageBuilder/Scripts/build.py` makes a level of each model, and `Scripts/level.py` one for the app, such as `/Game/Show_playground`.
- `app.ts` writes the data of each into a folder of its own in `Content/Data`, with the same names as for Why Not. `StagePlace` knows which stage shows, finds its files and changes the level. `StageGame` begins only what the stage has.
- A shape that stands many times, such as a tree, is in the model once. `trees.json` says where they all are, and `StageTrees` puts them there.
- `StageDrums` makes the sound from the numbers in `events/prayer-grove/stages/prayer-tree/drum-sound.ts`, as the page does. Unreal keeps an app quiet while another window is in front, so a drum that an agent plays then only makes light.
- `StageControl` hands over to the next one who has the turn and whether agents may get in. Agents have `go_to_stage` and `play_drum`.
- `places.test.ts` compares the light programs with those of the page, also in the JavaScript of old Windows.

## The animals

Up to eight cats and eight bunnies are about between the people, stop, dance on the beat and go on. The page has the same ones. The cats fly: half a metre to a metre above the ground between the people, or over their heads. The body of a cat is a doughnut, and a rainbow comes out behind it and follows the way that the cat has come, up and down too. Where a cat hovers in one place, it streams out behind it, as far as nobody stands there. The bunnies stay on the ground. They wear the short jacket and the wide skirt of a hanbok, have lights along their ears, and hop. With the Japanese theme they are carps, which fly with petals behind them, and lucky cats. With the Thai theme they are happy coconuts instead: young white ones with a straw fly, and the flag comes out behind them, and brown ones with leaves for hair and a garland of lights hop. All of it is drawn here: the cat that everybody knows from 2011 belongs to its artist.

- The slider Animals in the tab Scene (T) and the tool `set_animals` for agents say how many of those are out who would be at that hour: all at night, about half at midday. Only at 0 all are gone at once.
- `events/afrikaburn-2027/extras/animal-shapes.ts` draws them from simple shapes, for the page and the app. `animals.ts` here writes them into `Content/Data/animals.json`. **To add another one,** write a function like `cat()` in the first of them and put it into `WEARS`, once for every theme. Each theme needs as many, and the first, the second and so on of each must have the same step, because they turn into each other. All have their joints in the same places, so every step and every dance works at once. Whoever flies needs the dances for the air, `float`, `swing` and `circle`.
- `Source/StageSimulator/Animals.h` makes them go round the people, each other, the camera and everything that is in the way, on the walking map of the people. It knows nothing about Unreal. The people take no notice of them. `animal-moves.ts` beside the shapes is the same for the page. Change both together, a test compares every number.
- `covered()` in `animal-shapes.ts` finds where the tent or anything else is above the heads. There the cats fly at most a metre high, and the further away from it, the higher they may be, up to about three metres.
- `Shaders/Animals.ush` bends one shape for each kind into all of them, as for the people. Run `node tools/unreal/StageSimulator/glsl.ts` after a change: it translates the shader for the page. A foot on the ground stays where it is, whatever the body does, and the rainbow lies along eight places where the cat has just been. The feet of a cat in the air go along with its body.
- Their LEDs light their own fur, by eye as with the people. Sun and moon give them a shadow, and the soft one right under them gets wider and fainter the higher they fly. `stage.Animals` is 0 to hide them.

`animals.test.ts` lets them go about between the people for 80 seconds. None may go through anything, slide with a foot or jump from one place to another. All corners have to stay above the ground, and those of the cats below the tent.

## The sandworms

A joke of the stage page: Dune under Fun in the tab Scene, or the tool `play_dune` for agents. One sandworm comes out of the plain beside the stage, looks round, leaps and dives back in, every 26 seconds, while a herd of nine does the same further out. The camera flies there and drifts past them. Whoever moves it has it from then on, and the worms stay until the button is pressed again, a theme is chosen or the demo flight begins. They live in the desert, so they end a theme.

- `Source/StageSimulator/Worms.h` moves them. It is a translation of the motion in the page's `extras/worms.ts` and knows nothing about Unreal. `worms.ts` takes the shapes and the leaps from the page and writes them into `Content/Data/worms.json`.
- `Shaders/Worm.ush` bends their skin along a table of points, as for the people, and throws the sand up: every cloud is a square that turns to the camera.
- A landing makes the camera tremble, less the further away it is.
- Only the worm beside the stage throws a shadow. Moon and lamps give the worms more light at night than Unreal would, as on the page.

`worms.test.ts` compares the motion of all worms with the page at many moments, and both shaders for every corner and every cloud of sand.

The other joke of the page is in the tab Scene (T), only at Why Not: no moop level but Clean is accepted. It does nothing, so agents have no tool for it.

## The fire

Four huge symbols burn in the sky: the Eye of Horus, a pentagram, a hamsa and two characters of a neon sign. A wooden heart, 3 metres high, lies in the middle of the open playa and burns too. Both burn until somebody puts them out under Show and hide, which stays so when the app opens again. The group Fire under Show and hide, or the tool `set_fire` for agents, switches each of them. The stage page has the same fire, under Setup > Show and hide.

**What is known and what is assumed**: only the height of the heart was given (by the project lead, 25 December 2026). Assumed are its length of 16 metres, the way it is built, and its exact place in the middle of the ring of the widest street, 455 metres from the stage. The size of the symbols and their place, behind the stage as the audience sees it, are assumed too. All of it is in `events/afrikaburn-2027/extras/fire-shapes.ts`, which the page uses too.

- `fire-shapes.ts` draws the symbols from lines, makes a picture that says how far each spot is from the next line, and builds the heart from beams. `fire.ts` packs that for the app.
- `Shaders/Fire.ush` lets them burn. After a change there, or in `Wood.ush`, run `node tools/unreal/StageSimulator/glsl.ts`: it translates both for the page, and a test fails if that was forgotten. The symbols are endlessly far away, so they are equally huge from everywhere, and mountains and stage hide them. For the flames of the heart, each pixel looks through the fire in up to 72 steps. `Source/StageLight/FirePass.cpp` draws both over Unreal's picture.
- `Shaders/Wood.ush` paints the charred beams with embers in their cracks. `Source/StageSimulator/StageFire.cpp` builds them, with one lamp that lights the ground around and throws no shadow.
- The heart is too far away for the camera's usual limits. In the view Burning heart they count from the heart.
- Smoke, and heat that bends the picture, are missing. The symbols don't light the plain.

`fire.test.ts` checks the shapes, the beams and the place, and runs the shader on the processor: the lines must be bright and the sky beside them dark.

## Chapters from rekordbox

If rekordbox has analysed a song from Spotify, it keeps the beats and the parts of that song on the computer. While Spotify plays this song, they lead the lights instead of the ear: a chapter changes when the part changes, and the light gathers before a drop because the app knows that it comes. The colours, looks and laser are the same as [when the ear leads](#listening-to-music), which goes on for all other songs. **For testing at home, only on a Mac and not in a released version**, as with [the lyrics](#lyrics-in-the-sky).

Turn on "Chapters from rekordbox for songs in Spotify" in [developer mode](#developer-mode), or use the tool `use_saved_chapters`, and let the autopilot listen to the computer or the microphone: bass, middle and treble still come from the sound. The bar of developer mode says what it does just now, and the debug view says "rekordbox" beside the tempo and names the next chapter. When the song pauses, the ear leads again.

- **Which song, and where in it,** comes from Spotify's app, as for the lyrics. If both are on, it is asked only once. Windows knows no number for a song, so it cannot be found there.
- **The files** are found by that number. `SavedSongs` looks through rekordbox's folder on a thread of its own, once at first and again when a song is missing. It only reads, and rekordbox may be open. Its database, which is encrypted, is not touched. `tools/rekordbox/song.ts` reads the files, the same code as for the page.
- A song needs beats and phrases. In rekordbox, choose Phrase in the settings of the analysis, and analyse the song.
- Spotify sometimes has the same song under several numbers. Then rekordbox may know another one than the one that plays, and the bar says that it has not analysed this song.
- How much later the sound is heard than Spotify says has not been measured. Loudspeakers over Bluetooth are later in any case.

`app.test.ts` and `live.test.ts` check it with files that are made up. The names of real songs never belong into this repo.

## Lyrics in the sky

The words of the song that Spotify plays on this computer burn in the sky, word by word, while they are sung. **For testing at home, not for shows and not in a released version**: the words of songs belong to somebody, and the app has no license to show them. `AStageLyrics::IsHere()` looks at the version: one that is only a number, such as 0.2.0, has nothing of this.

Turn it on with "Lyrics from Spotify in the sky" in [developer mode](#developer-mode), or with the tool `burn_lyrics`. The first time, macOS asks whether Stage Simulator may control Spotify. It only asks Spotify for the song and the second of the song, and never starts, stops or skips anything. The bar of developer mode says what it does just now. If a song's words come too early or too late, press Control and comma or Control and full stop: the app remembers that for this song. Loudspeakers over Bluetooth are a reason too, because their sound comes later.

- **The song** comes from Spotify's app itself, about once a second, without an account. On a Mac, `Mac/NowPlaying.mm` asks it as a script would. On Windows, `Windows/NowPlaying.cpp` reads the media controls of the system, which know no number for a song and hear of a jump a little later. If Spotify plays on a phone or a loudspeaker, whether its app here still knows the place has not been tried.
- **The words** come from [lrclib.net](https://lrclib.net), a free collection of lyrics with the time of each line and, for many well-known songs, of each word. Only while the switch is on, the app sends it the title and the artist of the song that plays. It takes the version that is as long as the song, within 10 seconds, and by the same artist if there is one, and rather one that knows the words. `Lyrics.h` reads both kinds of file, .lrc and [Lyricsfile](https://github.com/tranxuanthang/lyricsfile). The words stay in memory until the app closes, and nothing of them is written down. Many songs are missing, or have words without times.
- **The letters** are drawn as from a hand, with the font [Sriracha](https://github.com/google/fonts/tree/main/ofl/sriracha), which knows Latin and Thai. If it lacks a letter of a line, as in Japanese, the bold font of the system draws that line. `WordPicture.h` makes a picture out of them that says how far each spot is from the next letter, as for the four symbols, so `Shaders/Fire.ush` can burn both. That takes about a tenth of a second, beside the picture, while other lines still burn.
- **When a word burns:** the picture also says for each spot when it is written, as if a hand moved a burning pen through the word while it is sung. `Writing.h` finds the strokes in the picture of the letters: it thins them to a line and follows it. It knows no order of strokes from school, only habits, such as from the top and the left, and marks after their letter. Where only the lines have times, **the time of a word is a guess**: the words share the time until the next line, as fast as people usually sing. Compared with 22 English songs that have both, half of the guessed words are within a quarter of a second, and one in ten is off by almost a second, where somebody holds a word or pauses. The bar of developer mode says which of the two it is, and `get_status` as `wordsHaveTimes`. In Thai, a "word" of these files is often a whole phrase, and the pen moves evenly through it.
- Lines burn in two places in turn, one above the other. A line stays while its last words are sung and goes out once the next one has begun, so that both can be read. Each hangs where the camera looked when it began. The symbols go out while somebody sings and come back in long breaks.
- Whatever stands in front of the sky hides the words. From under the tent they cannot be seen, as in the views Crowd, Logo and Under the star, and in DJ view only their ends. The view Burning sky shows them whole.

`app.test.ts` checks how lyrics are read, when each line and each word burns, and how letters are drawn, and `fire.test.ts` how they catch fire one after another and go out. Real lyrics never belong into this repo, its tests or its pictures.

## One shader for all LEDs

On unless you turn it off: Control and L in the app, or `STAGE_SET=stage.LedShader=0 ./app.sh test`. With Control and R the app says which of the two is on.

Unreal draws one step over the picture for each light. With the shader, the 146 lights that throw no shadow are one step together. The six that throw one stay Unreal's.

- `LedGrid.cpp` notes once which lights reach which cubic metre of the stage, because the lights never move. So the shader asks about 26 lights for a point on a surface instead of 146 (counted in the front view, where 19 of them reach it).
- `LedLight.cpp` starts the shader through Unreal's official hook right after all surfaces are drawn, and sends it the colours of every frame. The engine is not changed.
- `Shaders/LedLight.ush` has the light itself: reach and falloff are those of Unreal's own point lights, as in the shaders of 5.9.0, and the reflection is close to theirs.
- `HideLights.cpp` keeps Unreal from drawing the same 146 lights again. Unreal still knows them, so bounced light and haze stay. This is the only part that needs the inside of Unreal's renderer, so look here first if a new version of Unreal breaks something. If the lights are ever left on, the stage is twice as bright.
- If Unreal keeps its surfaces in another way than expected (Substrate's adaptive GBuffer), the shader does nothing and Unreal's lights stay. `./app.sh test` says so in its result.

`app.test.ts` runs the shader on the processor, without Unreal: a lamp gives as much light as it should, a surface never gives back more than it gets, and the grid gives the same light as asking all 146 lights.

Measured on 25 December 2026 like the numbers under Speed, over the nine views:

| Frames a second | Unreal's own lights | One shader |
| --- | --- | --- |
| Packaged app | 52 to 84 | 96 to 123 |
| `./app.sh run` | 67 to 94 | 99 to 123 |

Two runs of each in turn for the packaged app, one for `./app.sh run`. The view Logo fell to 65 in one of the two runs with the shader and had 105 in the other. The display has 120 Hz, which may be what limits the fastest views. In still pictures the brightness of each view differs by less than 1%, and bounced light and haze are still there. Unreal left out 62 to 146 of its steps, depending on how many lights a view sees. Not checked yet: flicker while the camera moves, and a show from MadMapper itself. Further lights should cost the shader less than they cost Unreal, because they add no steps; that is not measured.
