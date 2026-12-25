"""The plain out to the horizon with its streets, and the pictures that sky and plain are made of. For level.py."""
import json
import os

import unreal

from rig import PROBLEMS, PROJECT, put

HERE = '/Game/Sky'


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


def pictures():
    """Makes textures of what app.ts has painted into Saved/Sky. StageSky.cpp loads those of the sky by name."""
    packing, sizes = unreal.TextureCompressionSettings, unreal.TextureMipGenSettings
    out = {}
    for name, how in {
        'Noise': dict(compression_settings=packing.TC_GRAYSCALE, mip_gen_settings=sizes.TMGS_SIMPLE_AVERAGE),
        'Galaxy': dict(compression_settings=packing.TC_VECTOR_DISPLACEMENTMAP, mip_gen_settings=sizes.TMGS_NO_MIPMAPS),
        'StreetsNear': dict(compression_settings=packing.TC_VECTOR_DISPLACEMENTMAP, mip_gen_settings=sizes.TMGS_SIMPLE_AVERAGE, address_x=unreal.TextureAddress.TA_CLAMP, address_y=unreal.TextureAddress.TA_CLAMP),
        'StreetsWide': dict(compression_settings=packing.TC_GRAYSCALE, mip_gen_settings=sizes.TMGS_SIMPLE_AVERAGE, address_x=unreal.TextureAddress.TA_CLAMP, address_y=unreal.TextureAddress.TA_CLAMP),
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
    return out


class Sheet:
    """A new material, and the nodes on it."""

    def __init__(self, name, **values):
        fresh(name)
        self.name, self.count = name, 0
        self.material = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, HERE, unreal.Material, unreal.MaterialFactoryNew())
        put(self.material, **values)

    def wire(self, source, target, socket):
        if not unreal.MaterialEditingLibrary.connect_material_expressions(source, '', target, socket):
            PROBLEMS.append(f'{self.name}: could not connect {source.get_name()} to {target.get_name()} {socket}')

    def node(self, kind, wires=(), **values):
        self.count += 1
        made = unreal.MaterialEditingLibrary.create_material_expression(self.material, getattr(unreal, 'MaterialExpression' + kind), -300 * (12 - self.count // 2), 200 * (self.count % 2))
        put(made, **values)
        for socket, source in wires:
            self.wire(source, made, socket)
        return made

    def code(self, text, kind, about, **inputs):
        """A piece of shader code that can use Shaders/Ground.ush."""
        sockets = []
        for name in inputs:
            socket = unreal.CustomInput()
            socket.set_editor_property('input_name', name)
            sockets.append(socket)
        made = self.node('Custom', code=text, output_type=kind, description=about, inputs=sockets, include_file_paths=['/Stage/Ground.ush'])
        for name, source in inputs.items():
            self.wire(source, made, name)
        return made

    def picture(self, texture, kind):
        return self.node('TextureObject', texture=texture, sampler_type=kind)

    def end(self, **results):
        for name, source in results.items():
            if not unreal.MaterialEditingLibrary.connect_material_property(source, '', getattr(unreal.MaterialProperty, 'MP_' + name.upper())):
                PROBLEMS.append(f'{self.name}: could not connect {name}')
        unreal.MaterialEditingLibrary.recompile_material(self.material)
        unreal.EditorAssetLibrary.save_loaded_asset(self.material)
        return self.material


def ground_material(sand, bumps, painted, streets):
    """Shaders/Ground.ush in a material. Everything counts in places on the plain, so that two meshes with it look like one."""
    sheet = Sheet('M_Ground')
    node, code, kinds, output = sheet.node, sheet.code, unreal.MaterialSamplerType, unreal.CustomMaterialOutputType
    # Unreal keeps places in the world in two parts. Shader code wants ordinary numbers
    at, eye = (node('TruncateLWC', (('', node(kind)),)) for kind in ('WorldPosition', 'CameraPositionWS'))
    away = code('return length(At - Eye) / 100;', output.CMOT_FLOAT1, 'Away', At=at, Eye=eye)
    middle, size = '{}, {}'.format(*streets['middle']), '{}, {}'.format(streets['near'], streets['wide'])
    paint = code(f'return GroundPaint(Sand, SandSampler, Noise, NoiseSampler, Sharp, SharpSampler, Wide, WideSampler, float2({middle}), float2({size}), At.xy / 100, Away);', output.CMOT_FLOAT4, 'Paint', At=at, Away=away,
                 Sand=sheet.picture(sand, kinds.SAMPLERTYPE_COLOR), Noise=sheet.picture(painted['Noise'], kinds.SAMPLERTYPE_LINEAR_GRAYSCALE),
                 Sharp=sheet.picture(painted['StreetsNear'], kinds.SAMPLERTYPE_LINEAR_COLOR), Wide=sheet.picture(painted['StreetsWide'], kinds.SAMPLERTYPE_LINEAR_GRAYSCALE))
    results = dict(
        base_color=node('ComponentMask', (('', paint),), r=True, g=True, b=True, a=False),
        roughness=node('Constant', r=1),
        specular=node('Constant', r=0))  # dry sand does not mirror the sky. It would look white towards the horizon
    if bumps:
        close = node('TextureSample', (('UVs', code('return At.xy / 500;', output.CMOT_FLOAT2, 'Tiles', At=at)),), texture=bumps, sampler_type=kinds.SAMPLERTYPE_NORMAL)
        street = node('ComponentMask', (('', paint),), r=False, g=False, b=False, a=True)
        results['normal'] = code('return GroundBumps(Bumps, Street, Away);', output.CMOT_FLOAT3, 'Bumps', Bumps=close, Street=street, Away=away)
    return sheet.end(**results)


def grass_material(colour):
    """Dry grass. StagePlain.cpp puts the shade of a blade where other meshes have their place on the texture. Both sides of a blade face up: Unreal would turn the back to the ground, where no light comes from, and it would be black."""
    sheet = Sheet('M_Grass', two_sided=True, tangent_space_normal=False)
    node = sheet.node
    shade = node('ComponentMask', (('', node('TextureCoordinate')),), r=True, g=False, b=False, a=False)
    return sheet.end(base_color=node('Multiply', (('A', node('Constant3Vector', constant=unreal.LinearColor(*colour, 1))), ('B', shade))), normal=node('VertexNormalWS'), roughness=node('Constant', r=1), specular=node('Constant', r=0))


def plain(ground, painted):
    """Gives the ground round the stage its material, and leaves what StagePlain.cpp needs for the plain out to the horizon and its grass. This editor has no window, and then it spawns no actors."""
    sand, bumps = paint_of(ground), texture_of(ground, 'normal')
    if not sand:
        raise RuntimeError('The ground has no painted texture. Run StageTest/run.sh first.')
    if not bumps:
        PROBLEMS.append('The ground has no bumps')
    with open(os.path.join(PROJECT, 'Saved', 'Sky', 'plain.json')) as f:
        about = json.load(f)
    material = ground_material(sand, bumps, painted, about)
    for i in range(ground.get_num_materials()):
        ground.set_material(i, material)
    grass_material(about['grass'])
    fresh('Plain')
    if not unreal.EditorAssetLibrary.duplicate_asset('/Engine/BasicShapes/Plane', f'{HERE}/Plain'):
        raise RuntimeError('The plain could not be made.')
    unreal.EditorAssetLibrary.save_asset(f'{HERE}/Plain', False)
