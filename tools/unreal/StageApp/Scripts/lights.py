"""Prints the lights that stand for the LEDs, and a frame with every LED in the colour of the light list: python3 lights.py <pixel-positions.json> [settings, see choose() in tuning.py]

../app.ts puts them into the app. They come from the same tuning.py as in the editor, so both always look alike.
"""
import base64
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'StageTest', 'Scripts'))
from tuning import choose, lights_of, plan_frame, read

fixtures, tuning = read(sys.argv[1]), choose(sys.argv[2] if len(sys.argv) > 2 else None)
json.dump({'settings': str(tuning), 'lights': lights_of(fixtures, tuning), 'plan': base64.b64encode(plan_frame(fixtures)).decode()}, sys.stdout)
