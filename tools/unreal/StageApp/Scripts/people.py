"""Real figures with recorded moves for the people round the stage. For level.py.

They are not in the repo. STAGE_PEOPLE is the path of a file that says which there are, and the README has an example. Without it, the app shows its own simple figures.
"""
import json
import os

import unreal

from gait import pace
from rig import PROBLEMS, PROJECT, put

HERE = '/Game/People'  # DefaultGame.ini puts all of it into the app
DATA = os.path.join(PROJECT, 'Content', 'Data', 'people.json')  # StagePeople.cpp reads it
MOMENTS = 121


def own(path, copies):
    """A copy that belongs to the app. The same asset is copied only once."""
    if path not in copies:
        name = f"{path.rsplit('/', 1)[-1].split('.')[0]}_{len(copies) + 1}"
        copies[path] = unreal.load_asset(path) and unreal.EditorAssetLibrary.duplicate_asset(path, f'{HERE}/{name}')
        if not copies[path]:
            raise LookupError(f'{path} is not there')
    return copies[path]


def walking(move, body, feet):
    """Metres a second, measured from the feet."""
    seconds, how = move.get_play_length(), unreal.AnimPoseEvaluationOptions()
    put(how, optional_skeletal_mesh=body)
    places = []
    for i in range(MOMENTS):
        pose = unreal.AnimPoseExtensions.get_anim_pose_at_time(move, min(seconds * i / (MOMENTS - 1), seconds - 1e-4), how)
        root, *at = [unreal.AnimPoseExtensions.get_bone_pose(pose, bone, unreal.AnimPoseSpaces.WORLD).translation for bone in [unreal.AnimPoseExtensions.get_bone_names(pose)[0], *feet]]
        places.append([((p.x - root.x) / 100, (p.y - root.y) / 100, p.z / 100) for p in at])  # some walks carry the root along, and then a foot on the ground does not move
    return pace(places, seconds)


def bring(wanted):
    copies, out = {}, {'figures': [], 'moves': []}
    bodies = [own(path, copies) for path in wanted['figures']]
    for body in bodies:
        if 'nanite' in wanted:
            nanite = body.get_editor_property('nanite_settings')
            put(nanite, enabled=wanted['nanite'])
            put(body, nanite_settings=nanite)
        out['figures'].append(body.get_path_name())
    for one in wanted['moves']:
        move, speed = own(one['asset'], copies), 0
        put(move, force_root_lock=True)  # Crowd.h says where they go. The move may not carry them away as well
        if one['does'] == 'walk':
            speed = walking(move, bodies[0], wanted['feet'])
            if not .3 < speed < 4:
                PROBLEMS.append(f"{one['asset']}: its feet say {speed:.2f} metres a second, which is not a walk")
                speed = 1.4
        out['moves'].append({'asset': move.get_path_name(), 'does': one['does'], 'beats': one.get('beats', 0), 'speed': speed})
    for copy in copies.values():
        unreal.EditorAssetLibrary.save_loaded_asset(copy, False)
    return out


def people():
    """Gives back how many figures and moves there are, for the report."""
    if os.path.exists(DATA):
        os.remove(DATA)
    if not os.environ.get('STAGE_PEOPLE'):
        return None
    try:
        out = bring(json.load(open(os.environ['STAGE_PEOPLE'], encoding='utf8')))
    except (OSError, ValueError, KeyError, LookupError) as e:  # the app works without them
        PROBLEMS.append(f'The simple figures stay, because of STAGE_PEOPLE: {type(e).__name__} {e}')
        return None
    with open(DATA, 'w', encoding='utf8') as f:
        json.dump(out, f, indent=1)
    return {'figures': len(out['figures']), 'moves': [(m['asset'].rsplit('.', 1)[-1], m['does'], round(m['speed'], 2)) for m in out['moves']]}
