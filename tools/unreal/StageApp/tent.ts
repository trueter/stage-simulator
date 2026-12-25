// The video on the tent. What it shows comes from the light programs, with every frame (demos.ts).
// app.ts writes tentData to Content/Data/tent.json, and tentCloth for Scripts/ground.py.
import * as T from 'three';
import { TENT, TENT_RANGE } from '@stage/lights';
import { TENT_CLOTH, TENT_PAINT, TENT_VIDEO } from '@stage/renderer/tent-shader';
import { unrealCode } from './shader-code.ts';

export const tentData = () => ({ ...TENT, range: TENT_RANGE });

/** The cloth: the page's own code for the flowing colours, the colour of the paint, and how much of the sun comes through. */
export const tentCloth = () => ({ video: unrealCode(TENT_VIDEO), paint: new T.Color(TENT_PAINT).toArray().map(v => +v.toFixed(5)), sun: TENT_CLOTH });
