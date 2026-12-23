"""How fast does the whole stage run? Tries several quality levels one after the other, with a picture of each.

Run build.py first (run.sh). Then: run.sh speed
Every step waits, measures the editor's frames for a few seconds and takes a picture. The result is in Saved/StageTest/speed/speed.json.
"""
import json
import os
import time
import traceback

import unreal

PROJECT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
STAGE = os.path.join(PROJECT, '..', '..', '..', 'events', 'afrikaburn-2027', 'stages', 'why-not', 'exports', 'pixel-positions.json')
OUT = os.path.join(PROJECT, 'Saved', 'StageTest', 'speed')
os.makedirs(OUT, exist_ok=True)
REPORT = {'engine': unreal.SystemLibrary.get_engine_version(), 'steps': [], 'problems': []}

# Light of a strip per metre and of a single light, as in packages/lights/src/pixels.ts, times 10 candela
PER_METRE = {'Star garland': .55, 'Main pyramid': .72, 'Front stage': .7, 'Trees': .3, 'Flowers': .03, 'Why Not sign': .06}
SINGLE = {'Clouds': .35, 'Stars': .03, 'Uplights': .3, 'Umbrellas': .25, 'Front stage': .3, 'Why Not sign': .75}
PIECE = {'Star garland': 2.0, 'Main pyramid': .9, 'Front stage': 1.5, 'Trees': 1.5, 'Flowers': 99, 'Why Not sign': 99}  # metres of strip that share a light

# On the M1 Max, 50 percent of the resolution took as long as 67: the editor does not seem to go that low.
# name, lights, how many of them throw shadows, Lumen, quality of light (engine levels: 3 = epic, 2 = high), share of the resolution, haze, Lumen detail, console variables console variables (and 'lights': how many at most, 'reach': times the normal distance)
STEPS = [
    ('0 as in the first test', 'first', 110, True, 3, 100, True, 2.0),
    ('1 whole stage, no LED shadows', 'whole', 0, True, 3, 100, True, 1.0),
    ('2 whole stage, 12 LED shadows', 'whole', 12, True, 3, 100, True, 1.0),
    ('3 as 2, light quality high', 'whole', 12, True, 2, 100, True, 1.0),
    ('4 as 3, resolution 67 percent', 'whole', 12, True, 2, 67, True, 1.0),
    ('5 as 3, resolution 50 percent', 'whole', 12, True, 2, 50, True, 1.0),
    ('6 as 4, no haze', 'whole', 12, True, 2, 67, False, 1.0),
    ('7 as 4, no LED shadows', 'whole', 0, True, 2, 67, True, 1.0),
    ('8 as 4, no bounced light', 'whole', 12, False, 2, 67, True, 1.0),
    ('9 as 7, clustered lights', 'whole', 0, True, 2, 67, True, 1.0, {'r.UseClusteredDeferredShading': 1}),
    ('10 as 7, no light in translucent things', 'whole', 0, True, 2, 67, True, 1.0, {'r.TranslucencyLightingVolume': 0}),
    ('11 as 7, older antialiasing (TAA)', 'whole', 0, True, 2, 67, True, 1.0, {'r.AntiAliasingMethod': 2}),
    ('12 as 7, light quality medium', 'whole', 0, True, 1, 67, True, 1.0),
    ('13 as 7, only the 100 strongest lights', 'whole', 0, True, 2, 67, True, 1.0, {'lights': 100}),
    ('14 9 to 12 together, resolution 50 percent', 'whole', 0, True, 1, 50, True, 1.0, {'r.UseClusteredDeferredShading': 1, 'r.TranslucencyLightingVolume': 0, 'r.AntiAliasingMethod': 2}),
    ('15 as 14, 4 LED shadows', 'whole', 4, True, 1, 50, True, 1.0, {'r.UseClusteredDeferredShading': 1, 'r.TranslucencyLightingVolume': 0, 'r.AntiAliasingMethod': 2}),
    ('16 as 14, no haze', 'whole', 0, True, 1, 50, False, 1.0, {'r.UseClusteredDeferredShading': 1, 'r.TranslucencyLightingVolume': 0, 'r.AntiAliasingMethod': 2}),
    ('17 as 14, no bounced light', 'whole', 0, False, 1, 50, True, 1.0, {'r.UseClusteredDeferredShading': 1, 'r.TranslucencyLightingVolume': 0, 'r.AntiAliasingMethod': 2}),
    ('18 as 7, a third as many lights, each for a longer piece', 'merged', 0, True, 2, 67, True, 1.0),
    ('19 as 18, lights reach 60 percent as far', 'merged', 0, True, 2, 67, True, 1.0, {'reach': .6}),
    ('20 as 7, lights reach 50 percent as far', 'whole', 0, True, 2, 67, True, 1.0, {'reach': .5}),
    ('21 as 19, 12 LED shadows', 'merged', 12, True, 2, 67, True, 1.0, {'reach': .6}),
    ('22 as 19, resolution 50 percent', 'merged', 0, True, 2, 50, True, 1.0, {'reach': .6}),
    ('23 as 21, resolution 50 percent', 'merged', 12, True, 2, 50, True, 1.0, {'reach': .6}),
    ('24 as 19, resolution 100 percent', 'merged', 0, True, 2, 100, True, 1.0, {'reach': .6}),
]
if os.environ.get('STAGE_STEPS'):  # for example STAGE_STEPS=7,14 to measure only those
    STEPS = [s for s in STEPS if s[0].split(' ')[0] in os.environ['STAGE_STEPS'].split(',')]
EXTRA = ('r.UseClusteredDeferredShading', 'r.TranslucencyLightingVolume', 'r.AntiAliasingMethod')


def console(command):
    unreal.SystemLibrary.execute_console_command(None, command)


def put(thing, **values):
    for name, value in values.items():
        try:
            thing.set_editor_property(name, value)
        except Exception as e:
            REPORT['problems'].append(f'{type(thing).__name__}.{name}: {str(e)[:160]}')


def linear(colour):
    return [(int(colour[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]


def whole_stage(longer=1):
    """Lights for every LED on the stage: name, place in metres, colour, candela, metres of size."""
    out = []
    for f in json.load(open(STAGE))['fixtures']:
        group, rgb = f['group'], linear(f['colour'])
        if f['kind'] == 'laser':
            continue
        if f['kind'] != 'pixels':
            at = list(f['position'])
            if group == 'Clouds':
                at[1] -= .4  # below the cloud, or the cloud would hide its own light
            out.append((f['id'], at, rgb, 12.5 * SINGLE.get(group, .3), .15))
            continue
        pixels, length = f['pixels'], f['length']
        parts = max(1, round(length / PIECE.get(group, 1.2) / longer))
        for k in range(parts):
            some = pixels[k * len(pixels) // parts:(k + 1) * len(pixels) // parts]
            if some:
                out.append((f"{f['id']}_{k}", [sum(p[i] for p in some) / len(some) for i in range(3)], rgb, 12.5 * PER_METRE.get(group, .5) * length / parts, .03))
    return out


def glowing_strips(actors):
    """Gives the strips that are off in the first test a glow in the colour of their group."""
    library, path = unreal.MaterialEditingLibrary, '/Game/Stage/M_Glow'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        base = unreal.load_asset(path)
    else:
        base = unreal.AssetToolsHelpers.get_asset_tools().create_asset('M_Glow', '/Game/Stage', unreal.Material, unreal.MaterialFactoryNew())
        glow = library.create_material_expression(base, unreal.MaterialExpressionVectorParameter, -300, 0)
        put(glow, parameter_name='Glow')
        library.connect_material_property(glow, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR)
        put(base, shading_model=unreal.MaterialShadingModel.MSM_UNLIT)
        library.recompile_material(base)
    colours = {}
    for f in json.load(open(STAGE))['fixtures']:
        colours.setdefault(''.join(c if c.isalnum() else '_' for c in f['group']).lower(), linear(f['colour']))
    parts = []
    for actor in actors:
        if not isinstance(actor, unreal.StaticMeshActor):
            continue
        name = actor.static_mesh_component.static_mesh.get_name().lower()
        for group, rgb in colours.items():
            if name.startswith('leds_' + group) and group not in ('main_pyramid', 'why_not_sign'):
                material = unreal.MaterialLibrary.create_dynamic_material_instance(actor, base)
                material.set_vector_parameter_value('Glow', unreal.LinearColor(*[v * 24 for v in rgb], 1))
                parts.append((actor.static_mesh_component, actor.static_mesh_component.get_material(0), material))
    return parts


def run():
    levels, actors = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem), unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    levels.load_level('/Game/StageTest')
    there = actors.get_all_level_actors()
    first = [a.point_light_component for a in there if isinstance(a, unreal.PointLight)]
    volume = next(a for a in there if isinstance(a, unreal.PostProcessVolume))
    fog = next(a for a in there if isinstance(a, unreal.ExponentialHeightFog)).component
    camera = next(a for a in there if a.get_actor_label() == 'camera_front')
    strips = glowing_strips(there)
    sets = {'first': [(part, part.get_editor_property('attenuation_radius')) for part in first]}
    for kind, longer in (('whole', 1), ('merged', 3)):
        lights = sorted(whole_stage(longer), key=lambda light: -light[3])
        sets[kind] = []
        for name, at, rgb, candela, size in lights:
            actor = actors.spawn_actor_from_class(unreal.PointLight, unreal.Vector(at[0] * 100, at[2] * 100, at[1] * 100))
            actor.set_actor_label(f'{kind}_{name}')
            part = actor.point_light_component
            # A small light reaches less far. That is most of what makes many lights cheap.
            reach = min(1000.0, max(150.0, 320 * candela ** .5))
            put(part, mobility=unreal.ComponentMobility.MOVABLE, intensity_units=unreal.LightUnits.CANDELAS, source_radius=size * 100, cast_shadows=False, attenuation_radius=reach)
            part.set_intensity(candela)
            part.set_light_color(unreal.LinearColor(*rgb, 1), True)
            sets[kind].append((part, reach))
    REPORT['lights'] = {kind: len(parts) for kind, parts in sets.items()}
    levels.pilot_level_actor(camera)
    levels.editor_set_game_view(True)
    levels.editor_set_viewport_realtime(True)
    # In the background the editor runs at 3 frames a second, unless this is off
    put(unreal.load_object(None, '/Script/UnrealEd.Default__EditorPerformanceSettings'), bThrottleCPUWhenNotForeground=False)
    normal = {v: unreal.SystemLibrary.get_console_variable_string_value(v) for v in EXTRA}
    for c in ('r.GPUCsvStatsEnabled 1', 't.MaxFPS 0', 'r.VSync 0', 't.IdleWhenNotForeground 0', 'r.Editor.Viewport.ScreenPercentageMode.RealTime 0'):
        console(c)
    console('HighResShot 1')  # one picture as large as the window, to know its size
    for _ in range(30):
        yield

    for name, lights, shadows, lumen, quality, share, haze, detail, *extra in STEPS:
        extra = extra[0] if extra else {}
        for v in EXTRA:
            console(f'{v} {extra.get(v, normal[v])}')
        for kind, parts in sets.items():
            on = kind == lights
            for i, (part, reach) in enumerate(parts):
                part.set_attenuation_radius(reach * extra.get('reach', 1))
                part.set_visibility(on and i < extra.get('lights', 9999))
                part.set_cast_shadows(on and i < shadows)
        for part, off, glow in strips:
            part.set_material(0, off if lights == 'first' else glow)
        settings = volume.get_editor_property('settings')
        gi = unreal.DynamicGlobalIlluminationMethod
        wanted = dict(dynamic_global_illumination_method=gi.LUMEN if lumen else gi.NONE, reflection_method=unreal.ReflectionMethod.LUMEN if lumen else unreal.ReflectionMethod.NONE,
                      lumen_final_gather_quality=detail, lumen_scene_detail=detail, lumen_scene_lighting_quality=detail)
        for key, value in wanted.items():
            put(settings, **{'override_' + key: True, key: value})
        volume.set_editor_property('settings', settings)
        put(fog, enable_volumetric_fog=haze)
        for group in ('GlobalIllumination', 'Reflection', 'Shadow', 'Effects', 'PostProcess'):
            console(f'sg.{group}Quality {quality}')
        console(f'r.Editor.Viewport.ScreenPercentage {share}')
        console(f'r.ScreenPercentage {share}')
        begin = time.time()
        unreal.AutomationLibrary.finish_loading_before_screenshot()
        frames = 0
        while frames < 60 or time.time() - begin < 6:  # let shaders and light settle
            frames += 1
            yield
        console('csvprofile start')  # Unreal's own numbers, to see whether the processor or the graphics chip is the limit
        yield
        times, last, begin = [], time.perf_counter(), time.time()
        while time.time() - begin < 6:
            yield
            now = time.perf_counter()
            times.append(now - last)
            last = now
        console('csvprofile stop')
        times.sort()
        middle = times[len(times) // 2]
        file = os.path.join(OUT, name.split(' ')[0] + '.png')
        if os.path.exists(file):
            os.remove(file)
        task = unreal.AutomationLibrary.take_high_res_screenshot(1920, 1080, file, camera=camera, delay=.5)
        for _ in range(1500):
            yield
            if task.is_task_done() and os.path.exists(file):
                break
        REPORT['steps'].append({'name': name, 'fps': round(1 / middle, 1), 'frame_ms': round(middle * 1000, 1), 'slowest_twentieth_ms': round(times[int(len(times) * .95)] * 1000, 1), 'frames': len(times), 'picture': os.path.exists(file)})
        save()


def save():
    with open(os.path.join(OUT, 'speed.json'), 'w') as f:
        json.dump(REPORT, f, indent=1)
        f.write('\n')


def finish():
    save()
    unreal.EditorPythonScripting.set_keep_python_script_alive(False)  # closes the editor; the level stays as build.py saved it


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
    finish()


handle = unreal.register_slate_post_tick_callback(tick)
