"""What live.py and speed.py both do in Unreal: put the lights of tuning.py into the level and set how they shine."""
import os

import unreal

PROJECT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
PATCH = os.path.join(PROJECT, '..', '..', '..', '..', 'events', 'afrikaburn-2027', 'stages', 'why-not', 'exports', 'pixel-positions.json')
PROBLEMS = []


def console(command):
    unreal.SystemLibrary.execute_console_command(None, command)


def put(thing, **values):
    for name, value in values.items():
        try:
            thing.set_editor_property(name, value)
        except Exception as e:
            PROBLEMS.append(f'{type(thing).__name__}.{name}: {str(e)[:160]}')


def place(p):
    """Metres with y up to centimetres with z up."""
    return unreal.Vector(p[0] * 100, p[2] * 100, p[1] * 100)


def spawn(lights, folder):
    """One point light for each light, still dark and hidden. Gives back their components in the same order."""
    actors, parts = unreal.get_editor_subsystem(unreal.EditorActorSubsystem), []
    for light in lights:
        actor = actors.spawn_actor_from_class(unreal.PointLight, place(light['at']))
        actor.set_actor_label(f"{folder}_{light['name']}")
        actor.set_folder_path(folder)
        part = actor.point_light_component
        put(part, mobility=unreal.ComponentMobility.MOVABLE, intensity_units=unreal.LightUnits.CANDELAS, source_radius=light['size'] * 100, cast_shadows=False)
        part.set_intensity(0)
        part.set_visibility(False)
        parts.append(part)
    return parts


def arrange(parts, lights):
    """Reach and shadows as tuning.py has worked them out for these lights."""
    for part, light in zip(parts, lights):
        part.set_attenuation_radius(light['reach'])
        part.set_cast_shadows(light['shadow'])


def bounced_light(volume, speed, detail=1.0, on=True):
    """Lumen in software. speed: how quickly bounced light follows the LEDs, from 1 to 4."""
    settings, gi, reflections = volume.get_editor_property('settings'), unreal.DynamicGlobalIlluminationMethod, unreal.ReflectionMethod
    for key, value in dict(dynamic_global_illumination_method=gi.LUMEN if on else gi.NONE, reflection_method=reflections.LUMEN if on else reflections.NONE, lumen_final_gather_quality=detail, lumen_scene_detail=detail, lumen_scene_lighting_quality=detail,
                           lumen_scene_lighting_update_speed=speed, lumen_final_gather_lighting_update_speed=speed).items():
        put(settings, **{'override_' + key: True, key: value})
    volume.set_editor_property('settings', settings)


def full_speed():
    """In the background the editor runs at 3 frames a second, unless this is off."""
    put(unreal.load_object(None, '/Script/UnrealEd.Default__EditorPerformanceSettings'), bThrottleCPUWhenNotForeground=False)
    for c in ('r.VSync 0', 't.IdleWhenNotForeground 0', 'r.Editor.Viewport.ScreenPercentageMode.RealTime 0'):
        console(c)
