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
# The best of speed.py for an M1 Max: step 21
SHADOWS, REACH, QUALITY, SHARE = 12, .6, 2, 67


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
    """Dark plastic that glows with the colour of its own pixel in the LED picture."""
    library, path = unreal.MaterialEditingLibrary, '/Game/Stage/M_Live'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    material = unreal.AssetToolsHelpers.get_asset_tools().create_asset('M_Live', '/Game/Stage', unreal.Material, unreal.MaterialFactoryNew())
    where = library.create_material_expression(material, unreal.MaterialExpressionTextureCoordinate, -900, 0)
    put(where, coordinate_index=1)
    leds = library.create_material_expression(material, unreal.MaterialExpressionTextureSampleParameter2D, -700, 0)
    put(leds, parameter_name='LEDs', texture=unreal.load_asset('/Engine/EngineResources/DefaultTexture'))
    glow = library.create_material_expression(material, unreal.MaterialExpressionScalarParameter, -700, 300)
    put(glow, parameter_name='Glow', default_value=SCENE['live']['glow'])
    times = library.create_material_expression(material, unreal.MaterialExpressionMultiply, -350, 0)
    plastic = library.create_material_expression(material, unreal.MaterialExpressionConstant3Vector, -350, -200)
    put(plastic, constant=unreal.LinearColor(.03, .027, .025, 1))
    for a, b, socket in ((where, leds, ''), (leds, times, 'A'), (glow, times, 'B')):
        if not library.connect_material_expressions(a, '', b, socket):
            REPORT['problems'].append(f'M_Live: could not connect {a.get_name()} to {b.get_name()}')
    library.connect_material_property(times, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    library.connect_material_property(plastic, '', unreal.MaterialProperty.MP_BASE_COLOR)
    library.recompile_material(material)
    unreal.EditorAssetLibrary.save_loaded_asset(material)
    return material


class Show:
    def __init__(self, there):
        live, actors = SCENE['live'], unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
        self.stage, self.bridge = Stage(PATCH, live['places'], *live['picture']), Bridge()
        self.world, self.last, self.shown, self.spent = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world(), None, 0, []
        for actor in there:
            if isinstance(actor, unreal.PointLight):
                actor.point_light_component.set_visibility(False)
        self.material, self.meshes = unreal.MaterialLibrary.create_dynamic_material_instance(self.world, led_material()), 0
        for actor in there:
            if isinstance(actor, unreal.StaticMeshActor) and actor.static_mesh_component.static_mesh.get_name().lower().startswith(('leds_', 'why_not_fills')):
                part = actor.static_mesh_component
                for i in range(part.get_num_materials()):
                    part.set_material(i, self.material)
                self.meshes += 1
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
        REPORT['lights'], REPORT['led_meshes'] = len(self.lights), self.meshes

    def show(self, frame):
        begin = time.perf_counter()
        texture = unreal.RenderingLibrary.import_buffer_as_texture2d(self.world, list(self.stage.picture(frame)))
        if not texture:
            raise RuntimeError('Unreal did not accept the LED picture.')
        self.material.set_texture_parameter_value('LEDs', texture)
        for (part, candela), (top, rgb) in zip(self.lights, self.stage.colours(frame)):
            part.set_intensity(candela * top)
            if top > 0:
                part.set_light_color(unreal.LinearColor(*rgb, 1), True)
        self.last, self.shown = frame, self.shown + 1
        self.spent.append(time.perf_counter() - begin)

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
    for group in ('GlobalIllumination', 'Reflection', 'Shadow', 'Effects', 'PostProcess'):
        console(f'sg.{group}Quality {QUALITY}')
    levels.editor_set_game_view(True)
    levels.editor_set_viewport_realtime(True)

    if MODE == 'live':  # a free camera that starts in front of the booth
        unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(camera.get_actor_location(), camera.get_actor_rotation())
        unreal.log('STAGE waiting for light data')
        while True:
            show.follow()
            yield

    levels.pilot_level_actor(camera)
    console('t.MaxFPS 0')
    begin = time.time()
    while not show.shown:
        if time.time() - begin > 30:
            raise RuntimeError('No light data for 30 seconds. See bridge.log next to this report.')
        show.follow()
        yield
    unreal.AutomationLibrary.finish_loading_before_screenshot()
    yield from wait(show, 10)  # shaders and light settle
    for name, moving, quick in (('still', False, True), ('moving', True, True), ('moving, bounced light at normal speed', True, False), ('moving again', True, True)):
        look(volume, quick)
        yield from wait(show, 3, moving)
        show.spent.clear()
        frames, shown = show.bridge.frames, show.shown
        begin = time.time()
        times = yield from wait(show, 8, moving)
        seconds, middle = time.time() - begin, times[len(times) // 2]
        REPORT['steps'].append({'name': name, 'fps': round(1 / middle, 1), 'frame_ms': round(middle * 1000, 1), 'slowest_twentieth_ms': round(times[int(len(times) * .95)] * 1000, 1), 'slowest_ms': round(times[-1] * 1000, 1),
                                'light_updates_a_second': round((show.shown - shown) / seconds, 1), 'from_bridge_a_second': round((show.bridge.frames - frames) / seconds, 1), 'update_ms': round(sorted(show.spent)[len(show.spent) // 2] * 1000, 2) if show.spent else None})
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
    if MODE != 'live':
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
        REPORT['problems'].append(traceback.format_exc())
        unreal.log_error(REPORT['problems'][-1])
    unreal.unregister_slate_post_tick_callback(handle)
    save()
    if MODE != 'live':
        unreal.EditorPythonScripting.set_keep_python_script_alive(False)  # closes the editor; the level stays as build.py saved it


handle = unreal.register_slate_post_tick_callback(tick)
