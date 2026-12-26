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
| Ableton Link | Only on a page that `pnpm dev` runs, which reads the network for it. Not on a published page | Reads it itself, always | A page may not listen to the network |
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

Each has a proposal, written on 27 December 2026. **None of them is decided.** The work is a guess: small is a few lines, medium is a pull request of its own, large is several.

Once a proposal is accepted, whoever takes it up brings it to the other side and removes the line, or moves it to a list above with a reason.

| | What | Web page | Unreal app | Proposal | Work |
| --- | --- | --- | --- | --- | --- |
| 1 | Cats and bunnies | No | Yes, with a slider under Time of day | **Bring to the page**, with the same slider. Fewer of them on weak devices. Their shapes are TypeScript already, their movement has to be translated from C++ | Large |
| 2 | Burning symbols in the sky, burning heart, their two views | No | Yes, with the button Fire | **Bring to the page**, with the same button and views. The shapes are TypeScript already, the flames need a lighter version for phones | Large |
| 3 | Light on people's clothes from their own LEDs | No | Yes | **Bring to the page.** People away from the stage are black there at night | Small |
| 4 | Fixtures: search a light, tap it, show it alone, run a pixel along it | Yes | Only for agents, in part (`find_lights`, `set_light_colours`) | **Bring to the app.** It helps most where MadMapper is connected: which light is this, and does its data arrive? | Large |
| 5 | Setup: change sizes, show and hide parts | Yes | No | **Split it.** Show and hide parts comes to the app. Changing sizes stays on the page, because the app's stage is built beforehand | Medium |
| 6 | Favourites, pictures on the views and light programs | Yes | Names only | **Split it.** Favourites come to the app. Pictures stay on the page, where people choose without knowing the names | Medium |
| 7 | What is remembered | Last view and program, sizes, graphics, flash limit, plan corrections, measurements | Window or full screen, plan corrections, measurements | **Bring to the app**: last view, program and flash limit. The rest belongs to one side only | Small |
| 8 | Hour when it opens | 18:33 | 23:00 | **18:33 in both.** The stage and its lights can both be seen then. Night is one click away | Small |
| 9 | Light programs at the start | One, until somebody picks another | All in turn, every 24 seconds | **One in both**, the last one used. "All in turn" becomes a choice on the page too | Small |
| 10 | Less motion, if the computer asks for it | The camera does not fly, lights stand still at first, one flash a second at most | No difference | **Bring to the app**, except that light data from MadMapper always plays as it arrives | Medium |
| 11 | Clouds | Go at the speed of the light programs | Go at their own speed | **As in the app.** Faster lights should not mean faster weather | Small |
| 12 | Glow round the laser in the haze | Yes | No | **Bring to the app**, if it costs no more than 2 frames a second on the Mac. If it does, list it as meant to be different | Medium |
| 13 | Opening the plan (G) | From above | In 3D, from where you stand, and back to where you have turned it | **As in the app.** You keep your bearings, and the keys 1 to 4 still lead to every drawing | Medium |
| 14 | Meter for the sound that arrives | Under the sources | Only in the debug view | **Bring to the app**, in the same place. It shows at once whether sound arrives | Small |

**Order proposed:** first the small ones (3, 7, 8, 9, 11, 14) in one pull request, then what visitors of the page see (2, 1), then what helps with the light show (4, 5), then the rest (13, 6, 10, 12).
