// What an event can add to the page: something that moves in the scene, a button, a joke.
import type { Cue, Letters, Sky, Stage, View } from '@stage/core'
import type { Quality, StageScene } from '@stage/renderer'
import type { Scene, Texture } from 'three'

export interface Page {
  scene: StageScene;
  sky: Sky;
  /** Finds a part of the page by its id. `corner`, at the top right of the picture, is free for extras. */
  $(id: string): any;
  css(text: string): void;
  /** Adds a play button beside Play demo. Gives back a function that says whether it is playing. */
  playButton(id: string, label: string, press: () => void): (on: boolean) => void;
  /** Adds a joke to Fun, at the top of the tab Scene. It never runs together with a theme or another joke. about: what it does, in a sentence without a full stop. press: starts it, or ends it while it runs. Gives back a function that says whether it is running. */
  fun(name: string, letters: Letters, about: string, press: () => void): (on: boolean) => void;
  /** Fills an element with buttons of which one is chosen, and starts with the first. Gives back a function that marks another one as chosen. */
  chips(id: string, names: string[], pick: (name: string) => void): (name: string) => void;
  /** The edges of the picture, in the units of the pointer events that the picture gets, also when it is turned on its side. */
  box(): DOMRect;
  /** Goes to a view that is not in the list of views. */
  look(view: View): void;
  stopDemo(): void;
  /** On a small screen, closes the panel so that the picture is free. */
  closePanel(): void;
  /** Adds a part to the Lights panel that opens and closes. by: "demo", "live" or both, if one of them may take it over. Gives back the place for its controls, and a function that says beside the title how it is set. The element `quick` of that panel is always in sight; it is for things to play. */
  group(id: string, title: string, by?: string): { box: HTMLElement; say(text: string): void };
  /** Adds a group to Setup > Show and hide, for something that the extra draws. For each name a function that shows it or hides it: it is called at once if somebody had hidden it before. */
  canHide(group: string, parts: Record<string, (shown: boolean) => void>): void;
  /** Someone asked their device for less motion. */
  calm: boolean;
}
export interface Extra {
  /** Anything else, for the browser's console and tests. */
  [name: string]: unknown;
  /** Rows for the help: a key and what it does. The digits are free for a stage without `viewKeys`. */
  keys?: [string, string][];
  /** The stage has been built, or built again with other sizes. */
  built?(stage: Stage): void;
  /** Before each frame. While the demo is paused, no time passes: dt is 0. */
  update?(dt: number): void;
  /** Moves the camera and returns true, or leaves it alone. */
  camera?(dt: number): boolean;
  /** After the camera has moved, just before the picture is drawn. */
  shake?(now: number): void;
  demoStarts?(): void;
  /** The demo comes to its next part. Gives back a few words about what it adds to the program, if anything. */
  demoCue?(cue: Cue): string | undefined;
  demoEnds?(): void;
  /** Someone took over the camera or chose a view. A tap on the picture does not count. */
  cameraTaken?(): void;
  /** Live light data has taken over the LEDs, or has ended. Only what the data describes should shine meanwhile. */
  live?(on: boolean): void;
  /** The stage wears another theme, by its name in the `themes` of show.ts. Called once at the start if the stage has any. */
  theme?(name: string): void;
  /** Another setting under Setup, Graphics: how much there may be to draw. */
  quality?(quality: Quality): void;
}
/** Called twice: first add things to the scene, then join the page. */
export type MakeExtra = (scene: Scene, noise: { value: Texture }) => (page: Page) => Extra
