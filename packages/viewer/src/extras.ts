// What an event can add to the page: something that moves in the scene, a button, a joke.
import type { Stage, View } from '@stage/core';
import type { StageScene } from '@stage/renderer';
import type { Scene, Texture } from 'three';

export interface Page {
  scene: StageScene;
  /** Finds a part of the page by its id. */
  $(id: string): any;
  css(text: string): void;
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
  /** Someone took over the camera or chose a view. */
  cameraTaken?(): void;
}
/** Called twice: first add things to the scene, then join the page. */
export type MakeExtra = (scene: Scene, noise: { value: Texture }) => (page: Page) => Extra;
