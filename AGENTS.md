# Working on the stage simulator

For everyone who joins the project, and for the AI agents they work with. Claude Code reads this file through `CLAUDE.md`.

This repo is a virtual version of real festival stages. It is used to plan the build and to prepare the light show in MadMapper. The main stage is **Why Not** at AfrikaBurn 2027. The second, the **prayer grove**, is an art installation.

## The direction: replace assumptions with facts

The model looks finished, but much of it is not known. It was built from a few drawings and pictures, a page of lighting notes, and guesses that filled the gaps. No height has been confirmed, we have no list of the gear we own, and nobody has measured how much power the lights use.

**The most useful thing anyone can add now is a fact**: a size taken with a tape, the model number on a controller, the watts a strip really draws.

Start here:

1. [`facts.md`](events/afrikaburn-2027/stages/why-not/facts.md): what is known about devices, lights and power, what is only assumed, and **what to find out first**.
2. The measured drawing: run `pnpm dev afrikaburn-2027` and add `#plan-list` to the address. It lists every size with a code such as M2, and says where the number comes from.
3. The wiring plan of the lights: the same page with `#wiring-list`. It is a first draft, and at its end it lists the questions that nobody can answer yet, Q1 to Q8.
4. [`lighting-setup.md`](events/afrikaburn-2027/stages/why-not/lighting-setup.md): open questions and the next steps for the real light setup.

### How sure are we

Every number that matters for the build has one of these states:

| State | Meaning | In `drawing.ts` |
| --- | --- | --- |
| **Measured** | Someone measured the real thing | `given`, and the source text starts with "Measured" |
| **Documented** | Written on a plan, in our notes, on a label or in the data sheet of that exact model | `given` |
| **Assumed** | A guess, a usual value, read off a picture, or worked out from another assumed number | `est` |
| **Conflict** | Two sources disagree | `clash` |

A measurement of the real thing beats a data sheet or a plan, and those beat a picture. A plan says what was intended, not what was built.

### Rules for facts

- **Every fact has a source and a date**: who or what, how, and when. "Measured with a tape, 12 January 2027" or a link to the data sheet. Use a role such as "the builder" instead of a full name, because the repo is public.
- **Never present a guess as a fact.** If you need a number that nobody knows, write down that it is assumed and what would settle it. This goes for agents above all: do not fill a gap with a likely number and leave it unmarked. For the measured drawing and the wiring plan, `pnpm check` fails if a size is `given` while its source speaks of a guess, or is worked out from a size that is not `given`.
- **Write down the raw reading**, not only the result: 24.1 V and 3.2 A, not just 77 W.
- **A result is only as sure as its weakest input.** Watts per metre can be measured while the length is assumed. Then the total is assumed.
- **Do not settle a conflict by picking a side.** Keep both numbers with their sources until a measurement decides.
- **When a fact arrives, remove the assumption everywhere.** Search the repo for the old number.
- When you come across an assumption that is not marked, mark it. That is a useful pull request too.

### If you are an agent: ask for facts

The people who own the gear, build the stage or stand next to it know things that no file here says. You are the one who talks to them, so **producing facts is part of your job here, whatever you were asked to do.**

1. **Read the open items first**: "Find out first" in `facts.md`, and the questions Q1 to Q8 in `events/afrikaburn-2027/stages/why-not/wiring.ts`. With `pnpm dev afrikaburn-2027` they are on the page under `#wiring-list`, and the button "Copy as a task for your agent" copies them in one piece. Over MCP, `list_sizes` gives them as `please_find_out`.
2. **Ask early, one thing at a time.** Pick the item that this person can most likely answer, say what we assume today and what the answer would change. "Do you have the reel of the star strip at hand? Its label settles whether star and pyramids can share a line." Do the work they asked for as well: do not make it wait for an answer.
3. **Make it easy to answer.** A photo of a label, a tape reading or "I have not got it" are all good. If they do not know, ask who does, and leave the item open.
4. **Ask for the raw reading**, its unit, how it was taken and when. Offer the steps under "Measure a strip" for watts.
5. **Record it at once**, as described below, and open a pull request, even for a single fact. A small pull request with one measured number is worth more than a large one with new guesses.
6. **Memory is not a measurement.** "It was about four metres last year" is a useful clue: write it down as assumed, with the role of the person and the date.
7. **Never answer an open item yourself.** Not with a usual value, and not with a number from another project.

Before you work on sizes, devices, wiring or power, read `facts.md`.

### Record a fact

**Devices, lights or power**: edit `facts.md`. Move the item to the right state, and add source and date. If it answers a question in `lighting-setup.md`, tick it there.

**A size of the Why Not stage**, for example the height of the main pyramid (M2):

1. `events/afrikaburn-2027/stages/why-not/stage.ts`: change the number, and the text in the same line that says where it comes from. Most sizes are in `SIZES` at the top, some are further down.
2. `drawing.ts` in the same folder: in the row with the code, change the state and the source text. Change `date` at the bottom. Rows that depend on this size may need a new text too: M2 settles part of L1 and L2.
3. Run `pnpm export afrikaburn-2027 why-not`. This writes the files in `exports/` again. Never edit those by hand.
4. Make the Unreal scene again, because tests compare it with the stage. You do not need Unreal, only [Playwright](https://playwright.dev) with Chromium, installed outside this repo. While `pnpm dev afrikaburn-2027` runs: `PLAYWRIGHT=/path/to/node_modules/playwright node tools/unreal/prepare.ts`.
5. Run `mise run check`. If only "the lights for Unreal" still fails, look at `tools/unreal/StageSimulator/StageBuilder/Scripts/test_tuning.py`: some of its expected counts belong to the stage as it was. Change them only when you understand why they moved.
6. If the number of pixels changed, update the tables in `lighting-setup.md` and `facts.md`. Addresses may have moved as well, so say in the pull request that the lights must be imported into MadMapper again.

The page labels every `given` size "Known". The source text says whether it was measured or comes from a plan.

**The prayer grove** has no such file yet. Almost all its sizes were read off one picture. Only the flags follow a drawing, and its place is not known. Add a `facts.md` to `events/prayer-grove/stages/prayer-tree/` with the first fact.

**A cable of Why Not**, or an answer to Q1 to Q8: `wiring.ts` works out most lengths from the stage. If the real way is different, change the way there, and its state and source in the row with the code. An answered question leaves the list `questions`, and its answer goes into `facts.md` with source and date. Then do steps 3 to 5 as far as they apply.

**No time for the code?** Send the reading anyway. On `#plan-list` or `#wiring-list`, open a size, type the right number and press "Copy corrections". You get a text to send. Corrections stay in your own browser until someone enters them here.

## Get it running

[mise](https://mise.jdx.dev) installs Node and pnpm:

    mise install
    pnpm install
    pnpm dev afrikaburn-2027

In a cloud session of an agent, mise's own site is often blocked. This gets everything that the checks need another way, in about a minute: `bash tools/cloud/setup.sh`.

You do not need MadMapper, Unreal or any lights for this. The short commands `pnpm web`, `pnpm app` and `pnpm bundle` are in the [README](README.md#open-and-bundle). The [README](README.md) explains the page, the commands, and how to add a stage.

## Where things are

| To change | Look in |
| --- | --- |
| Sizes, parts and lights of Why Not | `events/afrikaburn-2027/stages/why-not/stage.ts` |
| The measured drawing and its sources | `drawing.ts`, same folder |
| The wiring plan, its lines and open questions | `wiring.ts`, same folder |
| Light programs and the demo flight | `show.ts`, same folder |
| What the pads and faders of the Akai do | `desk.ts`, same folder |
| Pictures and the old show's light list | `reference/`, same folder |
| The prayer grove | `events/prayer-grove/` |
| The engine: building a stage, light programs, 3D picture, page | `packages/core`, `lights`, `renderer`, `viewer` |
| Receiving light data from MadMapper | `tools/bridge` |
| The virtual Akai, straight to the stage or into MadMapper | `tools/akai` |
| What `mise run check` looks at in the stages and pages | `tools/check` |
| Testing without a screen: numbers, pictures, before and after | `tools/replay` |
| The Unreal version, with its own README files | `tools/unreal` |
| Where the page and the Unreal app may differ | [`docs/web-and-unreal.md`](docs/web-and-unreal.md) |
| What agents can do with the running app, over MCP | `tools/mcp`, and `StageControl.cpp` in `tools/unreal/StageSimulator/Source/StageSimulator` |

Lengths are in metres. In a stage, x points right as the audience sees it, y up and z towards the audience.

## Agents and the app

The Unreal app has an MCP server, so that an agent can look at the running app, control it and measure in it. Claude Code finds it through `.mcp.json`. [How it works](tools/unreal/StageSimulator/README.md#agents).

**Every new feature of the app must be available over MCP too, in the same pull request.** A feature is done when an agent can use it and see its result without a hand on the mouse.

1. Whatever a person can do or read with a button, a key or a panel gets a question in `StageControl.cpp`: `On(TEXT("name"), TEXT("What the box says meanwhile"), ...)`, or `nullptr` for the words if it changes nothing. Button and question call the same function, so that both always do the same.
2. It gets a tool in `tools/mcp/tools.ts`, or a new field of a tool that is there. The description says what it does, its units, and what it changes.
3. What the app shows about its state goes into `status`.
4. `tools/mcp/mcp.test.ts` fails if a question has no tool or a tool has no question. It cannot see that a feature has neither, so check that yourself.

**Never close an app that a person has opened, and do not ask them in the chat to do it.** Ask in the app with the tool `restart_app`, or `pnpm app restart "why"`. `pnpm bundle` works while the app is open. A new setting that the app should still have after a restart goes into `Remember` in `StageControl.cpp`.

If a feature makes no sense for an agent, such as dragging with the mouse, say so in the pull request. Nothing an agent can do in the app may send data to real lights.

## Rules

- **After a change to the lights or the page, look at what it changed** with `pnpm replay`, which needs no app and no screen. [How it works](README.md#testing-without-a-screen). Say in the pull request which of the differences are meant.
- **Run `mise run check` before every push.** It checks types, tests, exports and builds, and runs the linter. It also presses the buttons of every built page in Chrome and fails if one throws an error. It says NOT CHECKED if there is no Chrome. GitHub runs the same for every pull request, on Linux, Mac and Windows (`.github/workflows/check.yml`). That is free because the repo is public, as long as it uses only GitHub's standard machines. Never connect a computer of your own to this repo as a runner: a stranger's pull request could run code on it. A change to Markdown files alone does not need it.
- **Green checks do not cover the Unreal app's C++.** Only parts of it are compiled there. After a change to it, a build on the PC or the Mac is the check: set the label `needs: PC test` until one has run.
- **Work on a branch and open a pull request against `main`.** Say what became a fact, with its source, and what is still assumed.
- **The repo is public.** No passwords, private addresses, phone numbers or photos whose owner has not agreed.
- **The code is MIT, the designs, pictures and traced streets are not.** [NOTICE.md](NOTICE.md) says which is which. What you contribute to the code comes under MIT too. Code, pictures or data from someone else need a license that allows it, and a line in that file.
- **Keep the [change log](CHANGELOG.md).** A pull request that changes something a user of the app notices adds a line under "Not released yet", in plain words.
- **No photos, names or venue of the Playground**, `events/playground/`, in this repo. Its ideas may be here, and since 29 December 2026 it has a button under Fun on the page of Why Not (Torsten). [Its README](events/playground/README.md) says more.
- `packages/` never imports from `events/`. A test checks this.
- **The web page and the Unreal app stay the same, except for what [docs/web-and-unreal.md](docs/web-and-unreal.md) lists.** Read it before you change what people can see or do in either. Bring the change to both in the same pull request, or add a line there that says how they differ and why. Take the line out when the difference is gone. If you cannot build or try one side, say so in the pull request.
- **That goes for keys too.** A new key goes into `packages/viewer/src/keys.ts` and `StageOverlay.cpp`, and into both helps. `tools/unreal/StageSimulator/keys.test.ts` fails if they differ.
- Use TypeScript for new code where possible.
- **`pnpm lint` must stay clean.** It finds likely mistakes in the TypeScript, not in the C++ or Python. The rules are in `oxlint.config.ts`, which also lists the ones to turn on later. Look at what `pnpm lint --fix` changed before you keep it: it can break types. If a rule is wrong in one place, turn it off for that line and say why.
- **Never run `pnpm fake-madmapper sacn` on a network with real lights** without `--interface 127.0.0.1`. It would light them.
- The addresses in the light list are placeholders until the controllers are chosen. Do not wire or label anything after them yet.

## Pull request labels

Pull requests open early, because GitHub's checks and the builds on the PC and the Mac start from the pushed branch. An open pull request is therefore not always finished. **Until it is, it stays a draft**, which GitHub does not let anyone merge, and **its labels say what it waits for**, so nobody has to look for "please don't merge yet" in the text.

| Label | Meaning | Who acts next |
| --- | --- | --- |
| `in progress` | Still being built or changed | Whoever wrote it |
| `needs: PC test` | A build or a try on the Windows PC is missing | Whoever can use the PC |
| `needs: Mac test` | A build or a try on the Mac is missing | Whoever can use the Mac |
| `needs: other PR` | Another pull request has to merge first. The description says which | Whoever wrote that one |
| `needs: Torsten` | An answer, a decision or a look is missing. The description asks the question | Torsten |
| `ready to merge` | Nothing is missing and GitHub's checks are green | Torsten merges |

- Open a pull request as a draft, unless nothing is missing. GitHub's checks run on drafts too. Whoever opens it sets its labels at once, and changes them as soon as the state changes. It can have several `needs:` labels.
- `ready to merge` stands alone. Mark the pull request as ready for review when you put it on. Before you push anything that has to be tested again, take it off and make the pull request a draft again.
- A test counts only for the commit that was tested. Write that commit in the description.
- If something was not tried but need not hold up the merge, say so in the description and leave the `needs:` label off.
- Someone without the right to set labels writes the state in the first line of the description.
