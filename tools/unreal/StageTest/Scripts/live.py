"""Lights the whole stage with live data: what MadMapper sends as Art-Net or sACN shows on the LEDs, and every LED lights what is around it.

Run build.py first (run.sh). Then: run.sh live       the editor stays open, to design a show
                                   run.sh live-test  measures the speed with a moving test signal, takes pictures and closes
tools/bridge receives the light data and sends it on; run.sh starts it. The result of the test is in Saved/StageTest/live-test/live.json.
"""
import json
import os
import sys
import time
import traceback

import unreal

PROJECT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
sys.path.insert(0, os.path.join(PROJECT, 'Scripts'))
from live_data import Bridge, Stage

PATCH = os.path.join(PROJECT, '..', '..', '..', 'events', 'afrikaburn-2027', 'stages', 'why-not', 'exports', 'pixel-positions.json')
SCENE = json.load(open(os.path.join(PROJECT, 'Scene', 'scene.json')))
MODE = os.environ.get('STAGE_MODE', 'live')
OUT = os.path.join(PROJECT, 'Saved', 'StageTest', MODE)
os.makedirs(OUT, exist_ok=True)
REPORT = {'engine': unreal.SystemLibrary.get_engine_version(), 'steps': [], 'pictures': [], 'problems': []}
# The best of speed.py for an M1 Max is step 21. With the LEDs lit it needs a reach of .5 instead of .6 to stay above 30 frames a second.
SHADOWS, REACH, QUALITY, SHARE = 12, .5, 2, 67


def console(command):
    unreal.SystemLibrary.execute_console_command(None, command)


def put(thing, **values):
    for name, value in values.items():
        try:
            thing.set_editor_property(name, value)
        except Exception as e:
            REPORT['problems'].append(f'{type(thing).__name__}.{name}: {str(e)[:160]}')


def place(p):
    """Metres with y up to centimetres with z up."""
    return unreal.Vector(p[0] * 100, p[2] * 100, p[1] * 100)


def led_material():
    """Shines with the colour that a place has in the LED picture. A strip shines on its own (Own), painted cloth lets light through (Through), a cloud shines from below (Below)."""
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
                REPORT['problems'].append(f'M_LiveLight: could not connect {source.get_name()} to {made.get_name()} {socket}')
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
    light = two('Multiply', two('Multiply', leds, number('Glow', SCENE['live']['glow'])), two('Multiply', share, where))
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
    def __init__(self, there):
        live, actors = SCENE['live'], unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
        self.stage, self.bridge = Stage(PATCH, live['places'], *live['picture']), Bridge()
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
                REPORT['problems'].append(f'{name}: its painted texture was not found')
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
            REPORT['problems'].append('Not in the level, run run.sh first: ' + ', '.join(missing))
        self.lights = []
        for i, light in enumerate(self.stage.lights):
            actor = actors.spawn_actor_from_class(unreal.PointLight, place(light['at']))
            actor.set_actor_label('live_' + light['name'])
            actor.set_folder_path('Live')
            part, candela = actor.point_light_component, light['candela']
            put(part, mobility=unreal.ComponentMobility.MOVABLE, intensity_units=unreal.LightUnits.CANDELAS, source_radius=light['size'] * 100, cast_shadows=i < SHADOWS,
                attenuation_radius=REACH * min(1000.0, max(150.0, 320 * candela ** .5)))
            part.set_intensity(0)
            self.lights.append((part, candela))
        REPORT['lights'], REPORT['shining_meshes'], REPORT['materials'] = len(self.lights), len(live['shines']) - len(missing), len(self.materials)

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
        for (part, candela), (top, rgb) in zip(self.lights, colours):
            part.set_intensity(candela * top)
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


def look(volume, quick):
    settings, gi = volume.get_editor_property('settings'), unreal.DynamicGlobalIlluminationMethod.LUMEN
    speed = 4.0 if quick else 1.0  # how quickly bounced light follows the LEDs, 4 is the most
    for key, value in dict(dynamic_global_illumination_method=gi, reflection_method=unreal.ReflectionMethod.LUMEN, lumen_final_gather_quality=1.0, lumen_scene_detail=1.0, lumen_scene_lighting_quality=1.0,
                           lumen_scene_lighting_update_speed=speed, lumen_final_gather_lighting_update_speed=speed).items():
        put(settings, **{'override_' + key: True, key: value})
    volume.set_editor_property('settings', settings)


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
    for _ in range(1500):
        if moving:
            show.follow()
        yield
        if task.is_task_done() and os.path.exists(file):
            break
    REPORT['pictures'].append({'name': name, 'made': os.path.exists(file)})


def run():
    levels, actors = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem), unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    levels.load_level('/Game/StageTest')
    there = actors.get_all_level_actors()
    volume = next(a for a in there if isinstance(a, unreal.PostProcessVolume))
    camera = next(a for a in there if a.get_actor_label() == 'camera_front')
    show = Show(there)
    look(volume, True)
    # In the background the editor runs at 3 frames a second, unless this is off
    put(unreal.load_object(None, '/Script/UnrealEd.Default__EditorPerformanceSettings'), bThrottleCPUWhenNotForeground=False)
    for c in ('r.VSync 0', 't.IdleWhenNotForeground 0', 'r.Editor.Viewport.ScreenPercentageMode.RealTime 0', f'r.Editor.Viewport.ScreenPercentage {SHARE}', f'r.ScreenPercentage {SHARE}'):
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
    yield from wait(show, 10)  # shaders and light settle
    for name, moving, quick in (('still', False, True), ('moving', True, True), ('moving, bounced light at normal speed', True, False), ('moving again', True, True)):
        look(volume, quick)
        yield from wait(show, 3, moving)
        show.spent.clear()
        frames, shown = show.bridge.frames, show.shown
        console('csvprofile start')  # Unreal's own times, in Saved/Profiling/CSV
        begin = time.time()
        times = yield from wait(show, 8, moving)
        console('csvprofile stop')
        seconds, middle = time.time() - begin, times[len(times) // 2]
        REPORT['steps'].append({'name': name, 'fps': round(1 / middle, 1), 'frame_ms': round(middle * 1000, 1), 'slowest_twentieth_ms': round(times[int(len(times) * .95)] * 1000, 1), 'slowest_ms': round(times[-1] * 1000, 1),
                                'light_updates_a_second': round((show.shown - shown) / seconds, 1), 'from_bridge_a_second': round((show.bridge.frames - frames) / seconds, 1), 'update_ms': {part: round(sorted(spent[i] for spent in show.spent)[len(show.spent) // 2] * 1000, 2) for i, part in enumerate(('arithmetic', 'texture', 'lights'))} if show.spent else None})
        if moving and show.shown - shown < 5 * seconds:
            raise RuntimeError(f'"{name}" had only {show.shown - shown} light updates in {seconds:.0f} seconds, so it does not show the speed of a moving show.')
        save()
    for name in ('moving_1', 'moving_2', 'moving_3'):
        yield from picture(show, camera, name)
        yield from wait(show, 1)
    # How long does the light linger? Everything on, then off: a picture right away and one after three seconds.
    show.show(b'\xff' * show.stage.size)
    yield from picture(show, camera, 'all_on', False, 3.0)
    show.show(bytes(show.stage.size))
    yield from picture(show, camera, 'off_at_once', False)
    yield from picture(show, camera, 'off_after_3_seconds', False, 3.0)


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
