"""Makes the level of the app, /Game/Show, from the one that StageBuilder/run.sh and run.sh live have built. app.sh copies that here and starts this script.

The app adds the lights by itself (Source/StageSimulator/StageShow.cpp). Here every shining surface gets its material, the bounced light its settings, and the ground reaches out to the horizon (ground.py).
"""
import json
import os
import sys
import traceback

import unreal

PROJECT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
sys.path.insert(0, os.path.join(PROJECT, 'StageBuilder', 'Scripts'))
from rig import PROBLEMS, bounced_light, put
from tuning import choose

sys.path.insert(0, os.path.join(PROJECT, 'Scripts'))
from ground import REPAIRED, animals, crowd, paint_of, pictures, plain, sparkle, tent, textiles, wood, worms

SCENE = json.load(open(os.path.join(PROJECT, 'StageBuilder', 'Scene', 'scene.json')))
REPORT = {'problems': PROBLEMS}


def shining(number, about, texture):
    """A material that shines with the LED picture. The app finds it by its name, Live_<number>."""
    library, path = unreal.MaterialEditingLibrary, f'/Game/Live/Live_{number}'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    material = unreal.AssetToolsHelpers.get_asset_tools().create_asset(f'Live_{number}', '/Game/Live', unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    library.set_material_instance_parent(material, unreal.load_asset('/Game/Stage/M_LiveLight'))
    for parameter, value in zip(('Own', 'Through', 'Below'), about['shine']):
        library.set_material_instance_scalar_parameter_value(material, parameter, value)
    library.set_material_instance_vector_parameter_value(material, 'Tint', unreal.LinearColor(*about['paint'], 1))
    if texture:
        library.set_material_instance_texture_parameter_value(material, 'Paint', texture)
    library.update_material_instance(material)
    unreal.EditorAssetLibrary.save_loaded_asset(material)
    return material


def main():
    levels, actors = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem), unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    levels.new_level_from_template('/Game/Show', '/Game/StageBuilder')
    painted = pictures()
    textiles()
    sparkle()
    crowd()
    animals()
    worms(painted['Noise'])
    wood(painted['Noise'])
    materials, missing, cloth = {}, dict(SCENE['live']['shines']), None
    for actor in actors.get_all_level_actors():
        if isinstance(actor, (unreal.PointLight, unreal.CameraActor)):
            actors.destroy_actor(actor)
        elif isinstance(actor, unreal.PostProcessVolume):
            bounced_light(actor, choose(os.environ.get('STAGE_TUNING')).update)
        elif isinstance(actor, unreal.DirectionalLight):
            put(actor.light_component, dynamic_shadow_distance_movable_light=8000.0)  # centimetres. The stage is 30 metres long, and shadows are finer when they need not reach further
        elif isinstance(actor, unreal.StaticMeshActor):
            part = actor.static_mesh_component
            name = part.static_mesh.get_name().lower()
            paint = paint_of(part)
            if name.startswith('ground'):
                plain(part, painted)
                continue
            if name.startswith('tent_'):
                cloth = cloth or tent(paint)
                for i in range(part.get_num_materials()):
                    part.set_material(i, cloth)
                continue
            if name.startswith('lantern_flame'):  # Shaders/Candle.ush already gives its light
                put(part, affect_dynamic_indirect_lighting=False)
            about = {'shine': [.9, 0, 0], 'paint': [.03, .027, .025], 'textured': False} if name.startswith('leds_') else missing.pop(name, None)
            if not about:
                continue
            texture = paint if about['textured'] else None
            if about['textured'] and not texture:
                PROBLEMS.append(f'{name}: its painted texture was not found')
            key = (*about['shine'], *about['paint'], texture and texture.get_path_name())
            if key not in materials:
                materials[key] = shining(len(materials) + 1, about, texture)
            for i in range(part.get_num_materials()):
                part.set_material(i, materials[key])
            put(part, affect_dynamic_indirect_lighting=False)  # the light sources already give this light, so the glow must not count twice
    if not cloth:
        PROBLEMS.append('The level has no tent to show a video on')
    if missing:
        PROBLEMS.append('Not in the level, run StageBuilder/run.sh first: ' + ', '.join(missing))
    REPORT['materials'], REPORT['paint_taken_for_bumps'] = len(materials), REPAIRED
    if not levels.save_current_level():
        raise RuntimeError('The level was not saved.')


try:
    main()
except Exception:
    REPORT['error'] = traceback.format_exc()
    unreal.log_error(REPORT['error'])
os.makedirs(os.path.join(PROJECT, 'Saved'), exist_ok=True)
with open(os.path.join(PROJECT, 'Saved', 'level.json'), 'w') as f:
    json.dump(REPORT, f, indent=1)
