// What an event can add to the page: something that moves in the scene, a button, a joke.
import type { Cue, Sky, Stage, View } from '@stage/core';
import type { StageScene } from '@stage/renderer';
import type { Scene, Texture } from 'three';

export interface Page {
  scene: StageScene;
  sky: Sky;
  /** Finds a part of the page by its id. `corner`, at the top right of the picture, is free for extras. */
  $(id: string): any;
  css(text: string): void;
  /** Adds a play button beside Play demo. Gives back a function that says whether it is playing. */
  playButton(id: string, label: string, press: () => void): (on: boolean) => void;
  /** Fills an element with buttons of which one is chosen, and starts with the first. Gives back a function that marks another one as chosen. */
  chips(id: string, names: string[], pick: (name: string) => void): (name: string) => void;
  /** The edges of the picture, in the units of the pointer events that the picture gets, also when it is turned on its side. */
  box(): DOMRect;
  /** Goes to a view that is not in the list of views. */
  look(view: View): void;
  stopDemo(): void;
  /** On a small screen, closes the panel so that the picture is free. */
  closePanel(): void;
  /** Someone asked their device for less motion. */
  calm: boolean;
}
export interface Extra {
  /** Anything else, for the browser's console and tests. */
  [name: string]: unknown;
  /** The stage has been built, or built again with other sizes. */
  built?(stage: Stage): void;
  /** Before each frame. */
  update?(dt: number): void;
  /** Moves the camera and returns true, or leaves it alone. */
  camera?(dt: number): boolean;
  /** After the camera has moved, just before the picture is drawn. */
  shake?(now: number): void;
  demoStarts?(): void;
  /** The demo comes to its next part. Gives back a few words about what it adds to the program, if anything. */
  demoCue?(cue: Cue): string | undefined;
  demoEnds?(): void;
  /** Someone took over the camera or chose a view. */
  cameraTaken?(): void;
}
/** Called twice: first add things to the scene, then join the page. */
export type MakeExtra = (scene: Scene, noise: { value: Texture }) => (page: Page) => Extra;
