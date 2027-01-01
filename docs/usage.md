# What is counted

The published web page and the released app can count how they are used, so that we know what is worth working on. This page says all of it. The code: [the page](../packages/viewer/src/usage.ts), [the app](../tools/unreal/StageSimulator/Source/StageSimulator/StageUsage.cpp).

| When | What is sent |
| --- | --- |
| The stage has opened | How many seconds that took (in the app only for the first stage), and which mode, theme and kind of light it opened with |
| You open a mode for the first time since the stage opened | Its name: Stage, Planning or DMX |
| Something else runs the lights for the first time | Live, Autopilot, Demo or MadMapper |
| You choose a theme for the first time | Its name, such as Thai |
| You start the demo flight for the first time | Only that |
| Once, after the picture has moved for a while | Frames a second, and how many in a hundred were slow. The page adds its graphics setting, the app the size of the picture in megapixels |

Each of these says also whether it comes from the page or the app, its version, which stage it is, and the time. With that goes the kind of computer, so that we know what has to work and why something is slow:

- **Web page**: system and browser with its main number, such as "Mac" and "Safari 26". Your browser tells this to every website. The page does not look up your screen, graphics chip or memory.
- **App**: Mac, Windows or Linux with its main number, such as "Windows" and "11". When the stage has opened, and with the frames, also the graphics chip and what draws with it, such as "Apple M4 Pro" and "Metal", and the memory as the nearest usual size, such as 16 GB.

**Never sent:** names, a number for you or your computer, language, time zone, songs, what you type, light data, sizes and corrections, your files, pictures or recordings of the screen, where you click, and the page you came from.

## Who gets it

[PostHog](https://posthog.com/privacy), on its servers in the EU. We use its [cookieless mode](https://posthog.com/docs/privacy/cookieless-tracking): to count people and not visits, PostHog makes a number out of the internet address, the kind of browser or app, and the day. By its description it does not keep the address, and the number cannot be made again the next day. So nobody is known again tomorrow. Nothing is stored on your device for it, except your answer to the switch.

PostHog keeps the numbers for [one year](https://posthog.com/docs/data/events-retention) and then deletes them. That is fixed on its free plan, which we use.

## Turn it off

- **Web page**: help (H, or the question mark), "Count how this page is used". It is on at first. If your browser sends Do Not Track or Global Privacy Control, it is off at first.
- **App**: it asks once, and sends nothing until you say yes. "Send usage numbers" at the bottom of the help (H) changes it.

A page or an app that you build yourself from this code counts nothing.

## Who is responsible

Laniakea Ventures, torsten@laniakea-ventures.de. Write there with questions about your data, or if you object to the counting. You can also complain to a data protection authority.

The app counts because you agreed to it, and you can take that back at any time. The page counts because we have an interest in knowing what is worth working on, and you can turn it off.

Anything else: [open an issue](https://github.com/trueter/stage-simulator/issues).
