"""Which lights stand for the LEDs in Unreal, how far they reach and which of them throw shadows. live.py and speed.py both take their lights from here, so that a measurement and a show have the same ones.

Knows nothing about Unreal, so test_tuning.py can check it without.
"""
import dataclasses
import json
import math

LINEAR = [(v / 255) ** 2.2 for v in range(256)]
# Light of a strip per metre and of a single light, as in packages/lights/src/pixels.ts, times 10 candela
PER_METRE = {'Star garland': .55, 'Main pyramid': .72, 'Front stage': .7, 'Trees': .3, 'Flowers': .03, 'Why Not sign': .06, 'Umbrellas': .35}
SINGLE = {'Clouds': .35, 'Stars': .03, 'Uplights': .3, 'Container lights': .3, 'Umbrellas': .25, 'Front stage': .3, 'Why Not sign': .75}
PIECE = {'Star garland': 2.0, 'Main pyramid': .9, 'Front stage': 1.5, 'Trees': 1.5, 'Flowers': 99, 'Why Not sign': 99}  # metres of strip that share a light
OFF = .25  # metres from a strip that lies on something to its lights. Closer, each one makes a bright spot on the wood
# Decoration at the edge lights less of the stage. What lights the booth, the tent and the containers keeps its reach.
EDGE = {'Front stage': .65, 'Trees': .7, 'Flowers': .7, 'Umbrellas': .75, 'Clouds': .75}
# Shadows show most where people look: round the DJ and the booth, below the main pyramid and the sign. The garland near them comes next.
FOCUS = ((0, 1.5, -1.5), (0, .9, -.7), (-2.3, 1.3, -1.2), (2.3, 1.3, -1.2))  # the DJ, the front of the booth, the speakers
SHADOW_GROUPS = ('Main pyramid', 'Why Not sign', 'Star garland')


@dataclasses.dataclass(frozen=True)
class Tuning:
    longer: float = 3  # times the normal length of strip that one light stands for
    regions: int = 0  # lights for each tree, or 0 for the pieces of every branch
    reach: float = .5  # times the normal reach
    reach_of: tuple = ()  # (group, times the reach above)
    shadows: int = 12  # how many lights throw one
    shadow_order: str = 'strongest'  # or 'stage': those that show most round the booth
    update: float = 1.0  # how quickly bounced light follows the LEDs, from 1 to 4


BEFORE = Tuning(update=4.0)  # as on 23 December 2026
NOW = Tuning(regions=4, reach_of=tuple(EDGE.items()), shadows=6, shadow_order='stage')
NAMED = {'before': BEFORE, 'now': NOW}


def choose(text):
    """Settings from a line of text such as "before", "update=4" or "now, shadows=8, reach.Trees=.5, regions=0". Without a name it starts from "now"."""
    tuning = NOW
    for part in filter(None, (p.strip() for p in (text or '').split(','))):
        if part in NAMED:
            tuning = NAMED[part]
            continue
        name, found, value = (v.strip() for v in part.partition('='))
        kinds = {f.name: type(f.default) for f in dataclasses.fields(Tuning) if f.name != 'reach_of'}
        if found and name.startswith('reach.') and name[6:] in {*PER_METRE, *SINGLE, 'Container left', 'Container right'}:
            tuning = dataclasses.replace(tuning, reach_of=tuple({**dict(tuning.reach_of), name[6:]: float(value)}.items()))
        elif found and name in kinds and (name != 'shadow_order' or value in ('strongest', 'stage')):
            tuning = dataclasses.replace(tuning, **{name: kinds[name](value)})
        else:
            raise ValueError(f'STAGE_TUNING: "{part}" is not a setting. There are: {", ".join(NAMED)}, {", ".join(kinds)}, reach.<group>.')
    return tuning


def read(patch_file):
    return json.load(open(patch_file))['fixtures']


def _pieces(fixtures, longer, regions):
    """Every fixture cut into pieces that shine as one: name, group, place in metres, candela when white, size in metres, and the channels from and to in a frame of tools/bridge."""
    out, start = [], 0
    for f in fixtures:
        first, group = start, f['group']
        start += f['channels']
        if f['kind'] in ('laser', 'machine'):
            continue
        if 'pixels' not in f:
            at = list(f['position'])
            if group == 'Clouds':
                at[1] -= .4  # below the cloud, or the cloud would hide its own light
            out.append({'name': f['id'], 'strip': f['id'], 'group': group, 'at': at, 'candela': 12.5 * SINGLE.get(group, .3) * f.get('strength', 1), 'size': .15, 'parts': [(first, first + 3, 1.0)]})
            continue
        pixels, length = f['pixels'], f['length']
        away = [v * OFF for v in f.get('facing', (0, 0, 0))]
        if 'copy' in f:  # shines on both sides of a board: its light stands inside the board, where it leaves no bright spot on either side
            away = [(b - a) / 2 for a, b in zip(f['path'][0], f['copy'][0])]
        parts = max(1, round(length / PIECE.get(group, 1.2) / (1 if regions and group == 'Trees' else longer)))
        for k in range(parts):
            a, b = k * len(pixels) // parts, (k + 1) * len(pixels) // parts
            if b > a:
                out.append({'name': f"{f['id']}_{k}", 'strip': f.get('strip', f['id']), 'group': group, 'at': [sum(p[i] for p in pixels[a:b]) / (b - a) + away[i] for i in range(3)], 'candela': 12.5 * PER_METRE.get(group, .5) * f.get('strength', 1) * length / parts, 'size': .03, 'parts': [(first + a * 3, first + b * 3, 1.0)]})
    return out


def _middle(pieces):
    total = sum(p['candela'] for p in pieces)
    return [sum(p['at'][i] * p['candela'] for p in pieces) / total for i in range(3)]


def _regions(pieces, count):
    """Splits the pieces of one tree into neighbouring regions: starts from pieces that lie far apart, then moves each piece to the nearest region until nothing changes. The same pieces always give the same regions."""
    order = sorted(pieces, key=lambda p: p['name'])
    middles = [max(order, key=lambda p: p['candela'])['at']]
    while len(middles) < min(count, len(order)):
        middles.append(max(order, key=lambda p: min(math.dist(p['at'], m) for m in middles))['at'])
    before = None
    for _ in range(50):
        mine = [min(range(len(middles)), key=lambda i: math.dist(p['at'], middles[i])) for p in order]
        if mine == before:
            break
        before = mine
        middles = [_middle([p for p, i in zip(order, mine) if i == k] or [order[k]]) for k in range(len(middles))]
    return [group for k in range(len(middles)) if (group := [p for p, i in zip(order, mine) if i == k])]


def _joined(name, group, pieces):
    """One light for several pieces, in their middle and as strong as all of them."""
    total = sum(p['candela'] for p in pieces)
    return {'name': name, 'group': group, 'at': _middle(pieces), 'candela': total, 'size': .03, 'parts': [(a, b, p['candela'] / total) for p in pieces for a, b, _ in p['parts']]}


def tree_of(name):
    """left_tree_front_branch_2_0 stands on the tree left_tree_front."""
    return '_'.join(name.split('_')[:3])


def lights_of(fixtures, tuning):
    """The lights for these settings, the strongest first. parts says which channels a light sums up, and with what share of its strength."""
    pieces = _pieces(fixtures, tuning.longer, tuning.regions)
    clouds = {}  # the lines of a neon cloud are short and close together: one light for all of them
    for p in pieces:
        if p['group'] == 'Umbrellas':
            clouds.setdefault(p['strip'], []).append(p)
    pieces = [p for p in pieces if p['group'] != 'Umbrellas']
    for strip, lines in clouds.items():
        light = _joined(strip, 'Umbrellas', lines) if len(lines) > 1 else lines[0]
        if len(lines) > 1:
            light['at'][1] -= .11  # between the big curl and the lower edge. Its middle is right behind the curl, which would glint
        pieces.append(light)
    if tuning.regions:
        trees = {}
        for p in pieces:
            if p['group'] == 'Trees':
                trees.setdefault(tree_of(p['name']), []).append(p)
        pieces = [p for p in pieces if p['group'] != 'Trees']
        for tree, all_of_it in trees.items():
            for k, region in enumerate(_regions(all_of_it, tuning.regions)):
                pieces.append(_joined(f'{tree}_region_{k + 1}', 'Trees', region))
    pieces.sort(key=lambda light: -light['candela'])
    of, casting = dict(tuning.reach_of), shadow_casters(pieces, tuning)
    for i, light in enumerate(pieces):
        # In centimetres. A small light reaches less far. That is most of what makes many lights cheap.
        light['reach'] = tuning.reach * of.get(light['group'], 1) * min(1000.0, max(150.0, 320 * light['candela'] ** .5))
        light['shadow'] = i in casting
    return pieces


def shadow_casters(lights, tuning):
    """Numbers of the lights that throw a shadow. It depends only on where the lights are and never on what they show, so that no shadow comes and goes with the show."""
    if tuning.shadow_order == 'strongest':
        return set(range(min(tuning.shadows, len(lights))))

    def worth(i):  # the light it throws on the places that people look at
        light = lights[i]
        return sum(light['candela'] / (math.dist(light['at'], f) ** 2 + .3) for f in FOCUS)
    best = sorted(range(len(lights)), key=lambda i: (-round(worth(i), 6), lights[i]['name']))
    pyramid, sign, garland = ([i for i in best if lights[i]['group'] == group] for group in SHADOW_GROUPS)
    order = [*pyramid[:2], *sign[:1], *pyramid[2:], *garland, *best]  # the pyramid is far brighter than the sign, but the sign hangs right above the DJ
    chosen = []
    for i in order:
        if len(chosen) == tuning.shadows:
            break
        # Two lights in one place throw the same shadow
        if i not in chosen and all(math.dist(lights[i]['at'], lights[k]['at']) >= .5 for k in chosen):
            chosen.append(i)
    return set(chosen)


def mix(light, linear):
    """Strongest channel of a light (0 to 1) and its colour with that channel at 1. linear(from, to) gives the average red, green and blue of some channels, as linear light."""
    rgb = [0.0, 0.0, 0.0]
    for a, b, share in light['parts']:
        for c, v in enumerate(linear(a, b)):
            rgb[c] += v * share
    top = max(rgb)
    return top, [v / top for v in rgb] if top > 0 else rgb


def plan_frame(fixtures, colour=None, only=None):
    """A frame as the bridge would send it with every LED in the colour of the light list, or in one colour (three bytes), or with only one light on."""
    out = bytearray()
    for f in fixtures:
        rgb = bytes(3) if only not in (None, f['id']) else colour or bytes(int(f['colour'][i:i + 2], 16) for i in (1, 3, 5))
        out += rgb * len(f['pixels']) if 'pixels' in f else (rgb + bytes(f['channels']))[:f['channels']]
    return bytes(out)
