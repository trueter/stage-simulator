// The page's own parts, in plain HTML: the same frame for every stage. The viewer fills in the buttons and hides what a stage does not have.
// Round the picture: title and clock at the top left, a free corner at the top right, full screen at the bottom left, play buttons at the bottom right. Extras add to the corner and the play buttons.
import { wordsOf } from '@stage/core'
import { CHASE, LASER_RANGES, LIGHT_RANGES, TEMPO, TENT_RANGE } from '@stage/lights'
import type { EventDefinition, StageDefinition, Words } from '@stage/core'

export const esc = (s: unknown) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** The parts as they are while the stage loads. index.html has them already, so that they show before any script arrives. poster: a picture of the stage to look at until then. */
export const page = ({ title, site }: EventDefinition, def: StageDefinition, poster = '') => frame(title, def, wordsOf(def), site.opens ?? 18.55, poster)
const icon = (paths: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`
/** A slider with its value beside it. unit: % or ×, or nothing for a number that the viewer writes itself. by: what may take it over, the demo or live light data. */
const slider = (label: string, id: string, max: number, step: number, value: number, { unit = '', min = 0, wrap = '', by = '' } = {}) => `<label class="sl"${wrap && ` id="${wrap}"`}${by && ` data-by="${by}"`}>${label} <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"${unit && ` data-unit="${unit}"`}${by && ' aria-describedby="over"'}><output for="${id}"></output></label>`
const lightSlider = (label: string, id: string, what: keyof typeof LIGHT_RANGES, more: { unit: string; by?: string }) => { const { min, max, step, opens } = LIGHT_RANGES[what]; return slider(label, id, max, step, opens, { min, ...more }) }
const laserSlider = (label: string, what: keyof typeof LASER_RANGES, value: number) => { const { min, max, step } = LASER_RANGES[what]; return slider(label, 'l-' + what, max, step, value, { min }) }
const tab = (id: string, name: string, paths: string, gone = false) => `<button inert aria-controls="${id}"${gone ? ' hidden' : ''}>${icon(paths)}${name}</button>`

const frame = (title: string, def: StageDefinition, words: Words, opens: number, poster: string) => `<main id="view"><canvas id="c"></canvas><div id="poster">${poster}</div>
<header><h1>${esc(title)}</h1><nav id="stages" aria-label="Stages"></nav><div id="now"><span id="clock"></span> <span id="part"></span> <span id="scene"></span></div><div id="pills"></div></header>
<div id="corner"></div><div id="hears" hidden aria-label="Debug view: what the lights hear and do"></div>
<button id="still" hidden><b>Scene paused to save resources</b><span>Press P to go on</span></button><div id="help" hidden role="region" aria-label="Keys and mouse"><h2>Look around the stage</h2><dl></dl></div>
<div id="wait" role="status"><span id="doing">Loading the stage…</span><div id="bar"><i></i></div></div>
<button id="fold" inert aria-expanded="true" aria-label="Hide the panel">${icon('<path d="m9 5 7 7-7 7"/>')}</button>
<div id="low"><div id="tag" hidden></div><button id="full" inert aria-label="Full screen" aria-pressed="false"><svg viewBox="0 0 24 24"><path class="out" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path class="in" d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg></button><button id="keys" inert aria-label="Help: keys and mouse" title="Help (H)" aria-expanded="false" aria-controls="help">?</button>
<div id="transport" role="group" aria-label="Demo" hidden><button id="d-prev" aria-label="Previous part" title="Previous part">${icon('<path d="M7 6v12M18 6l-8 6 8 6z"/>')}</button><button id="d-pause" aria-label="Pause" title="Pause">${icon('<path class="out" d="M9 6v12M15 6v12"/><path class="in" d="M8 5.500 18 12 8 18.500z"/>')}</button><button id="d-next" aria-label="Next part" title="Next part">${icon('<path d="M17 6v12M6 6l8 6-8 6z"/>')}</button></div>
<div id="seekwrap" hidden><input type="range" id="seek" min="0" step=".1" value="0" aria-label="Place in the demo"></div>
<button id="follow" aria-pressed="true" title="Follow camera" hidden>${icon('<path d="M3 8h9v8H3zM12 11l5-3v8l-5-3M20 9v6"/>')}<span>Follow camera</span></button><div id="plays"></div></div></main>
<div id="grab" inert><button id="more" aria-expanded="false" aria-label="Show more of the panel"><i></i></button><button id="shut" aria-label="Close the panel">${icon('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div>
<section id="p-time" inert><div><input type="range" id="hour" min="12" max="36" step=".05" value="${opens < 12 ? opens + 24 : opens}" aria-label="Time of day"><div id="scale"><span>12:00</span><span>18:00</span><span>0:00</span><span>6:00</span><span>12:00</span></div></div><div class="chips" id="times"></div>${slider('Clouds', 'clouds', 1, .01, .55, { unit: '%' })}${slider('Haze', 'haze', 1, .05, .4, { unit: '%' })}${slider('People', 'folk', 1, .05, 1, { unit: '%', wrap: 'l-folk' })}</section>
<section id="p-light" inert hidden><div id="main">${lightSlider('Brightness', 'master', 'bright', { unit: '%', by: 'live' })}${lightSlider('Speed', 'speed', 'speed', { unit: '×', by: 'demo live' })}<div id="quick"></div></div>
<h2>Programs</h2><p id="over" role="status" hidden></p><div class="cards three" id="programs" data-by="demo live"></div>${slider('Tent video', 'proj', TENT_RANGE.max, TENT_RANGE.step, 1, { min: TENT_RANGE.min, unit: '%', wrap: 'l-proj', by: 'live' })}
<div id="parts"><details id="wire" data-by="demo live"><summary>Patterns along the wire<small id="wire-is"></small></summary><div class="chips" id="target"></div><div class="chips" id="flowers"></div>
${lightSlider('Speed', 'f-speed', 'wires', { unit: '×' })}${lightSlider('In turn', 'f-spread', 'turn', { unit: '%' })}</details>
<details id="sign" data-by="demo live"><summary>${esc(words.sign)}<small id="sign-is"></small></summary><div class="chips" id="s-part"></div><div class="chips" id="s-fx"></div><div class="chips" id="s-dir"></div>
${lightSlider('Speed', 's-speed', 'sign', { unit: '×' })}</details>
<details id="flash" data-by="live"><summary>Flash limit<small id="flash-is"></small></summary><div class="chips" id="flashes"></div><p>No part of the stage flashes more often than this, whatever a program does. Flashes that come faster can cause seizures. The laser, the fires and live light data are not limited.</p></details></div></section>
<section id="p-live" inert hidden><button id="v-on" aria-pressed="false">Play live</button>
<h2>Listen to music</h2><div class="chips" id="v-sources"><button data-from="computer" aria-pressed="false">This computer</button><button data-from="mic" aria-pressed="false">Microphone</button><button data-from="file" aria-pressed="false">Music file</button><button data-from="test" aria-pressed="false">Test beat</button></div><input type="file" id="v-file" accept="audio/*,.aif,.aiff" hidden><div id="v-meter" aria-hidden="true"><i></i></div><p id="v-hears" role="status"></p><div id="v-song" role="group" aria-label="Chapters of the song" hidden></div><button id="v-link" aria-pressed="false">Ableton Link</button><p id="v-link-is" role="status"></p><div class="two"><label class="sw"><input type="checkbox" id="v-follow" checked> The music picks the level</label><label class="sw"><input type="checkbox" id="v-debug"> Debug view <kbd>X</kbd></label></div>
<div id="v-tempo"><button id="v-tap" aria-keyshortcuts="j"><b>Tap <kbd>J</kbd></b><span id="v-dots" aria-hidden="true"></span></button><label><input type="number" id="v-bpm" min="${TEMPO.min}" max="${TEMPO.max}" step="any" inputmode="decimal"> beats a minute</label><button id="v-half" aria-label="Half as fast">÷2</button><button id="v-double" aria-label="Twice as fast">×2</button></div><p id="v-hint" role="status"></p>
<h2>Level</h2><div class="keys" id="v-levels"></div><div class="chips" id="v-looks"></div><h2>Colours</h2><div class="chips" id="v-moods"></div><label class="sw"><input type="checkbox" id="v-auto"> Change the look by itself</label>
<div class="keys" id="v-moves"></div><h2>Accents</h2><div class="keys" id="v-accents"></div><h2>Moments</h2><div class="keys" id="v-moments"></div></section>
<section id="p-laser" inert hidden><p id="over-laser" role="status" hidden></p><div class="two"><label class="sw"><input type="checkbox" id="l-on"> Laser on</label><label class="sw"><input type="checkbox" id="l-auto" checked> Let the demo and the live show run it</label></div>
<div class="chips" id="l-pattern"></div><div class="chips" id="l-color"></div>
${laserSlider('Beams', 'beams', 14)}${laserSlider('Spread', 'spread', 70)}${laserSlider('Up or down', 'tilt', -4)}${laserSlider('Rotation', 'turn', 0)}${laserSlider('Speed', 'speed', .5)}${laserSlider('Brightness', 'bright', .8)}</section>
<section id="p-view" inert hidden><div class="cards" id="views"></div><p>Drag to look around, pinch to zoom. Tap a light to see what it is.</p>
</section>
<section id="p-patch" inert hidden><div id="find"><input type="search" id="q" placeholder="Name, u12, ch 100 or 12.100" aria-label="Find a light by its name, universe or channel" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><output id="found" for="q"></output></div>
<div id="pick" hidden><div id="pk-top"><b id="pk-name"></b><button id="pk-prev" aria-label="Light before">${icon('<path d="m15 5-7 7 7 7"/>')}</button><button id="pk-next" aria-label="Light after">${icon('<path d="m9 5 7 7-7 7"/>')}</button><button id="pk-x" aria-label="Clear the selection">${icon('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div><dl id="pk-facts"></dl>
<div class="chips" id="pk-do"><button id="pk-one" aria-pressed="false">Only this light</button><button id="pk-group" aria-pressed="false"></button><button id="pk-chase" aria-pressed="false">Pixel chase</button><button id="pk-look">Look at it</button></div>
<div id="pk-run" hidden>${slider('Pixels', 'pk-pace', CHASE.max, 1, CHASE.usual, { min: CHASE.min, unit: ' a s' })}<p id="pk-at"></p></div></div>
<details id="livebox"><summary>Live light data<small id="live-is" role="status"></small></summary><label class="sw"><input type="checkbox" id="live-on"> Show what the bridge receives</label><p id="live-text"></p><label class="sl" id="live-where">Port <input type="number" id="live-port" min="1" max="65535" step="1" inputmode="numeric"></label><p>For Art-Net and sACN from MadMapper or a lighting desk. The page only listens. The laser and the tent video are not part of the light data and stay off meanwhile.</p></details>
<div id="rows"></div><p>What you check here changes only this page. Nothing is sent to a light.</p></section>
<section id="p-setup" inert hidden><div class="chips" id="setup"></div>
<div id="s-size"><div class="sizes" id="sizes"></div><button class="act" id="reset">Back to the original sizes</button></div>
<div id="s-show" hidden><div class="checks" id="groups"></div></div>
<div id="s-gfx" hidden><div class="chips" id="gfx"></div><p id="gfx-is"></p><p id="gfx-now"></p></div>
<div id="s-file" hidden><button class="act" id="save">Save all files (.zip)</button><p id="filenote">A 3D model, ${def.atlas ? 'the surfaces for projection with a texture guide, ' : ''}the light lines, a light list with suggested DMX addresses, and the position of every pixel. All use the sizes set on this page.</p></div></section>
<nav id="tabs">
${tab('p-time', 'Time', '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>')}
${tab('p-light', 'Lights', '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.8.8-1 1.500-1 2H9c0-.5-.2-1.200-1-2z"/>')}
${tab('p-live', 'Live', '<path d="M5 20v-5M10 20V10M15 20V6M20 20V3"/>', !def.show?.live)}
${tab('p-laser', 'Laser', '<circle cx="4.500" cy="12" r="1.800"/><path d="M8 11 21 5M8.500 12H21M8 13l13 6"/>', !def.laser)}
${tab('p-view', 'Views', '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>')}
${tab('p-patch', 'Fixtures', '<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7.500 12h.01M12 12h.01M16.500 12h.01M6 5h4M14 19h4"/>')}
${tab('p-setup', 'Setup', '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>')}
<a href="#plan"${def.drawing ? '' : ' hidden'}><svg viewBox="0 0 24 24"><path d="M3 21V3l18 18zM8 16v-3l3 3z"/></svg>Plan</a></nav>
<div id="plan"><div id="phead"><a href="#stage">‹ Show</a><nav id="psheets" aria-label="Drawings"></nav></div>
<div id="pdraw"><canvas id="pc"></canvas><svg id="ps" role="img" aria-label="Drawing of the stage with its measurements. Every number is also in the list."></svg><svg id="pml" aria-hidden="true"></svg><div id="ptip" hidden></div><div id="phint"></div><div id="pmore" hidden></div><div id="pscale"><div id="pbar"></div></div><div id="pzoom"><button id="pin" aria-label="Zoom in">+</button><button id="pout" aria-label="Zoom out">−</button><button id="pfit">Fit</button></div>
<div id="pm"><div id="pm-top"><button id="pm-help" aria-label="How to measure" aria-controls="pm-how">?</button><button id="pm-on" aria-pressed="false">Measure <kbd>M</kbd></button></div><div id="pm-how"><div id="pm-say" role="status"></div>
<div id="pm-snaps"><span><svg viewBox="0 0 16 16"><path d="M3 3h10v10H3z"/></svg>Corner</span><span><svg viewBox="0 0 16 16"><path d="M8 2l6 11H2z"/></svg>Middle</span><span><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.500"/></svg>End of a line</span><span><svg viewBox="0 0 16 16"><path d="M8 1v14M1 8h14"/></svg>Grid, finer as you zoom in</span></div>
<button id="pm-line" aria-pressed="false"><kbd>⇧ Shift</kbd><span id="pm-line-t">Straight line</span></button><button id="pm-free" aria-pressed="false"><kbd>Alt</kbd><span>Any point, no snapping</span></button>
<dl><dt><kbd>Esc</kbd></dt><dd>Start again</dd><dt><kbd>⌫</kbd></dt><dd>Remove the last one</dd><dt><kbd>Drag</kbd></dt><dd id="pm-drag">Move the drawing</dd></dl><button id="pm-clear" hidden></button></div></div>
<div id="pcard" hidden><div id="pc-t"></div><button id="pc-x">Close</button><div id="pc-v"></div><span id="pc-k" class="tagk"></span><p id="pc-w"></p><label>Real size <input id="pc-i" inputmode="decimal" autocomplete="off" placeholder="0.00"> m</label></div></div>
<div id="plist"></div>
<div id="pfoot"><b>${esc(title)}, stage</b><span>Metres, <span id="pdate"></span></span><span><svg><line x2="26" y1="5" y2="5" stroke="#1b2026"/></svg>From the plan</span><span class="est"><svg><line x2="26" y1="5" y2="5" stroke="#b23c0a" stroke-dasharray="5 3"/></svg>≈ Estimate, check before building</span><span class="clash">≠ Sources differ</span><span class="own" id="pm-own" hidden><svg><line x2="26" y1="5" y2="5" stroke="#0a55c4"/></svg>Measured by you in this drawing</span><textarea id="ptext" hidden aria-label="Your corrections"></textarea><button id="pcopy" hidden></button></div></div>`
