"""Checks tuning.py on the real light list: python3 test_tuning.py"""
import dataclasses
import json
import math
import os

from live_data import Stage
from tuning import BEFORE, EDGE, LINEAR, NOW, Tuning, choose, lights_of, plan_frame, read, tree_of

here = os.path.dirname(os.path.abspath(__file__))
PATCH = os.path.join(here, '..', '..', '..', '..', '..', 'events', 'afrikaburn-2027', 'stages', 'why-not', 'exports', 'pixel-positions.json')
live = json.load(open(os.path.join(here, '..', 'Scene', 'scene.json')))['live']
fixtures = read(PATCH)
start, channels = {}, 0
for f in fixtures:
    start[f['id']] = channels
    channels += f['channels']


def stage(tuning):
    return Stage(PATCH, live['places'], *live['picture'], tuning)


def near(a, b, within=1e-9):
    assert abs(a - b) <= within, (a, b)


def frame(**colours):
    """A dark frame in which some fixtures have one colour."""
    out = bytearray(channels)
    for f in fixtures:
        if f['id'] in colours:
            out[start[f['id']]:start[f['id']] + f['channels']] = (bytes(colours[f['id']]) * f['channels'])[:f['channels']]
    return bytes(out)


def light_given(s, data):
    """All the light of a frame, in candela for each colour."""
    total = [0.0] * 3
    for light, (top, rgb) in zip(s.lights, s.colours(data)):
        for c in range(3):
            total[c] += light['candela'] * top * rgb[c]
    return total


def test_before_is_as_it_was():
    lights = lights_of(fixtures, BEFORE)
    assert len(lights) == 185 and sum(light['group'] == 'Trees' for light in lights) == 46
    assert sum(light['reach'] >= 500 for light in lights) == 72
    casting = [light['group'] for light in lights if light['shadow']]
    assert casting.count('Front stage') == 2 and casting.count('Star garland') == 6 and casting.count('Uplights') == 4 and len(casting) == 12  # the four behind the DJ are among the strongest


def test_lights_of_a_strip_on_wood_stand_off_it():
    strips = [f for f in fixtures if 'facing' in f]
    assert len(strips) == 12  # one for each leg of the three pyramids
    for f in strips:
        for light in (light for light in lights_of(fixtures, NOW) if light['name'].rsplit('_', 1)[0] == f['id']):
            assert min(math.dist(light['at'], p) for p in f['pixels']) > .2, light['name']


def test_light_of_a_cloud_stands_inside_its_board():
    for n in (1, 2):
        lines = [f for f in fixtures if f.get('strip') == f'Neon cloud {n}']
        light, = (light for light in lights_of(fixtures, NOW) if light['name'] == f'Neon cloud {n}')
        front, back = (lines[0][side][0][2] for side in ('path', 'copy'))
        near(light['at'][2], (front + back) / 2)
        assert len(lines) == len(light['parts']) == 6
        assert min(math.dist(light['at'], p) for f in lines for p in f['pixels']) > .09, 'no line glints'


def test_every_channel_lights_one_light():
    want = {start[f['id']] + i for f in fixtures if f['kind'] != 'laser' for i in range(len(f['pixels']) * 3 if 'pixels' in f else 3)}
    for tuning in (BEFORE, NOW, Tuning(regions=3), Tuning(regions=4, longer=1)):
        seen = [c for light in lights_of(fixtures, tuning) for a, b, _ in light['parts'] for c in range(a, b)]
        assert len(seen) == len(set(seen)) and set(seen) == want


def test_merging_keeps_all_the_light():
    for data in (b'\xff' * channels, plan_frame(fixtures), frame(left_tree_front_branch_2=(255, 0, 0), left_tree_front_arch=(0, 0, 255))):
        whole = light_given(stage(Tuning(longer=1)), data)
        for tuning in (NOW, Tuning(regions=3)):
            for a, b in zip(whole, light_given(stage(tuning), data)):
                near(a, b, .03 * max(whole))


def test_regions_stay_on_their_tree_and_are_few():
    for count, lights_saved in ((3, 34), (4, 30)):
        lights = lights_of(fixtures, Tuning(regions=count))
        trees = [light for light in lights if light['group'] == 'Trees']
        assert len(trees) == 4 * count and 185 - len(lights) == lights_saved
        spread = 0
        for light in trees:
            tree = tree_of(light['name'])
            near(sum(share for *_, share in light['parts']), 1)
            for f in fixtures:
                if any(start[f['id']] <= a < start[f['id']] + f['channels'] for a, *_ in light['parts']):
                    assert tree_of(f['id']) == tree, (f['id'], light['name'])
                    spread = max(spread, *(math.dist(p, light['at']) for p in f['pixels'] if any(a <= start[f['id']] + i * 3 < b for i, p2 in enumerate(f['pixels']) if p2 is p for a, b, _ in light['parts'])))
        assert spread < 2.4, spread  # no LED is further from the light that stands for it
        left, right = [sorted(tuple(round(abs(v), 2) for v in light['at']) for light in trees if light['name'].startswith(side)) for side in ('left', 'right')]
        assert left == right, 'both sides of the stage are divided alike'
    assert [light['name'] for light in lights_of(fixtures, NOW)] == [light['name'] for light in lights_of(list(fixtures), NOW)]


def test_colours_mix_as_light():
    s = stage(NOW)
    region = next(light for light in s.lights if light['name'].startswith('left_tree_front_region') and len(light['parts']) > 2)
    (a, b, x), (c, d, y), *rest = region['parts']
    data = bytearray(channels)
    data[a:b] = bytes((255, 0, 0)) * ((b - a) // 3)
    data[c:d] = bytes((0, 0, 128)) * ((d - c) // 3)
    top, rgb = s.colours(bytes(data), [region])[0]
    near(top * rgb[0], x)
    near(top * rgb[2], y * LINEAR[128])
    assert rgb[1] == 0 and max(rgb) == 1


def test_one_branch_lights_only_its_own_region():
    s = stage(NOW)
    lit = [light['name'] for light, (top, _) in zip(s.lights, s.colours(frame(right_tree_rear_twig_1=(255, 255, 255)))) if top > 0]
    assert 1 <= len(lit) <= 2 and all(name.startswith('right_tree_rear_region') for name in lit), lit


def test_blackout_is_black():
    assert plan_frame(fixtures, bytes(3)) == bytes(channels) and len(plan_frame(fixtures)) == channels
    assert plan_frame(fixtures, b'\xff\0\0', 'left_tree_front_arch') == frame(left_tree_front_arch=(255, 0, 0))
    assert all(top == 0 and rgb == [0, 0, 0] for top, rgb in stage(NOW).colours(bytes(channels)))


def test_reach_changes_only_the_edge():
    before, now = ({light['name']: light for light in lights_of(fixtures, t)} for t in (Tuning(), Tuning(reach_of=tuple(EDGE.items()))))
    for name, light in now.items():
        near(light['reach'], before[name]['reach'] * EDGE.get(light['group'], 1))
    assert not {'Main pyramid', 'Star garland', 'Container left', 'Container right', 'Why Not sign', 'Uplights'} & set(EDGE)


def test_shadows_go_where_they_show():
    for budget in (0, 1, 4, 6, 8, 12):
        casting = [light for light in lights_of(fixtures, Tuning(shadows=budget, shadow_order='stage')) if light['shadow']]
        assert len(casting) == budget
        if budget >= 4:
            groups = [light['group'] for light in casting]
            assert 'Main pyramid' in groups and 'Why Not sign' in groups and 'Front stage' not in groups, groups
        at = [light['at'] for light in casting]
        assert all(math.dist(p, q) > .5 for i, p in enumerate(at) for q in at[:i]), 'no two in one place'
    few, more = ({light['name'] for light in lights_of(fixtures, Tuning(shadows=n, shadow_order='stage')) if light['shadow']} for n in (4, 8))
    assert few < more, 'a larger budget only adds lights'
    assert {light['name'] for light in lights_of(fixtures, NOW) if light['shadow']} == {light['name'] for light in lights_of(fixtures, dataclasses.replace(NOW, reach=.3)) if light['shadow']}


def test_settings_from_a_line_of_text():
    assert choose('') == choose(None) == NOW and choose('before') == BEFORE
    t = choose('before, update=1, shadows=8, reach.Trees=.5, regions=3')
    assert (t.update, t.shadows, dict(t.reach_of), t.regions, t.reach) == (1.0, 8, {'Trees': .5}, 3, .5)
    assert dict(choose('reach.Trees=1').reach_of) == {**EDGE, 'Trees': 1.0}
    for wrong in ('fast', 'shadows', 'reach.Attic=1', 'shadow_order=random', 'colour=1', 'shadows=many'):
        try:
            choose(wrong)
        except ValueError:
            continue
        raise AssertionError(wrong)


for name, check in list(globals().items()):
    if name.startswith('test_') and callable(check):
        check()
        print('ok', name[5:].replace('_', ' '))
for name, tuning in (('before', BEFORE), ('now', NOW)):
    lights = lights_of(fixtures, tuning)
    print(f"{name}: {len(lights)} lights, sum of reach squared {sum(light['reach'] ** 2 for light in lights) / 1e4:.0f} m2, shadows {[light['name'] for light in lights if light['shadow']]}")
