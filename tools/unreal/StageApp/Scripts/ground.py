"""The plain out to the horizon, and the pictures that the sky is made of. For level.py."""
import os

import unreal

from rig import PROBLEMS, PROJECT, put

HERE = '/Game/Sky'
WIDE = 20000  # metres from edge to edge


def texture_of(part, kind):
    """The texture that the import gave a mesh: basecolor or normal."""
    library, material = unreal.MaterialEditingLibrary, part.get_material(0)
    for name in library.get_texture_parameter_names(material):
        if kind in str(name).lower().replace(' ', '').replace('_', ''):
            return library.get_material_instance_texture_parameter_value(material, name)
    return None


def paint_of(part):
    """The painted texture of a mesh."""
    return texture_of(part, 'basecolor')


def fresh(name):
    path = f'{HERE}/{name}'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    return path


def sky_pictures():
    """Makes textures of what app.ts has painted into Saved/Sky. StageSky.cpp loads them by name. Gives back the noise."""
    packing, sizes = unreal.TextureCompressionSettings, unreal.TextureMipGenSettings
    out = {}
    for name, how in {
        'Noise': dict(compression_settings=packing.TC_GRAYSCALE, mip_gen_settings=sizes.TMGS_SIMPLE_AVERAGE),
        'Galaxy': dict(compression_settings=packing.TC_VECTOR_DISPLACEMENTMAP, mip_gen_settings=sizes.TMGS_NO_MIPMAPS),
    }.items():
        fresh(name)
        task = unreal.AssetImportTask()
        put(task, filename=os.path.join(PROJECT, 'Saved', 'Sky', name + '.png'), destination_path=HERE, destination_name=name, automated=True, replace_existing=True, save=False)
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        texture = unreal.load_asset(f'{HERE}/{name}')
        if not texture:
            raise RuntimeError(f'Saved/Sky/{name}.png could not be imported')
        put(texture, srgb=False, never_stream=True, **how)  # numbers, not colours
        unreal.EditorAssetLibrary.save_loaded_asset(texture)
        out[name] = texture
    return out['Noise']


def ground_material(sand, bumps, noise):
    """Shaders/Ground.ush in a material. Everything counts in places on the plain, so that two meshes with it look like one."""
    library = unreal.MaterialEditingLibrary
    fresh('M_Ground')
    material = unreal.AssetToolsHelpers.get_asset_tools().create_asset('M_Ground', HERE, unreal.Material, unreal.MaterialFactoryNew())
    row = [0]

    def node(kind, inputs=(), **values):
        row[0] += 1
        made = library.create_material_expression(material, getattr(unreal, 'MaterialExpression' + kind), -300 * (10 - row[0] // 2), 200 * (row[0] % 2))
        put(made, **values)
        for socket, source in inputs:
            if not library.connect_material_expressions(source, '', made, socket):
                PROBLEMS.append(f'M_Ground: could not connect {source.get_name()} to {made.get_name()} {socket}')
        return made

    def code(text, kind, about, **inputs):
        sockets = []
        for name in inputs:
            socket = unreal.CustomInput()
            socket.set_editor_property('input_name', name)
            sockets.append(socket)
        made = node('Custom', code=text, output_type=kind, description=about, inputs=sockets, include_file_paths=['/Stage/Ground.ush'])
        for name, source in inputs.items():
            if not library.connect_material_expressions(source, '', made, name):
                PROBLEMS.append(f'M_Ground: could not connect {source.get_name()} to {about} {name}')
        return made

    kinds, output = unreal.MaterialSamplerType, unreal.CustomMaterialOutputType
    # Unreal keeps places in the world in two parts. Shader code wants ordinary numbers
    at, eye = (node('TruncateLWC', (('', node(kind)),)) for kind in ('WorldPosition', 'CameraPositionWS'))
    away = code('return length(At - Eye) / 100;', output.CMOT_FLOAT1, 'Away', At=at, Eye=eye)
    paint = code('return GroundPaint(Sand, SandSampler, Noise, NoiseSampler, At.xy / 100, Away);', output.CMOT_FLOAT3, 'Paint', At=at, Away=away,
                 Sand=node('TextureObject', texture=sand, sampler_type=kinds.SAMPLERTYPE_COLOR), Noise=node('TextureObject', texture=noise, sampler_type=kinds.SAMPLERTYPE_LINEAR_GRAYSCALE))
    library.connect_material_property(paint, '', unreal.MaterialProperty.MP_BASE_COLOR)
    library.connect_material_property(node('Constant', r=1), '', unreal.MaterialProperty.MP_ROUGHNESS)
    if bumps:
        close = node('TextureSample', (('UVs', code('return At.xy / 500;', output.CMOT_FLOAT2, 'Tiles', At=at)),), texture=bumps, sampler_type=kinds.SAMPLERTYPE_NORMAL)
        flat = code('return lerp(Bumps, float3(0, 0, 1), GroundStep(7, 34, Away));', output.CMOT_FLOAT3, 'Bumps', Bumps=close, Away=away)
        library.connect_material_property(flat, '', unreal.MaterialProperty.MP_NORMAL)
    library.recompile_material(material)
    unreal.EditorAssetLibrary.save_loaded_asset(material)
    return material


def plain(ground, noise):
    """Gives the ground round the stage its material, and lays the same out to the horizon."""
    sand, bumps = paint_of(ground), texture_of(ground, 'normal')
    if not sand:
        raise RuntimeError('The ground has no painted texture. Run StageTest/run.sh first.')
    if not bumps:
        PROBLEMS.append('The ground has no bumps')
    material = ground_material(sand, bumps, noise)
    for i in range(ground.get_num_materials()):
        ground.set_material(i, material)
    # Two centimetres lower. The ground of the model stays for the bounced light, which would find such a large plane too coarse
    actor = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).spawn_actor_from_object(unreal.load_asset('/Engine/BasicShapes/Plane'), unreal.Vector(0, 0, -2))
    actor.set_actor_label('plain')
    actor.set_actor_scale3d(unreal.Vector(WIDE, WIDE, 1))
    part = actor.static_mesh_component
    put(part, mobility=unreal.ComponentMobility.STATIC, cast_shadow=False, affect_dynamic_indirect_lighting=False, affect_distance_field_lighting=False)
    part.set_material(0, material)
