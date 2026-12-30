"""Builds the test scene in Unreal, takes the three comparison pictures and closes the editor.

UnrealEditor StageBuilder.uproject -ExecutePythonScript=<this file, full path>

Settings, as environment variables:
  STAGE_MODE      simple  Lumen in software, no MegaLights: any Apple Silicon Mac
                  full    Lumen with hardware ray tracing, and MegaLights: needs an M2 or newer
  STAGE_SHADOWS   Without MegaLights: every how many lights one throws shadows (1 = all of them)
  STAGE_EXPOSURE  Steps of brightness on top of the calculated value (1 = twice as bright)
  STAGE_REUSE     1 = use the model that is already imported
  STAGE_KEEP      1 = leave the editor open at the end
What happened is written to Saved/StageBuilder/<mode>/report.json.
The stages in Places, which the app shows under Fun, each get a level of their own, /Game/Place_<name>, without lights and pictures.
"""
import json
import math
import os
import re
import time
import traceback

import unreal

PROJECT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
SCENE = json.load(open(os.path.join(PROJECT, 'Scene', 'scene.json')))
MODE = os.environ.get('STAGE_MODE', 'simple')
OUT = os.path.join(PROJECT, 'Saved', 'StageBuilder', MODE)
ASSETS, LEVEL = '/Game/Stage', '/Game/StageBuilder'
REPORT = {'mode': MODE, 'engine': unreal.SystemLibrary.get_engine_version(), 'not_set': [], 'pictures': []}
os.makedirs(OUT, exist_ok=True)


def note(text):
    unreal.log('STAGE ' + str(text))


def save_report():
    with open(os.path.join(OUT, 'report.json'), 'w') as f:
        json.dump(REPORT, f, indent=1)


def put(thing, **values):
    """Sets properties one by one, so that a name this version does not know ends up in the report and stops nothing else."""
    for name, value in values.items():
        try:
            thing.set_editor_property(name, value)
        except Exception as e:
            REPORT['not_set'].append(f'{type(thing).__name__}.{name}: {str(e)[:160]}')


def console(command):
    unreal.SystemLibrary.execute_console_command(None, command)


def place(p):
    """Metres with y up, as in the GLB, to centimetres with z up."""
    return unreal.Vector(p[0] * 100, p[2] * 100, p[1] * 100)


def colour(c):
    return unreal.LinearColor(c[0], c[1], c[2], 1)


# ---- Model ----
def import_model(scene=SCENE, folder='Scene', into=ASSETS):
    lib = unreal.EditorAssetLibrary
    if os.environ.get('STAGE_REUSE') != '1' and lib.does_directory_exist(into):
        lib.delete_directory(into)
    if not lib.does_directory_exist(into):
        source = unreal.InterchangeManager.create_source_data(os.path.join(PROJECT, folder, 'stage.glb'))
        options = unreal.ImportAssetParameters()
        put(options, is_automated=True, replace_existing=True)
        start = time.time()
        unreal.InterchangeManager.get_interchange_manager_scripted().import_asset(into, source, options)
        REPORT.setdefault('import_seconds', {})[folder] = round(time.time() - start, 1)
    meshes = []
    for path in lib.list_assets(into, recursive=True):
        asset = lib.load_asset(path)
        if isinstance(asset, unreal.StaticMesh):
            meshes.append(asset)
    REPORT.setdefault('meshes_and_objects_in_file', {})[folder] = [len(meshes), scene['objects']]
    if not meshes:
        raise RuntimeError(f'The import of {folder} made no meshes.')
    lib.save_directory(into)
    return meshes


def check_axes(meshes):
    """The front of the booth has a known place. If it is somewhere else, the import turned the model."""
    for mesh in meshes:
        if mesh.get_name().startswith('booth_front'):
            box = mesh.get_bounding_box()
            middle, want = (box.min + box.max) * .5, place(SCENE['check']['booth_front'])
            REPORT['booth_front'] = {'is': [middle.x, middle.y, middle.z], 'should_be': [want.x, want.y, want.z]}
            if (middle - want).length() > 5:
                raise RuntimeError(f"The model is turned or scaled: {REPORT['booth_front']}")
            return
    REPORT['not_set'].append('booth_front was not found, so the axes were not checked')


# ---- Scene ----
def build_level(meshes, scene=SCENE, level=LEVEL):
    levels, actors = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem), unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    if unreal.EditorAssetLibrary.does_asset_exist(level):
        levels.load_level('/Engine/Maps/Templates/Template_Default')
        unreal.EditorAssetLibrary.delete_asset(level)
    levels.new_level(level)
    here, full, shadows = unreal.Vector(0, 0, 0), MODE == 'full', int(os.environ.get('STAGE_SHADOWS', '1'))

    for mesh in meshes:
        actor = actors.spawn_actor_from_object(mesh, here)
        actor.set_folder_path('Stage')
        part = actor.static_mesh_component
        put(part, mobility=unreal.ComponentMobility.STATIC)
        if mesh.get_name().startswith('leds_'):  # the lights below already give this light, so the glow must not count twice
            put(part, cast_shadow=False, affect_dynamic_indirect_lighting=False, visible_in_ray_tracing=False)

    for i, light in enumerate(scene['lights']):
        actor = actors.spawn_actor_from_class(unreal.PointLight, place(light['at']))
        actor.set_actor_label(light['name'])
        actor.set_folder_path('LEDs')
        part = actor.point_light_component
        put(part, mobility=unreal.ComponentMobility.MOVABLE, intensity_units=unreal.LightUnits.CANDELAS, use_inverse_squared_falloff=True)
        put(part, attenuation_radius=1200.0, source_radius=light['size'] * 100, volumetric_scattering_intensity=1.0, allow_mega_lights=full, cast_shadows=full or i % shadows == 0)
        part.set_intensity(light['candela'])
        part.set_light_color(colour(light['colour']), True)
    REPORT.setdefault('lights', {})[level] = len(scene['lights'])

    moon = actors.spawn_actor_from_class(unreal.DirectionalLight, here)
    towards = place(scene['moon']['towards'])
    moon.set_actor_rotation(unreal.MathLibrary.find_look_at_rotation(towards, here), False)
    part = moon.light_component
    put(part, mobility=unreal.ComponentMobility.MOVABLE, atmosphere_sun_light=False)
    part.set_intensity(scene['moon']['lux'])
    part.set_light_color(colour(scene['moon']['colour']), True)

    # The night sky: an even glow in the simulator's colour, through the sky light's lower and upper half
    sky, above = actors.spawn_actor_from_class(unreal.SkyLight, here), scene['sky']['above']
    part = sky.light_component
    put(part, mobility=unreal.ComponentMobility.MOVABLE, source_type=unreal.SkyLightSourceType.SLS_SPECIFIED_CUBEMAP, cubemap=unreal.load_asset('/Engine/EngineResources/GrayLightTextureCube'), lower_hemisphere_is_black=False)
    top = max(above)
    part.set_intensity(top * scene['sky']['strength'] * 2)  # the engine's cube map is mid grey
    part.set_light_color(colour([v / top for v in above]))

    fog = actors.spawn_actor_from_class(unreal.ExponentialHeightFog, here)
    put(fog.component, fog_density=.01, fog_height_falloff=.02, fog_inscattering_luminance=colour([v * 4 for v in above]), enable_volumetric_fog=True, volumetric_fog_scattering_distribution=.3, volumetric_fog_extinction_scale=2.0, volumetric_fog_distance=4000.0)

    volume = actors.spawn_actor_from_class(unreal.PostProcessVolume, here)
    put(volume, unbound=True)
    settings = volume.get_editor_property('settings')
    # The simulator multiplies its light by "exposure". One of its units is candelaPerUnit here, and Unreal divides by 1.2.
    bias = math.log2(1.2 * scene['exposure'] / scene['candelaPerUnit']) + float(os.environ.get('STAGE_EXPOSURE', '0'))
    REPORT.setdefault('exposure_steps', {})[level] = round(bias, 3)
    wanted = dict(
        auto_exposure_method=unreal.AutoExposureMethod.AEM_MANUAL, auto_exposure_apply_physical_camera_exposure=False, auto_exposure_bias=bias,
        dynamic_global_illumination_method=unreal.DynamicGlobalIlluminationMethod.LUMEN, reflection_method=unreal.ReflectionMethod.LUMEN,
        lumen_final_gather_quality=2.0, lumen_scene_detail=2.0, lumen_scene_lighting_quality=2.0, mega_lights=full,
        bloom_intensity=.5, motion_blur_amount=0.0, vignette_intensity=0.0)
    for name, value in wanted.items():
        override = 'bOverride_bMegaLights' if name == 'mega_lights' else 'override_' + name  # 5.9 does not know override_mega_lights
        put(settings, **{override: True, name: value})
    volume.set_editor_property('settings', settings)

    cameras = {}
    for name, c in scene['cameras'].items():
        at = place(c['at'])
        camera = actors.spawn_actor_from_class(unreal.CameraActor, at)
        camera.set_actor_rotation(unreal.MathLibrary.find_look_at_rotation(at, place(c['look'])), False)
        camera.set_actor_label('camera_' + name)
        put(camera.camera_component, field_of_view=c['across'], constrain_aspect_ratio=True, aspect_ratio=SCENE['picture'][0] / SCENE['picture'][1])
        cameras[name] = camera
    levels.save_current_level()
    return cameras


# ---- Pictures: one step per frame of the editor, because a picture needs several frames to settle ----
def pictures(cameras):
    levels, wide, high = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem), *SCENE['picture']
    for name, camera in cameras.items():
        levels.pilot_level_actor(camera)
        levels.editor_set_game_view(True)
        note(f'{name}: waiting for shaders and light')
        unreal.AutomationLibrary.finish_loading_before_screenshot()
        for _ in range(400):
            yield
        start = time.time()
        for _ in range(100):
            yield
        seconds = (time.time() - start) / 100
        file = os.path.join(OUT, name + '.png')
        if os.path.exists(file):
            os.remove(file)
        task = unreal.AutomationLibrary.take_high_res_screenshot(wide, high, file, camera=camera, delay=1.0)
        for _ in range(3000):
            yield
            if task.is_task_done() and os.path.exists(file):
                break
        REPORT['pictures'].append({'name': name, 'made': os.path.exists(file), 'editor_frame_ms': round(seconds * 1000, 1)})
        save_report()
        levels.eject_pilot_level_actor()


def finish():
    save_report()
    note('finished, see ' + OUT)
    if os.environ.get('STAGE_KEEP') != '1':
        unreal.EditorPythonScripting.set_keep_python_script_alive(False)  # the editor then closes


def failed():
    REPORT['error'] = traceback.format_exc()
    unreal.log_error(REPORT['error'])
    finish()


def build_places():
    root = os.path.join(PROJECT, 'Places')
    for one in sorted(os.listdir(root)) if os.path.isdir(root) else []:
        if not os.path.exists(os.path.join(root, one, 'scene.json')):
            continue
        with open(os.path.join(root, one, 'scene.json')) as f:
            scene = json.load(f)
        name = re.sub(r'\W+', '_', one)  # as levelName in places.ts
        build_level(import_model(scene, f'Places/{one}', f'/Game/Stage_{name}'), scene, f'/Game/Place_{name}')


def main():
    unreal.EditorPythonScripting.set_keep_python_script_alive(True)
    # Python does not know this class by name in 5.9, only by its path, and its property only by the C++ name
    put(unreal.load_object(None, '/Script/UnrealEd.Default__EditorPerformanceSettings'), bThrottleCPUWhenNotForeground=False)
    console('t.IdleWhenNotForeground 0')
    console('r.Lumen.HardwareRayTracing ' + ('1' if MODE == 'full' else '0'))
    build_places()  # first, because the pictures below are taken in the level that is open
    meshes = import_model()
    check_axes(meshes)
    cameras = build_level(meshes)
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).editor_set_viewport_realtime(True)
    save_report()
    steps = pictures(cameras)
    handle = None

    def tick(_seconds):
        try:
            next(steps)
        except StopIteration:
            unreal.unregister_slate_post_tick_callback(handle)
            finish()
        except Exception:
            unreal.unregister_slate_post_tick_callback(handle)
            failed()

    handle = unreal.register_slate_post_tick_callback(tick)


try:
    main()
except Exception:
    failed()
