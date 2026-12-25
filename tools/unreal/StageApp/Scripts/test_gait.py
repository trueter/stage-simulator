"""Checks gait.py: python3 test_gait.py"""
import math

from gait import pace


def walk(speed, seconds, facing=0., moments=61):
    """Two feet that take turns: one stands while the body passes over it, the other swings forward through the air. 0.6 of the time each stands."""
    def foot(at):
        at %= 1
        stands = at < .6
        reach = speed * seconds * .6
        along = reach * (.5 - at / .6) if stands else reach * (-.5 + (1 - math.cos((at - .6) / .4 * math.pi)) / 2)
        return along * math.cos(facing), along * math.sin(facing), .09 if stands else .09 + .12 * math.sin((at - .6) / .4 * math.pi)
    return [(foot(i / (moments - 1)), foot(i / (moments - 1) + .5)) for i in range(moments)]


for speed in (.8, 1.4, 2.1):
    for facing in (0, 1.2):
        assert abs(pace(walk(speed, 1.1, facing), 1.1) - speed) < .01, (speed, facing, pace(walk(speed, 1.1, facing), 1.1))
print('gait.py is fine')
