# Where the web page and the Unreal app differ

The Why Not stage exists twice: as the [web page](../README.md#the-page), which opens anywhere, and as the [Unreal app](../tools/unreal/StageApp/README.md), which looks better and is made for working with MadMapper.

**The rule: whatever is not in this document works the same in both.** The same things to do, the same words, the same keys, the same numbers. A difference that is not listed here is a mistake: repair it, or add it here with its reason.

- A pull request that adds or changes something people can see or do brings it to both. If it cannot, it adds a line here.
- When a difference is gone, its line goes too.
- Code that both can use belongs into `packages/`, so that it exists once. Where the app needs its own copy in C++, a test compares the two.

This is about Why Not. The prayer grove is only on the page.

## It cannot be the same

The browser or Unreal does not allow it.

| What | Web page | Unreal app | Why |
| --- | --- | --- | --- |
| Light data over Art-Net and sACN | Needs `pnpm bridge` on the same computer, and a switch under Fixtures | Listens by itself, always | A page may not listen to the network |
| Listening to this computer's sound | Chrome or Edge only. Asks in a sharing window every time | Listens directly. Needs Windows or macOS 14.2, and a Mac asks once | A page may not listen by itself |
| Keys with Control | None. The browser needs them | R speed, G log of slow frames, K agents, L one shader for all LEDs | Control and R loads a page again, for example |
| Full screen | Some phones refuse it. The picture then fills the page | Always | The browser decides |
| Sky, light and shadow | Drawn with three.js. LEDs get dimmer by day | Drawn with Unreal, with light that bounces. LEDs stay the same, sun and sky are stronger instead | Two engines. Tests compare the parts that both draw from the same rules |

## It is meant to be different

Each of the two has its own job.

| What | Web page | Unreal app | Why |
| --- | --- | --- | --- |
| Agents (MCP) | No | [Yes](../tools/unreal/StageApp/README.md#agents), for every feature | The app is where agents test and prepare shows |
| New versions | Always the newest that was published | Asks GitHub and can replace itself | A page needs no update |
| Phones and fingers | Yes | No | The app runs on Mac and Windows |
| Saving the light list, 3D model and mapping files | Setup > Files | No | Anyone with the link can get them from the page |
| Quality of the picture | Setup > Graphics, and by itself while frames are slow | Fixed settings, and `engine_setting` for agents | The page has to run on weak devices too |
| Help when it opens | Closed. H or the question mark opens it | Open | The page should show the stage first |
| Buttons | Tabs and panels beside or below the picture | Buttons on the picture that go away while the mouse rests | A page has to fit on a phone |
| Playing a music file | Yes | No | The app hears whatever player runs |
| Test beat | You hear it | Silent | It is there to try the app without any sound |
| Debug view in a small window | Leaves out the list of events | Shows everything | A phone has no room for it |

## It differs today, and nobody has decided that it should

Whoever takes one of these up brings it to the other side, or moves it to a list above with a reason.

| What | Web page | Unreal app |
| --- | --- | --- |
| Cats and bunnies | No | Yes, with a slider under Time of day |
| Burning symbols in the sky, burning heart, their two views | No | Yes, with the button Fire |
| Light on people's clothes from their own LEDs | No | Yes |
| Fixtures: search a light, tap it, show it alone, run a pixel along it | Yes | Only for agents, in part (`find_lights`, `set_light_colours`) |
| Setup: change sizes, show and hide parts | Yes | No |
| Favourites, pictures on the views and light programs | Yes | Names only |
| What is remembered | Last view and program, sizes, graphics, flash limit, plan corrections, measurements | Window or full screen, plan corrections, measurements |
| Hour when it opens | 18:33 | 23:00 |
| Light programs at the start | One, until somebody picks another | All in turn, every 24 seconds |
| Less motion, if the computer asks for it | The camera does not fly, lights stand still at first, one flash a second at most | No difference |
| Clouds | Go at the speed of the light programs | Go at their own speed |
| Glow round the laser in the haze | Yes | No |
| Opening the plan (G) | From above | In 3D, from where you stand, and back to where you have turned it |
| Meter for the sound that arrives | Under the sources | Only in the debug view |

## On its way

- **Ableton Link** is being built for both, with the same button and words. The app can read the network itself. A page cannot, so `pnpm dev` is to read it for the page: Link will not work on a published page.
