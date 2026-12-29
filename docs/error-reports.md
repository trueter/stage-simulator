# What an error report says

The published web page and the released app can report errors, so that we can repair them. Both only do it after you have said yes. This page says all that is sent. The code: [the page](../packages/viewer/src/reports.ts), [the app](../tools/unreal/StageSimulator/Source/StageSimulator/StageReports.cpp).

A report is sent when the app crashes, or when something in the app or on the page fails, such as a stage that does not open. Each error goes once, and a visit of the page sends five at most. It says:

| What | Example |
| --- | --- |
| What failed, and where in the code | "The stage could not be read", with the files and lines of our code |
| Page or app, and its version | App 0.2.0. The app also says when it was updated since the last start |
| What it showed | Which stage, mode and theme, who runs the lights, and whether light data arrives as sACN or Art-Net. Not the light data itself |
| How fast the picture was | One of four steps, such as "20 to 40" frames a second |
| What kind of computer | **Page**: system and browser with its main number, and who makes the graphics chip, such as "NVIDIA". **App**: Mac or Windows with its version, the processor, the graphics chip with its driver and memory, the memory, and the size of the window |
| The last steps in the app | "mode: DMX", "theme: Thai", with their times |
| Whether an agent could control the app | Yes or no |

**When the app crashes**, a small part of its memory goes with the report on Windows: what the program was just working on. Nobody can promise that it has nothing personal in it, such as the name of a folder with your name. Sentry uses it to find the line that failed and then deletes it. On a Mac only the list of the code that ran is sent.

**Never sent on purpose:** names, a number for you or your computer, language, time zone, songs, what you type, light data, sizes and corrections, your files, the app's log, pictures of the screen, and where you click. Folders and addresses in your network are taken out of the words of an error.

## Who gets it

[Sentry](https://sentry.io/privacy/), on its servers in the EU, in Germany. As with every message over the internet, your internet address arrives with it. We set Sentry not to keep it. Sentry deletes reports after 30 days.

## Turn it on or off

- **Web page**: help (H, or the question mark), "Report errors of this page". It is off at first, and Sentry's code is not even loaded. The page remembers your answer on this device.
- **App**: it asks once, together with [usage numbers](usage.md), and you can say yes to one and no to the other. "Send error reports" at the bottom of the help (H) changes it. After a crash on a Mac, the report goes out at the next start.

A page or an app that you build yourself from this code reports nothing.

Questions: [open an issue](https://github.com/trueter/stage-simulator/issues).
