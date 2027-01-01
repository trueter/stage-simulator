# Where the web page and the Unreal app differ

The Why Not stage exists twice: as the [web page](../README.md#the-page), which opens anywhere, and as the [Unreal app](../tools/unreal/StageSimulator/README.md), which looks better and is made for working with MadMapper.

**The rule: whatever is not in this document works the same in both.** The same things to do, the same words, the same keys, the same numbers. A difference that is not listed here is a mistake: repair it, or add it here with its reason.

- A pull request that adds or changes something people can see or do brings it to both. If it cannot, it adds a line here.
- When a difference is gone, its line goes too.
- Code that both can use belongs into `packages/`, so that it exists once. Where the app needs its own copy in C++, a test compares the two.

This is about Why Not, and about the Playground and the prayer grove where they open from its button Fun.

## It cannot be the same

The browser or Unreal does not allow it.

| What | Web page | Unreal app | Why |
| --- | --- | --- | --- |
| Light data over Art-Net and sACN | Needs `pnpm bridge` on the same computer, and a switch in DMX | Listens by itself, always | A page may not listen to the network |
| Listening to this computer's sound | Chrome or Edge only. Asks in a sharing window every time | Listens directly. Needs Windows, macOS 14.2, or Linux with PulseAudio or PipeWire, and a Mac asks once | A page may not listen by itself |
| Ableton Link | Only on a page that `pnpm dev` runs, which reads the network for it. Not on a published page | Reads it itself, always | A page may not listen to the network |
| Keys of the three modes | Alt and 1, 2 or 3, on a Mac Option. Firefox on Linux may change its tab instead | Command and 1, 2 or 3, on Windows Control | Command or Control with a number changes the browser's tab |
| Other keys with Control | None. The browser needs them | D developer mode, and in it R speed, G log of slow frames, K agents, L one shader for all LEDs, comma and full stop the lyrics | Control and R loads a page again, for example |
| Tools in developer mode | Debug view, playing the opening, like the first time, this build | The same, and speed, log of slow frames, agents, one shader for all LEDs, lyrics, chapters from rekordbox | A browser has its own tools for speed, and the page has no agents and only one shader |
| Lyrics from Spotify in the sky | No | Yes, for testing at home: a switch in developer mode, with the keys Control and comma or full stop. Not in a released version, and not on Linux | A page cannot ask Spotify's app which song it plays |
| Full screen | Some phones refuse it. The picture then fills the page | Always | The browser decides |
| Escape in full screen, after Z has hidden everything | Leaves full screen too | Only brings it all back. The next Escape leaves full screen | The browser keeps Escape for itself |
| Sky, light and shadow | Drawn with three.js. LEDs get dimmer by day | Drawn with Unreal, with light that bounces. LEDs stay the same, sun and sky are stronger instead | Two engines. Tests compare the parts that both draw from the same rules |

## It is meant to be different

Each of the two has its own job.

| What | Web page | Unreal app | Why |
| --- | --- | --- | --- |
| Agents (MCP) | No | [Yes](../tools/unreal/StageSimulator/README.md#agents), for every feature | The app is where agents test and prepare shows |
| [Usage numbers](usage.md) | On, with a switch in the help. Only on the published page. Says how sharp the picture is set | Off until somebody says yes to a question, then the same switch. Only in a release. Says the version, the system and the graphics chip | The page keeps nothing on the device for it. An app that sends something by itself has to ask |
| New versions | Always the newest that was published | Asks GitHub and can replace itself | A page needs no update |
| Phones and fingers | Yes | No | The app runs on Mac, Windows and Linux |
| Saving the light list, 3D model and mapping files | Planning > Files | No | Anyone with the link can get them from the page |
| Quality of the picture | Scene > Graphics, and by itself while frames are slow | Fixed settings, and `engine_setting` for agents | The page has to run on weak devices too |
| Last card of the guide | Speaks of the help | Says also that the buttons fade while the mouse rests | On the page they do not fade |
| Buttons | The panel is beside or below the picture | The panel lies on the picture and goes away while the mouse rests | A page has to fit on a phone |
| What steers the demo flight | At the bottom, in place of the numbers of the views, beside Stop | Above Stop the demo at the bottom right, and the numbers stay | On the page there is no room for both |
| Stars for favourites | Under the mouse, on a touch screen always | Under the mouse | The app has no touch |
| Playing a music file | Yes. If rekordbox has analysed it, its saved beat and chapters lead the lights | No | The app hears whatever player runs. In a build for testing, on a Mac, it can ask Spotify which song that is, and [rekordbox's saved beat and chapters](../tools/unreal/StageSimulator/README.md#chapters-from-rekordbox) lead the lights there too. A page cannot ask Spotify's app |
| Changing the sizes of the stage | Planning > Sizes | No | The app's stage is built beforehand |
| Play and Grove under Fun | Always there | Only after the arrow keys up, up, down, down, left, left, right, right, until the app is closed. Neither help tells | Torsten, 1 January 2027: a surprise in the app |
| Playground and prayer grove: what is only on the page | Smoke rings, beams of the moving heads, how the flags are lit (a choice, and in the demo flight), and lamps that shine on the ground and up the trunks | Not there. The flags shine evenly, and all trees have one green | They are drawn by code that belongs to the page. The app would need its own copy of each for two stages that are there for fun |
| Playground and prayer grove: Planning | Sizes and files, as on their own pages | Only Stage and DMX | The app's measured drawing is made for Why Not |
| Pictures on the views and light programs | Yes | Names only | On the page people choose without knowing the names |
| Less motion: smaller points | The browser says whether the computer asks for it | The app asks the system itself, once at the start. On Linux only `-StageLessMotion` turns it on. Light data from MadMapper always plays as it arrives | Whoever works with MadMapper has to see what it sends |
| Test beat | You hear it | Silent | It is there to try the app without any sound |
| Fire: smaller points | The heart's lamp is painted onto its wood and the ground around it | A real lamp, which also lights whoever stands there | A lamp more would make every other material of the page slower |
| Cats, bunnies and coconuts: smaller points | Only a soft shadow under them, as under the people. Fewer of them where the graphics setting has fewer people | Sun and moon give them a shadow too | One more shadow for each would cost too much on weak devices |
| Thai theme: smaller points | The sea mirrors the lamps and the laser | The sea mirrors the lamps, but not the laser | The app draws the laser as light in the air, not as a lamp that the sea could ask |
| Fixtures: smaller points | The chosen light shines white itself | A white line over the picture marks it, and the panel says whether light data arrives for this light | In the app a light is made of materials that all lights share. Only the app sees each universe by itself |
| What else is remembered | Sizes and graphics, beside the last view, the last program, the flash limit, the theme, plan corrections and measurements | Window or full screen, beside the same | Each keeps what only it has |
| Debug view in a small window | Leaves out the list of events | Shows everything | A phone has no room for it |

## It differs today, and will be the same

Nothing at the moment. On 27 December 2026 the project lead agreed to a proposal for each of the 14 differences that were left then, and they are built. What was split stands in the lists above.

One of them was tied to a condition: the glow of the haze round the laser may cost the app no more than 2 frames a second on the Mac. Measured on 27 December 2026 on a Mac with an M1 Max, at 1600 x 900, in six runs with the glow on and off in turn: 89.6 frames a second with it and 89.9 without it in the view Crowd, 93.6 and 93.7 outside. Over all nine views no difference can be seen, but the runs scatter by about 2 frames, so a cost just under or at 2 is unlikely, not ruled out. The glow stays. To measure again: `STAGE_SIGNAL=none STAGE_TRY="stage.LaserGlow=0" ./app.sh compare`, without the test signal, because the laser is dark while light data arrives.
