"""Lights the whole stage with live data: what MadMapper sends as Art-Net or sACN shows on the LEDs, and every LED lights what is around it.

Run build.py first (run.sh). Then: run.sh live       the editor stays open, to design a show
                                   run.sh live-test  measures the speed with a moving test signal, takes pictures and closes
tools/bridge receives the light data and sends it on; run.sh starts it. The result of the test is in Saved/StageBuilder/live-test/live.json.
STAGE_TUNING changes the lights, see choose() in tuning.py: STAGE_TUNING=update=4 run.sh live has bounced light that follows fast cuts at once,
STAGE_TUNING=before has the settings of 23 December 2026. STAGE_STEPS=2,3,11 measures only those steps, and STAGE_ROUNDS=5 goes
through them five times (3 without it). Leave the Unreal window in front meanwhile: rounds behind another window do not count. STAGE_PICTURES=0 leaves out the pictures, STAGE_ROUNDS=0 the measurements.
"""
import csv
import glob
import json
import os
import re
import statistics
import subprocess
import sys
import time
import traceback

import unreal

sys.path.insert(0, os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()), 'Scripts'))
from live_data import Bridge, Stage
from rig import PATCH, PROBLEMS, PROJECT, arrange, bounced_light, console, full_speed, put, spawn
from tuning import EDGE, choose, lights_of, plan_frame, read

SCENE = json.load(open(os.path.join(PROJECT, 'Scene', 'scene.json')))
MODE = os.environ.get('STAGE_MODE', 'live')
OUT = os.path.join(PROJECT, 'Saved', 'StageBuilder', MODE)
os.makedirs(OUT, exist_ok=True)
REPORT = {'engine': unreal.SystemLibrary.get_engine_version(), 'power': os.environ.get('STAGE_POWER', ''), 'date': time.strftime('%Y-%m-%d'), 'steps': [], 'pictures': [], 'problems': PROBLEMS}
QUALITY, SHARE = 2, 67  # quality of light (engine levels: 3 = epic, 2 = high) and share of the resolution, from speed.py for an M1 Max
NORMAL = 'before, update=1'
STEP_4 = ', '.join([NORMAL, *(f'reach.{group}={k}' for group, k in EDGE.items())])
# Each change on its own, then all of them. With several rounds, whatever else the Mac does meanwhile slows all steps alike.
STEPS = [
    ('1 before, a still picture', 'before', False),
    ('2 before', 'before', True),
    ('3 bounced light at normal speed', NORMAL, True),
    ('4 as 3, shorter reach at the edge', STEP_4, True),
    ('5 as 3, three lights for each tree', NORMAL + ', regions=3', True),
    ('6 as 3, four lights for each tree', NORMAL + ', regions=4', True),
    ('7 as 3, 12 shadows where they show', NORMAL + ', shadow_order=stage', True),
    ('8 as 7, 8 shadows', NORMAL + ', shadow_order=stage, shadows=8', True),
    ('9 as 7, 6 shadows', NORMAL + ', shadow_order=stage, shadows=6', True),
    ('10 as 7, 4 shadows', NORMAL + ', shadow_order=stage, shadows=4', True),
    ('11 now', 'now', True),
    ('12 now, bounced light at double speed', 'now, update=2', True),
    ('13 now, bounced light at four times the speed', 'now, update=4', True),
    ('14 now, a still picture', 'now', False),
]
if os.environ.get('STAGE_TRY'):  # settings of your own instead, for example STAGE_TRY='now; now, shadows=4; now, reach.Trees=.5'
    STEPS = [(f'{i} {text.strip()}', text.strip(), True) for i, text in enumerate(os.environ['STAGE_TRY'].split(';'), 1)]
if os.environ.get('STAGE_STEPS'):
    STEPS = [s for s in STEPS if s[0].split(' ')[0] in os.environ['STAGE_STEPS'].split(',')]


def led_material():
    """Shines with the colour that a place has in the LED picture. A strip shines on its own (Own), painted cloth lets light through (Through), a cloud shines from below (Below), printed ink keeps its own colours (Grey)."""
    library, path = unreal.MaterialEditingLibrary, '/Game/Stage/M_LiveLight'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    material = unreal.AssetToolsHelpers.get_asset_tools().create_asset('M_LiveLight', '/Game/Stage', unreal.Material, unreal.MaterialFactoryNew())
    put(material, two_sided=True)
    row = [0]

    def node(kind, inputs=(), **values):
        row[0] += 1
        made = library.create_material_expression(material, getattr(unreal, 'MaterialExpression' + kind), -300 * (12 - row[0] // 2), 200 * (row[0] % 2))
        put(made, **values)
        for socket, source in inputs:
            if not library.connect_material_expressions(source, '', made, socket):
                PROBLEMS.append(f'M_LiveLight: could not connect {source.get_name()} to {made.get_name()} {socket}')
        return made

    def two(kind, a, b):
        return node(kind, (('A', a), ('B', b)))

    def number(name, value):
        return node('ScalarParameter', parameter_name=name, default_value=value)

    leds = node('TextureSampleParameter2D', (('', node('TextureCoordinate', coordinate_index=1)),), parameter_name='LEDs', texture=unreal.load_asset('/Engine/EngineResources/DefaultTexture'))
    texture = node('TextureSampleParameter2D', parameter_name='Paint', texture=unreal.load_asset('/Engine/EngineResources/WhiteSquareTexture'))
    paint = two('Multiply', texture, node('VectorParameter', parameter_name='Tint', default_value=unreal.LinearColor(1, 1, 1, 1)))
    # As on our own page: .04 at the top of a cloud, and up to about 1.1 at its underside
    up = node('ComponentMask', (('', node('VertexNormalWS')),), r=False, g=False, b=True, a=False)
    down = node('Saturate', (('', two('Multiply', two('Subtract', node('Constant', r=.75), up), node('Constant', r=.606))),))
    under = two('Add', two('Multiply', two('Multiply', down, down), node('Constant', r=1.1)), node('Constant', r=.04))
    where = node('LinearInterpolate', (('A', node('Constant', r=1)), ('B', under), ('Alpha', number('Below', 0))))
    share = two('Add', two('Multiply', paint, number('Through', 0)), number('Own', 1))
    # Printed ink keeps its own colours (Grey 1): only how bright the light is counts
    red, green, blue = (node('ComponentMask', (('', leds),), r=c == 0, g=c == 1, b=c == 2, a=False) for c in range(3))
    seen = node('LinearInterpolate', (('A', leds), ('B', two('Max', two('Max', red, green), blue)), ('Alpha', number('Grey', 0))))
    light = two('Multiply', two('Multiply', seen, number('Glow', SCENE['live']['glow'])), two('Multiply', share, where))
    library.connect_material_property(light, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    library.connect_material_property(paint, '', unreal.MaterialProperty.MP_BASE_COLOR)
    library.recompile_material(material)
    unreal.EditorAssetLibrary.save_loaded_asset(material)
    return material


def paint_of(part):
    """The painted texture that the import gave a mesh."""
    library, material = unreal.MaterialEditingLibrary, part.get_material(0)
    for name in library.get_texture_parameter_names(material):
        if 'basecolor' in str(name).lower().replace(' ', '').replace('_', ''):
            return library.get_material_instance_texture_parameter_value(material, name)
    return None


class Show:
    def __init__(self, there, volume, tuning):
        live = SCENE['live']
        self.stage, self.bridge, self.volume, self.sets = Stage(PATCH, live['places'], *live['picture'], tuning), Bridge(), volume, {}
        self.world, self.last, self.shown, self.spent = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world(), None, 0, []
        for actor in there:
            if isinstance(actor, unreal.PointLight):
                actor.point_light_component.set_visibility(False)
        self.materials, base, missing = {}, led_material(), dict(live['shines'])
        for actor in there:
            if not isinstance(actor, unreal.StaticMeshActor):
                continue
            part = actor.static_mesh_component
            name = part.static_mesh.get_name().lower()
            about = {'shine': [.9, 0, 0], 'paint': [.03, .027, .025], 'textured': False} if name.startswith('leds_') else missing.pop(name, None)
            if not about:
                continue
            texture = paint_of(part) if about['textured'] else None
            if about['textured'] and not texture:
                PROBLEMS.append(f'{name}: its painted texture was not found')
            key = (*about['shine'], *about['paint'], texture and texture.get_path_name())
            if key not in self.materials:
                material = self.materials[key] = unreal.MaterialLibrary.create_dynamic_material_instance(self.world, base)
                for parameter, value in zip(('Own', 'Through', 'Below'), about['shine']):
                    material.set_scalar_parameter_value(parameter, value)
                material.set_vector_parameter_value('Tint', unreal.LinearColor(*about['paint'], 1))
                if texture:
                    material.set_texture_parameter_value('Paint', texture)
            for i in range(part.get_num_materials()):
                part.set_material(i, self.materials[key])
            put(part, affect_dynamic_indirect_lighting=False)  # the light sources already give this light, so the glow must not count twice
        if missing:
            PROBLEMS.append('Not in the level, run run.sh first: ' + ', '.join(missing))
        REPORT['shining_meshes'], REPORT['materials'] = len(live['shines']) - len(missing), len(self.materials)
        self.tune(tuning)

    def tune(self, tuning):
        """Takes the lights for other settings. Lights that have been made stay in the level, dark and hidden, until they are needed again."""
        self.tuning, lights, kind = tuning, lights_of(self.stage.fixtures, tuning), (tuning.longer, tuning.regions)
        if kind not in self.sets:
            self.sets[kind] = spawn(lights, 'live_' + '_'.join(str(v).replace('.', '_') for v in kind))
        for other, parts in self.sets.items():
            for part in parts:
                part.set_visibility(other == kind)
        self.stage.lights, self.parts = lights, self.sets[kind]
        arrange(self.parts, lights)
        bounced_light(self.volume, tuning.update)
        if self.last:
            self.show(self.last)

    def show(self, frame):
        clock = [time.perf_counter()]
        picture, colours = self.stage.picture(frame), self.stage.colours(frame)
        clock.append(time.perf_counter())
        texture = unreal.RenderingLibrary.import_buffer_as_texture2d(self.world, list(picture))
        if not texture:
            raise RuntimeError('Unreal did not accept the LED picture.')
        for material in self.materials.values():
            material.set_texture_parameter_value('LEDs', texture)
        clock.append(time.perf_counter())
        for part, light, (top, rgb) in zip(self.parts, self.stage.lights, colours):
            part.set_intensity(light['candela'] * top)
            if top > 0:
                part.set_light_color(unreal.LinearColor(*rgb, 1), True)
        clock.append(time.perf_counter())
        self.last, self.shown = frame, self.shown + 1
        self.spent.append([b - a for a, b in zip(clock, clock[1:])])

    def follow(self):
        """Shows the newest light data, if there is any that is new."""
        frame = self.bridge.newest()
        if frame and frame != self.last:
            if len(frame) != self.stage.size:
                raise RuntimeError(f'The bridge sends {len(frame)} channels, the stage has {self.stage.size}. Is the bridge running for another stage?')
            self.show(frame)


def wait(show, seconds, moving=True):
    """Lets the editor run and returns how long each frame took."""
    times, last, begin = [], time.perf_counter(), time.time()
    while time.time() - begin < seconds:
        if moving:
            show.follow()
        yield
        now = time.perf_counter()
        times.append(now - last)
        last = now
    return sorted(times)


def picture(show, camera, name, moving=True, delay=0.0):
    file = os.path.join(OUT, name + '.png')
    if os.path.exists(file):
        os.remove(file)
    task = unreal.AutomationLibrary.take_high_res_screenshot(1920, 1080, file, camera=camera, delay=delay)
    begin = time.time()
    while time.time() - begin < delay + 30:
        if moving:
            show.follow()
        yield
        if task.is_task_done() and os.path.exists(file):
            break
    REPORT['pictures'].append({'name': name, 'made': os.path.exists(file)})


PROFILES = os.path.join(PROJECT, 'Saved', 'Profiling', 'CSV', '*.csv')
WORK = {'lights': ('Lights',), 'shadows': ('ShadowDepths', 'ShadowProjection'), 'bounced light': ('Lumen',), 'edge smoothing': ('TemporalSuperResolution',)}


def graphics_times(files):
    """What the graphics chip spent its time on, in milliseconds a frame: the middle of all frames in a profile. Other programs on the Mac disturb this less than the frame rate."""
    for file in files:
        with open(file, errors='replace') as f:
            first, *rows = csv.reader(f)
        # New columns can turn up while Unreal writes, so the complete head stands at the end once more
        head = next((row for row in reversed(rows) if row and row[0] == first[0]), first)
        rows = [row for row in rows if row and row[0] != first[0] and not row[0].startswith('[')]
        if len(rows) < 10 or 'GPUTime' not in head:
            continue
        middle = {name: statistics.median(float(row[i] or 0) for row in rows if i < len(row)) for i, name in enumerate(head) if name == 'GPUTime' or name.startswith('GPU/')}
        out = {'all': middle['GPUTime'], **{what: sum(v for name, v in middle.items() if any(name.startswith('GPU/' + part) for part in parts)) for what, parts in WORK.items()}}
        return {k: round(v, 2) for k, v in out.items()}
    return None


def in_front():
    """Is Unreal the program in front? While another window covers it, macOS lets it draw about six times more slowly, and a measurement says nothing."""
    try:
        front = subprocess.run(['lsappinfo', 'front'], capture_output=True, text=True, timeout=2).stdout.strip()
        about = subprocess.run(['lsappinfo', 'info', '-only', 'pid', front], capture_output=True, text=True, timeout=2).stdout
        return re.search(r'"?pid"?\s*=\s*(\d+)', about)[1] == str(os.getpid())
    except (OSError, TypeError, subprocess.SubprocessError):
        return True  # it cannot be told here


def summary(name, settings, moving, rounds):
    """The middle one of all rounds, and the best and worst of them."""
    def middle(key):
        return statistics.median(r[key] for r in rounds)
    lights, spent, graphics = lights_of(read(PATCH), choose(settings)), [r['spent'] for r in rounds if r['spent']], [r['graphics'] for r in rounds if r['graphics']]
    return {'name': name, 'settings': settings, 'lights': len(lights), 'shadows': sum(light['shadow'] for light in lights), 'fps': round(1 / middle('middle'), 1), 'frame_ms': round(middle('middle') * 1000, 1),
            'frame_ms_best_and_worst_round': [round(f(r['middle'] for r in rounds) * 1000, 1) for f in (min, max)], 'slowest_twentieth_ms': round(middle('twentieth') * 1000, 1), 'slowest_ms': round(max(r['slowest'] for r in rounds) * 1000, 1), 'rounds': len(rounds),
            'graphics_ms_in_the_best_round': min(graphics, key=lambda g: g['all']) if graphics else None,
            'light_updates_a_second': round(middle('updates'), 1), 'from_bridge_a_second': round(middle('bridge'), 1), 'update_ms': {part: round(statistics.median(v[i] for v in spent) * 1000, 2) for i, part in enumerate(('arithmetic', 'texture', 'lights'))} if spent else None}


def run():
    levels, actors = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem), unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    levels.load_level('/Game/StageBuilder')
    there = actors.get_all_level_actors()
    volume = next(a for a in there if isinstance(a, unreal.PostProcessVolume))
    cameras = {a.get_actor_label()[7:]: a for a in there if a.get_actor_label().startswith('camera_')}
    camera, tuning = cameras['front'], choose(os.environ.get('STAGE_TUNING') if MODE == 'live' else 'before')
    show = Show(there, volume, tuning)
    REPORT['settings'], REPORT['lights'] = str(tuning), len(show.parts)
    if MODE == 'material':  # StageSimulator/windows.ts needs only M_LiveLight, which exists now
        return
    full_speed()
    for c in (f'r.Editor.Viewport.ScreenPercentage {SHARE}', f'r.ScreenPercentage {SHARE}'):
        console(c)
    for group in ('GlobalIllumination', 'Reflection', 'Shadow', 'Effects', 'PostProcess', 'AntiAliasing'):
        console(f'sg.{group}Quality {QUALITY}')
    levels.editor_set_game_view(True)
    levels.editor_set_viewport_realtime(True)

    if MODE == 'live':  # a free camera that starts in front of the booth
        unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(camera.get_actor_location(), camera.get_actor_rotation())
        unreal.log('STAGE waiting for light data')
        save()
        while True:
            show.follow()
            yield

    levels.pilot_level_actor(camera)
    console('t.MaxFPS 0')
    console('r.GPUCsvStatsEnabled 1')
    begin = time.time()
    while show.shown < 10:  # the bridge sends a dark frame before any light data arrives, so one frame proves nothing
        if time.time() - begin > 30:
            raise RuntimeError(f'The light data did not change for 30 seconds ({show.shown} different frames). See bridge.log and signal.log next to this report.')
        show.follow()
        yield
    unreal.AutomationLibrary.finish_loading_before_screenshot()
    console('HighResShot 1')  # one picture as large as the window, to know its size
    yield from wait(show, 10)  # shaders and light settle
    measured = {name: [] for name, *_ in STEPS}
    for _ in range(int(os.environ.get('STAGE_ROUNDS', '3'))):
        for name, settings, moving in STEPS:
            show.tune(choose(settings))
            yield from wait(show, 3, moving)
            show.spent.clear()
            frames, shown = show.bridge.frames, show.shown
            profiles, front = set(glob.glob(PROFILES)), in_front()
            console('csvprofile start')
            begin = time.time()
            times = yield from wait(show, 5, moving)
            console('csvprofile stop')
            seconds, updates = time.time() - begin, show.shown - shown
            profile, begin = None, time.time()
            while not profile and time.time() - begin < 5:  # Unreal writes its own times to a file a moment later
                yield from wait(show, .3, moving)
                profile = graphics_times(set(glob.glob(PROFILES)) - profiles)
            if not (front and in_front()):
                REPORT['rounds_behind_another_window'] = REPORT.get('rounds_behind_another_window', 0) + 1
                continue
            if moving and updates < 5 * seconds:
                raise RuntimeError(f'"{name}" had only {updates} light updates in {seconds:.0f} seconds, so it does not show the speed of a moving show.')
            measured[name].append({'middle': times[len(times) // 2], 'twentieth': times[int(len(times) * .95)], 'slowest': times[-1], 'updates': updates / seconds, 'bridge': (show.bridge.frames - frames) / seconds, 'spent': [sorted(v)[len(v) // 2] for v in zip(*show.spent)], 'graphics': profile})
            REPORT['steps'] = [summary(*step, measured[step[0]]) for step in STEPS if measured[step[0]]]
            save()
    if any(not rounds for rounds in measured.values()) and os.environ.get('STAGE_ROUNDS') != '0':
        raise RuntimeError('Unreal was behind another window in every round of these steps, which makes it several times slower. Leave its window in front while it measures: ' + ', '.join(name for name, rounds in measured.items() if not rounds))
    if os.environ.get('STAGE_PICTURES') == '0':
        return
    # The same light with each change, so that the pictures can be compared: every LED in the colour of the light list, then a single branch
    fixtures = show.stage.fixtures
    plan, branch = plan_frame(fixtures), plan_frame(fixtures, bytes((255, 60, 180)), 'left_tree_front_branch_2')
    for short, settings in (('before', 'before'), ('reach', STEP_4), ('regions_3', NORMAL + ', regions=3'), ('regions_4', NORMAL + ', regions=4'), ('shadows_12', NORMAL + ', shadow_order=stage'), ('shadows_6', NORMAL + ', shadow_order=stage, shadows=6'), ('now', 'now')):
        show.tune(choose(settings))
        show.show(plan)
        for name, there in cameras.items():
            if name != 'front' or short in ('before', 'now', 'reach', 'regions_4', 'shadows_6'):
                yield from picture(show, there, f'{short}_{name}', False, 2.0)
        if short in ('before', 'regions_3', 'regions_4'):
            show.show(branch)
            yield from picture(show, cameras['tent'], f'{short}_one_branch', False, 15.0)  # until the light from before has gone
    # How long does the light linger? A cut from red to blue and a blackout, with a picture right away, after three seconds and after ten.
    red, blue, white, dark = (plan_frame(fixtures, bytes(rgb)) for rgb in ((255, 0, 0), (0, 0, 255), (255, 255, 255), (0, 0, 0)))
    for speed, settings in (('normal', 'now'), ('double', 'now, update=2'), ('fast', 'now, update=4')):
        show.tune(choose(settings))
        for name, first, then in (('cut', red, blue), ('blackout', white, dark)):
            show.show(first)
            yield from picture(show, camera, f'{speed}_{name}_0_first', False, 5.0)
            show.show(then)
            yield from picture(show, camera, f'{speed}_{name}_1_at_once', False)
            yield from picture(show, camera, f'{speed}_{name}_2_after_3_seconds', False, 3.0)
            yield from picture(show, camera, f'{speed}_{name}_3_after_10_seconds', False, 7.0)
    show.tune(choose('now'))
    for name in ('moving_1', 'moving_2', 'moving_3'):
        yield from picture(show, camera, name)
        yield from wait(show, 1)


def save():
    with open(os.path.join(OUT, 'live.json'), 'w') as f:
        json.dump(REPORT, f, indent=1)
        f.write('\n')


unreal.EditorPythonScripting.set_keep_python_script_alive(True)
steps, handle = run(), None


def tick(_seconds):
    try:
        next(steps)
        return
    except StopIteration:
        pass
    except Exception:
        REPORT['error'] = traceback.format_exc()
        unreal.log_error(REPORT['error'])
    unreal.unregister_slate_post_tick_callback(handle)
    save()
    if MODE != 'live':
        unreal.EditorPythonScripting.set_keep_python_script_alive(False)  # closes the editor; the level stays as build.py saved it


handle = unreal.register_slate_post_tick_callback(tick)
