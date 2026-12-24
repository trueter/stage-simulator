// The page's own parts, in plain HTML: the same frame for every stage. The viewer fills in the buttons and hides what a stage does not have.
// Round the picture: title and clock at the top left, a free corner at the top right, full screen at the bottom left, play buttons at the bottom right. Extras add to the corner and the play buttons.
import type { EventDefinition, StageDefinition, Words } from '@stage/core';

export const esc = (s: unknown) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const wordsOf = (def: StageDefinition): Words => ({ spirals: 'Spirals', poles: 'Poles', both: 'Spirals and poles', sign: 'Round sign', signParts: ['Inside', 'Edge'], ...def.words });

/** The parts as they are while the stage loads. index.html has them already, so that they show before any script arrives. poster: a picture of the stage to look at until then. */
export const page = ({ title, site }: EventDefinition, def: StageDefinition, poster = '') => frame(title, def, wordsOf(def), site.opens ?? 18.55, poster);
const frame = (title: string, def: StageDefinition, words: Words, opens: number, poster: string) => `<main id="view"><canvas id="c"></canvas><div id="poster">${poster}</div>
<header><h1>${esc(title)}</h1><nav id="stages" aria-label="Stages"></nav><div id="now"><span id="clock"></span> <span id="part"></span> <span id="scene"></span></div></header>
<div id="corner"></div>
<div id="wait" role="status"><span id="doing">Loading the stage…</span><div id="bar"><i></i></div></div>
<div id="low"><div id="tag" hidden></div><button id="full" inert aria-label="Full screen" aria-pressed="false"><svg viewBox="0 0 24 24"><path class="out" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path class="in" d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg></button><div id="seekwrap" hidden><input type="range" id="seek" min="0" step=".1" value="0" aria-label="Place in the demo"></div><div id="plays"></div></div></main>
<section id="p-time" inert><div><input type="range" id="hour" min="12" max="36" step=".05" value="${opens < 12 ? opens + 24 : opens}" aria-label="Time of day"><div id="scale"><span>12:00</span><span>18:00</span><span>0:00</span><span>6:00</span><span>12:00</span></div></div><div class="chips" id="times"></div><label class="sl">Clouds <input type="range" id="clouds" min="0" max="1" step=".01" value=".55"></label><label class="sl">Haze <input type="range" id="haze" min="0" max="1" step=".05" value=".4"></label><label class="sl" id="l-folk">People <input type="range" id="folk" min="0" max="1" step=".05" value="1"></label></section>
<section id="p-light" inert hidden><div class="chips" id="programs"></div>
<div id="wire"><h2>Patterns along the wire</h2><div class="chips" id="target" style="margin-bottom:10px"></div><div class="chips" id="flowers"></div>
<label class="sl">Speed <input type="range" id="f-speed" min="0" max="3" step=".05" value="1"></label><label class="sl">In turn <input type="range" id="f-spread" min="0" max="1" step=".05" value=".5"></label></div>
<div id="sign"><h2>${esc(words.sign)}</h2><div class="chips" id="s-part" style="margin-bottom:10px"></div><div class="chips" id="s-fx" style="margin-bottom:10px"></div><div class="chips" id="s-dir"></div>
<label class="sl">Speed <input type="range" id="s-speed" min="0" max="3" step=".05" value="1"></label></div>
<h2>All lights</h2><label class="sl">Speed <input type="range" id="speed" min="0" max="2" step=".05" value="1"></label><label class="sl">Brightness <input type="range" id="master" min="0" max="1" step=".01" value="1"></label><label class="sl" id="l-proj">Tent video <input type="range" id="proj" min="0" max="1.5" step=".05" value="1"></label></section>
<section id="p-laser" inert hidden><div class="two"><label class="sw"><input type="checkbox" id="l-on"> Laser on</label><label class="sw"><input type="checkbox" id="l-auto" checked> Let the demo run it</label></div>
<div class="chips" id="l-pattern"></div><div class="chips" id="l-color" style="margin-top:10px"></div>
<label class="sl">Beams <input type="range" id="l-beams" min="1" max="40" step="1"><output id="o-beams"></output></label><label class="sl">Spread <input type="range" id="l-spread" min="5" max="150" step="1"><output id="o-spread"></output></label><label class="sl">Up or down <input type="range" id="l-tilt" min="-35" max="35" step="1"><output id="o-tilt"></output></label><label class="sl">Speed <input type="range" id="l-speed" min="0" max="3" step=".1"><output id="o-speed"></output></label><label class="sl">Brightness <input type="range" id="l-bright" min="0" max="1.5" step=".05"><output id="o-bright"></output></label></section>
<section id="p-view" inert hidden><div class="chips" id="views"></div><p>Drag to look around, pinch to zoom. Tap a light to see what it is.</p>
</section>
<section id="p-setup" inert hidden><div class="chips" id="setup"></div>
<div id="s-size"><div class="sizes" id="sizes"></div><button class="act" id="reset">Back to the original sizes</button></div>
<div id="s-show" hidden><div class="checks" id="groups"></div></div>
<div id="s-file" hidden><button class="act" id="save">Save all files (.zip)</button><p id="filenote">A 3D model, ${def.atlas ? 'the surfaces for projection with a texture guide, ' : ''}the light lines, a light list with suggested DMX addresses, and the position of every pixel. All use the sizes set on this page.</p></div></section>
<nav id="tabs">
<button inert aria-controls="p-time"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>Time</button>
<button inert aria-controls="p-light"><svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.8.8-1 1.500-1 2H9c0-.5-.2-1.200-1-2z"/></svg>Lights</button>
<button inert aria-controls="p-laser"${def.laser ? '' : ' hidden'}><svg viewBox="0 0 24 24"><circle cx="4.500" cy="12" r="1.800"/><path d="M8 11 21 5M8.500 12H21M8 13l13 6"/></svg>Laser</button>
<button inert aria-controls="p-view"><svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/></svg>Views</button>
<button inert aria-controls="p-setup"><svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>Setup</button>
<a href="#plan"${def.drawing ? '' : ' hidden'}><svg viewBox="0 0 24 24"><path d="M3 21V3l18 18zM8 16v-3l3 3z"/></svg>Plan</a></nav>
<div id="plan"><div id="phead"><a href="#stage">‹ Show</a><nav id="psheets" aria-label="Drawings"></nav></div>
<div id="pdraw"><canvas id="pc"></canvas><svg id="ps" role="img" aria-label="Drawing of the stage with its measurements. Every number is also in the list."></svg><svg id="pml" aria-hidden="true"></svg><div id="ptip" hidden></div><div id="phint"></div><div id="pmore" hidden></div><div id="pscale"><div id="pbar"></div></div><div id="pzoom"><button id="pin" aria-label="Zoom in">+</button><button id="pout" aria-label="Zoom out">−</button><button id="pfit">Fit</button></div>
<div id="pm"><div id="pm-top"><button id="pm-help" aria-label="How to measure" aria-controls="pm-how">?</button><button id="pm-on" aria-pressed="false">Measure <kbd>M</kbd></button></div><div id="pm-how"><div id="pm-say" role="status"></div>
<div id="pm-snaps"><span><svg viewBox="0 0 16 16"><path d="M3 3h10v10H3z"/></svg>Corner</span><span><svg viewBox="0 0 16 16"><path d="M8 2l6 11H2z"/></svg>Middle</span><span><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.500"/></svg>End of a line</span><span><svg viewBox="0 0 16 16"><path d="M8 1v14M1 8h14"/></svg>Grid, finer as you zoom in</span></div>
<button id="pm-line" aria-pressed="false"><kbd>⇧ Shift</kbd><span id="pm-line-t">Straight line</span></button><button id="pm-free" aria-pressed="false"><kbd>Alt</kbd><span>Any point, no snapping</span></button>
<dl><dt><kbd>Esc</kbd></dt><dd>Start again</dd><dt><kbd>⌫</kbd></dt><dd>Remove the last one</dd><dt><kbd>Drag</kbd></dt><dd id="pm-drag">Move the drawing</dd></dl><button id="pm-clear" hidden></button></div></div>
<div id="pcard" hidden><div id="pc-t"></div><button id="pc-x">Close</button><div id="pc-v"></div><span id="pc-k" class="tagk"></span><p id="pc-w"></p><label>Real size <input id="pc-i" inputmode="decimal" autocomplete="off" placeholder="0.00"> m</label></div></div>
<div id="plist"></div>
<div id="pfoot"><b>${esc(title)}, stage</b><span>Metres, <span id="pdate"></span></span><span><svg><line x2="26" y1="5" y2="5" stroke="#1b2026"/></svg>From the plan</span><span class="est"><svg><line x2="26" y1="5" y2="5" stroke="#b23c0a" stroke-dasharray="5 3"/></svg>≈ Estimate, check before building</span><span class="clash">≠ Sources differ</span><span class="own" id="pm-own" hidden><svg><line x2="26" y1="5" y2="5" stroke="#0a55c4"/></svg>Measured by you in this drawing</span><textarea id="ptext" hidden aria-label="Your corrections"></textarea><button id="pcopy" hidden></button></div></div>`;
