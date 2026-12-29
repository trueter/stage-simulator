"""Checks live_data.py against a running bridge: start "pnpm bridge" and "pnpm fake-madmapper artnet", then python3 test_live_data.py [where to put the LED picture]"""
import json
import os
import sys
import time

from live_data import Bridge, Stage
from tuning import LINEAR, NOW

here = os.path.dirname(os.path.abspath(__file__))
live = json.load(open(os.path.join(here, '..', 'Scene', 'scene.json')))['live']
patch = os.path.join(here, '..', '..', '..', '..', '..', 'events', 'afrikaburn-2027', 'stages', 'why-not', 'exports', 'pixel-positions.json')
stage = Stage(patch, live['places'], *live['picture'], NOW)

red = bytearray(stage.size)
light = stage.lights[0]
for begin, end, _ in light['parts']:
    red[begin:end:3] = b'\xff' * len(range(begin, end, 3))
(top, rgb), others = stage.colours(bytes(red))[0], sum(top > 0 for top, _ in stage.colours(bytes(red)))
assert abs(top - 1) < 1e-9 and rgb == [1.0, 0.0, 0.0] and others == 1
assert stage.colours(bytes([128]) * stage.size)[5][0] - LINEAR[128] < 1e-9

bridge, seen, spent, until = Bridge(), [], [], time.time() + 3
while time.time() < until:
    frame = bridge.newest()
    if frame:
        assert len(frame) == stage.size, (len(frame), stage.size)
        begin = time.perf_counter()
        picture, colours = stage.picture(frame), stage.colours(frame)
        spent.append(time.perf_counter() - begin)
        seen.append(frame)
    time.sleep(1 / 30)
assert seen, 'No frames. Is the bridge running?'
assert len(set(seen)) > len(seen) / 2, f'Only {len(set(seen))} of {len(seen)} frames differ. Is the test signal running?'
print(f'{len(stage.lights)} lights, {bridge.frames / 3:.0f} frames a second from the bridge, {len(set(seen))} of {len(seen)} different, picture {len(picture) / 1000:.0f} KB, {1000 * sorted(spent)[len(spent) // 2]:.1f} ms each')
if len(sys.argv) > 1:
    open(sys.argv[1], 'wb').write(picture)
    open(sys.argv[1] + '.bin', 'wb').write(seen[-1])
