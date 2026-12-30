"""The plain out to the horizon with its streets, mirror balls and flames, the cloth of the tent, the people, the animals, the sandworms, and the pictures that sky and plain are made of. For level.py."""
import json
import os

import unreal

from rig import PROBLEMS, PROJECT, put

HERE = '/Game/Sky'
PEOPLE = 112  # CrowdRows in Crowd.h: the people and the dancers of a theme
ANIMALS = 16  # AnimalsMost in Animals.h
WORMS = 10  # the one beside the stage with those of FAR in the page's worms.ts


def texture_of(part, kind):
    """The texture that the import gave a mesh: basecolor or normal."""
    library, material = unreal.MaterialEditingLibrary, part.get_material(0)
    for name in library.get_texture_parameter_names(material):
        if kind in str(name).lower().replace(' ', '').replace('_', ''):
            return library.get_material_instance_texture_parameter_value(material, name)
    return None


REPAIRED = []


def paint_of(part):
    """The painted texture of a mesh. Unreal guesses from a picture whether it shows bumps, and took the paint of the blue umbrellas for that. It then has no blue, and they were green."""
    texture, packing = texture_of(part, 'basecolor'), unreal.TextureCompressionSettings
    if texture and texture.get_editor_property('compression_settings') == packing.TC_NORMALMAP:
        put(texture, compression_settings=packing.TC_DEFAULT, srgb=True, lod_group=unreal.TextureGroup.TEXTUREGROUP_WORLD)
        unreal.EditorAssetLibrary.save_loaded_asset(texture)
        REPAIRED.append(texture.get_name())
    return texture


def fresh(name):
    path = f'{HERE}/{name}'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    return path


def picture(name, **how):
    """Makes a texture of a picture that app.ts has painted into Saved/Sky."""
    fresh(name)
    task = unreal.AssetImportTask()
    put(task, filename=os.path.join(PROJECT, 'Saved', 'Sky', name + '.png'), destination_path=HERE, destination_name=name, automated=True, replace_existing=True, save=False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    texture = unreal.load_asset(f'{HERE}/{name}')
    if not texture:
        raise RuntimeError(f'Saved/Sky/{name}.png could not be imported')
    put(texture, never_stream=True, **how)
    unreal.EditorAssetLibrary.save_loaded_asset(texture)
    return texture


def textiles():
    """The carpets of the themes. StageTextiles.cpp loads them by name and gives them to the carpets on the stage."""
    for name in json.load(open(os.path.join(PROJECT, 'Saved', 'Sky', 'textiles.json'))):
        picture(name, srgb=True, compression_settings=unreal.TextureCompressionSettings.TC_DEFAULT, mip_gen_settings=unreal.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE, lod_group=unreal.TextureGroup.TEXTUREGROUP_WORLD)


def pictures():
    """The pictures that sky and plain are made of. StageSky.cpp loads those of the sky by name."""
    packing, sizes = unreal.TextureCompressionSettings, unreal.TextureMipGenSettings
    out = {}
    for name, how in {
        'Noise': dict(compression_settings=packing.TC_GRAYSCALE, mip_gen_settings=sizes.TMGS_SIMPLE_AVERAGE),
        'Galaxy': dict(compression_settings=packing.TC_VECTOR_DISPLACEMENTMAP, mip_gen_settings=sizes.TMGS_NO_MIPMAPS),
        'StreetsNear': dict(compression_settings=packing.TC_VECTOR_DISPLACEMENTMAP, mip_gen_settings=sizes.TMGS_SIMPLE_AVERAGE, address_x=unreal.TextureAddress.TA_CLAMP, address_y=unreal.TextureAddress.TA_CLAMP),
        'Symbols': dict(compression_settings=packing.TC_GRAYSCALE, mip_gen_settings=sizes.TMGS_NO_MIPMAPS, address_x=unreal.TextureAddress.TA_CLAMP, address_y=unreal.TextureAddress.TA_CLAMP),
        'StreetsWide': dict(compression_settings=packing.TC_GRAYSCALE, mip_gen_settings=sizes.TMGS_SIMPLE_AVERAGE, address_x=unreal.TextureAddress.TA_CLAMP, address_y=unreal.TextureAddress.TA_CLAMP),
        'NoStreetsNear': dict(compression_settings=packing.TC_VECTOR_DISPLACEMENTMAP, mip_gen_settings=sizes.TMGS_NO_MIPMAPS),
        'NoStreetsWide': dict(compression_settings=packing.TC_GRAYSCALE, mip_gen_settings=sizes.TMGS_NO_MIPMAPS),
    }.items():
        out[name] = picture(name, srgb=False, **how)  # numbers, not colours
    return out


def shape(simple, name):
    """One of Unreal's simple shapes, one metre wide, for the app to load by name."""
    fresh(name)
    if not unreal.EditorAssetLibrary.duplicate_asset(f'/Engine/BasicShapes/{simple}', f'{HERE}/{name}'):
        raise RuntimeError(f'{name} could not be made.')
    unreal.EditorAssetLibrary.save_asset(f'{HERE}/{name}', False)


class Sheet:
    """A new material, and the nodes on it."""

    def __init__(self, name, **values):
        fresh(name)
        self.name, self.count = name, 0
        self.material = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, HERE, unreal.Material, unreal.MaterialFactoryNew())
        put(self.material, **values)

    def wire(self, source, target, *sockets):
        """sockets: the names that the socket may have."""
        if not any(unreal.MaterialEditingLibrary.connect_material_expressions(source, '', target, socket) for socket in sockets):
            PROBLEMS.append(f'{self.name}: could not connect {source.get_name()} to {target.get_name()} {sockets[0]}')

    def node(self, kind, wires=(), **values):
        self.count += 1
        made = unreal.MaterialEditingLibrary.create_material_expression(self.material, getattr(unreal, 'MaterialExpression' + kind), -300 * (12 - self.count // 2), 200 * (self.count % 2))
        put(made, **values)
        for socket, source in wires:
            self.wire(source, made, socket)
        return made

    def code(self, text, kind, about, file='Ground', **inputs):
        """A piece of shader code that can use a file in Shaders, or None."""
        sockets = []
        for name in inputs:
            socket = unreal.CustomInput()
            socket.set_editor_property('input_name', name)
            sockets.append(socket)
        made = self.node('Custom', code=text, output_type=kind, description=about, inputs=sockets, include_file_paths=[f'/Stage/{file}.ush'] if file else [])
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


def ground_material(sand, bumps, painted, streets, name='M_Ground', tint=None):
    """Shaders/Ground.ush in a material. Everything counts in places on the plain, so that two meshes with it look like one. tint: the colour that another stage gives its ground."""
    sheet = Sheet(name)
    node, code, kinds, output = sheet.node, sheet.code, unreal.MaterialSamplerType, unreal.CustomMaterialOutputType
    # Unreal keeps places in the world in two parts. Shader code wants ordinary numbers
    at, eye = (node('TruncateLWC', (('', node(kind)),)) for kind in ('WorldPosition', 'CameraPositionWS'))
    away = code('return length(At - Eye) / 100;', output.CMOT_FLOAT1, 'Away', At=at, Eye=eye)
    middle, size = '{}, {}'.format(*streets['middle']), '{}, {}'.format(streets['near'], streets['wide'])
    paint = code(f'return GroundPaint(Sand, SandSampler, Noise, NoiseSampler, Sharp, SharpSampler, Wide, WideSampler, float2({middle}), float2({size}), At.xy / 100, Away);', output.CMOT_FLOAT4, 'Paint', At=at, Away=away,
                 Sand=sheet.picture(sand, kinds.SAMPLERTYPE_COLOR), Noise=sheet.picture(painted['Noise'], kinds.SAMPLERTYPE_LINEAR_GRAYSCALE),
                 Sharp=sheet.picture(painted['StreetsNear'], kinds.SAMPLERTYPE_LINEAR_COLOR), Wide=sheet.picture(painted['StreetsWide'], kinds.SAMPLERTYPE_LINEAR_GRAYSCALE))
    base = node('ComponentMask', (('', paint),), r=True, g=True, b=True, a=False)
    if tint:
        base = node('Multiply', (('A', base), ('B', node('Constant3Vector', constant=unreal.LinearColor(*tint, 1)))))
    results = dict(
        base_color=base,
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


def sea_material(sand, bumps, painted):
    """Shaders/Sea.ush in a material: the island of a theme and the sea round it. StagePlain.cpp puts it in the place of the ground and gives it the sky, the lights and the time. What the water mirrors shines by itself."""
    sheet = Sheet('M_Sea')
    node, code, kinds, output = sheet.node, sheet.code, unreal.MaterialSamplerType, unreal.CustomMaterialOutputType
    at, eye = (node('TruncateLWC', (('', node(kind)),)) for kind in ('WorldPosition', 'CameraPositionWS'))
    away = code('return length(At - Eye) / 100;', output.CMOT_FLOAT1, 'Away', None, At=at, Eye=eye)
    seconds = node('ScalarParameter', parameter_name='Seconds')
    noise = sheet.picture(painted['Noise'], kinds.SAMPLERTYPE_LINEAR_GRAYSCALE)
    tiles = code('return At.xy / 500;', output.CMOT_FLOAT2, 'Tiles', None, At=at)
    grain = node('TextureSample', (('UVs', tiles),), texture=sand, sampler_type=kinds.SAMPLERTYPE_COLOR)
    vector = {name: node('VectorParameter', parameter_name=name) for name in ('IsleA', 'IsleB', 'Zenith', 'Near', 'Far', 'SunWay', 'KeyWay', 'Key', *(f'Lamp{i}' for i in range(7)), *(f'Light{i}' for i in range(7)), *(f'Fire{i}' for i in range(4)), *(f'Burns{i}' for i in range(4)))}
    own = lambda *names: {name: vector[name] for name in names}
    paint = code('const float2 Here = At.xy / 100;\nreturn SeaPaint(Noise, NoiseSampler, Grain, max(SeaLand(Here, IsleA), SeaLand(Here, IsleB)), Here, Seconds, Away);', output.CMOT_FLOAT4, 'Paint', 'Sea', At=at, Away=away, Seconds=seconds, Noise=noise, Grain=grain, **own('IsleA', 'IsleB'))
    faces = code('return SeaWaves(Noise, NoiseSampler, At.xy / 100, Seconds, Away);', output.CMOT_FLOAT3, 'Waves', 'Sea', At=at, Away=away, Seconds=seconds, Noise=noise)
    mirrors = code('return SeaMirrors(normalize(At.xzy - Eye.xzy), Faces) * Paint.w;', output.CMOT_FLOAT1, 'Mirrors', 'Sea', At=at, Eye=eye, Faces=faces, Paint=paint)
    shows = code('\n'.join((
        'const float3 Up = SeaBounce(normalize(At.xzy - Eye.xzy), Faces), Here = At.xzy / 100;',
        'float3 C = SeaSky(Up, Zenith, Near, Far, SunWay, KeyWay, Key);',
        *(f'C += SeaGlint(Here, Up, Lamp{i}, Light{i});' for i in range(7)),
        *(f'C += SeaFire(Up, float4(Fire{i}, Burns{i}.z), Burns{i}.x, Burns{i}.y);' for i in range(4)),
        'return C * Mirrors * Candela;')), output.CMOT_FLOAT3, 'Shows', 'Sea', At=at, Eye=eye, Faces=faces, Mirrors=mirrors, Candela=node('ScalarParameter', parameter_name='Candela', default_value=10.0), **own(*(name for name in vector if not name.startswith('Isle'))))
    results = dict(
        base_color=code('return Paint.xyz * (1 - Mirrors);', output.CMOT_FLOAT3, 'Bare', None, Paint=paint, Mirrors=mirrors),
        emissive_color=shows, roughness=node('Constant', r=1), specular=node('Constant', r=0))
    if bumps:
        close = node('TextureSample', (('UVs', tiles),), texture=bumps, sampler_type=kinds.SAMPLERTYPE_NORMAL)
        results['normal'] = code('return lerp(GroundBumps(Bumps, 0, Away), float3(0, 0, 1), Paint.w);', output.CMOT_FLOAT3, 'Bumps', 'Ground', Bumps=close, Paint=paint, Away=away)
    sheet.end(**results)


def growth_material(rise):
    """Trees, gates, lanterns and podiums of a theme. The last number of a corner says what it does, see Growth in packages/core/src/island.ts: it goes with the wind, shines, shines when its turn comes, or flies up. rise: how far and how long. StagePlain.cpp puts their colour, and how far a corner goes with the wind, where other meshes have their places on a texture. It moves and shines as on the page, in packages/renderer/src/materials.ts."""
    sheet = Sheet('M_Growth', two_sided=True)
    node, output, at = sheet.node, unreal.CustomMaterialOutputType, sheet.node('PreSkinnedPosition')
    first, second = (node('TextureCoordinate', coordinate_index=i) for i in range(2))
    clock = node('ScalarParameter', parameter_name='Seconds')
    far = f"const float Air = Second.y - 2, Along = frac(Air + Seconds / {rise['seconds']});\n"
    shines = far + '\n'.join((
        'const float Turn = -Second.y - 2;',
        'const float Much = Air > -.5f ? smoothstep(0, .03f, Along) * (1 - smoothstep(.75f, 1, Along)) : Turn > -.5f ? .14f + .86f * pow(.5f + .5f * cos(6.28318f * (Turn - Seconds * .3f)), 3) : max(-Second.y, 0);',
        'return float3(First, Second.x) * Much * 2.2f * Candela;'))
    flies = f"if (Air > -.5f) return 100 * float3(1.5f * sin(Seconds * .11f + Air * 40), 1.5f * cos(Seconds * .09f + Air * 70), (Along - Air) * {rise['high']});\n"
    sheet.end(
        base_color=sheet.code('return float3(First, Second.x);', output.CMOT_FLOAT3, 'Paint', None, First=first, Second=second),
        emissive_color=sheet.code(shines, output.CMOT_FLOAT3, 'Shines', None, First=first, Second=second, Seconds=clock, Candela=node('ScalarParameter', parameter_name='Candela', default_value=10.0)),
        world_position_offset=sheet.code(far + flies + 'const float3 P = At / 100;\nreturn max(Second.y, 0) * 100 * float3(.16f * sin(Seconds * .9f + P.x * .5f + P.y * .3f), .12f * sin(Seconds * .7f + P.y * .6f), .07f * sin(Seconds * 2.3f + P.x * 3));', output.CMOT_FLOAT3, 'Wind', None, At=at, Second=second, Seconds=clock),
        roughness=node('Constant', r=.8))


def plain(ground, painted):
    """Gives the ground round the stage its material, and leaves what StagePlain.cpp needs for the plain out to the horizon and its grass. This editor has no window, and then it spawns no actors."""
    sand, bumps = paint_of(ground), texture_of(ground, 'normal')
    if not sand:
        raise RuntimeError('The ground has no painted texture. Run StageBuilder/run.sh first.')
    if not bumps:
        PROBLEMS.append('The ground has no bumps')
    with open(os.path.join(PROJECT, 'Saved', 'Sky', 'plain.json')) as f:
        about = json.load(f)
    material = ground_material(sand, bumps, painted, about)
    for i in range(ground.get_num_materials()):
        ground.set_material(i, material)
    grass_material(about['grass'])
    sea_material(sand, bumps, painted)
    growth_material(about['rise'])
    shape('Plane', 'Plain')


def place_ground(ground, painted, about):
    """The ground of a stage under Fun, without the streets of the city. StagePlain.cpp loads it by name for the plain out to the horizon."""
    sand, bumps = paint_of(ground), texture_of(ground, 'normal')
    if not sand:
        raise RuntimeError(f"The ground of {about['folder']} has no painted texture.")
    with open(os.path.join(PROJECT, 'Saved', 'Sky', 'plain.json')) as f:
        streets = json.load(f)
    material = ground_material(sand, bumps, {**painted, 'StreetsNear': painted['NoStreetsNear'], 'StreetsWide': painted['NoStreetsWide']}, streets, f"M_Ground_{about['folder']}", about['floor'])
    for i in range(ground.get_num_materials()):
        ground.set_material(i, material)


def many_material():
    """Trees, bushes and grass round a stage under Fun: one shape stands in many places, each kind in one colour. StageTrees.cpp gives it that."""
    sheet = Sheet('M_Many', two_sided=True, used_with_instanced_static_meshes=True)
    return sheet.end(base_color=sheet.node('VectorParameter', parameter_name='Paint', default_value=unreal.LinearColor(.2, .2, .1, 1)), roughness=sheet.node('Constant', r=1), specular=sheet.node('Constant', r=0))


def sparkle():
    """What StageSparkle.cpp needs: a mirror ball that shines by itself with what Shaders/Mirror.ush sees in each of its small mirrors, the string it hangs from, the flame of a candle and the glow round it."""
    with open(os.path.join(PROJECT, 'Saved', 'Sky', 'sparkle.json')) as f:
        about = json.load(f)
    sheet = Sheet('M_Mirror', shading_model=unreal.MaterialShadingModel.MSM_UNLIT)
    node, output = sheet.node, unreal.CustomMaterialOutputType
    at, eye = (node('TruncateLWC', (('', node(kind)),)) for kind in ('WorldPosition', 'CameraPositionWS'))
    zones = [f'Zone{i}' for i in range(about['zones'])]
    light = {name: node('VectorParameter', parameter_name=name) for name in (*zones, 'Sky', 'Ground', 'Under', 'KeyWay', 'Key')}
    own = dict(use_custom_primitive_data=True)  # every ball has its own numbers there: x, y and z of its middle, then its number
    text = '\n'.join((
        f'const float3 uC[{len(zones)}] = {{' + ', '.join(zones) + '};',
        'const float3 w = At.xzy / 100;',
        'const FMirror M = MirrorAt(w, Eye.xzy / 100, Middle, Number, Spin);',
        'const float h2 = M.Other;',
        'float3 c = MirrorDay(M, Sky, Ground, Under, normalize(KeyWay), Key);',
        about['mirrors'],
        'return MirrorEnd(M, c) * Candela;'))
    shows = sheet.code(text, output.CMOT_FLOAT3, 'Mirrors', 'Mirror', At=at, Eye=eye, Middle=node('VectorParameter', parameter_name='Middle', primitive_data_index=0, **own), Number=node('ScalarParameter', parameter_name='Number', primitive_data_index=3, **own),
                       Spin=node('ScalarParameter', parameter_name='Spin'), Candela=node('ScalarParameter', parameter_name='Candela', default_value=10.0), **light)
    sheet.end(emissive_color=shows)
    shape('Sphere', 'Ball')
    rope = Sheet('M_String')
    rope.end(base_color=rope.node('Constant3Vector', constant=unreal.LinearColor(*about['string'], 1)), roughness=rope.node('Constant', r=1))
    shape('Cylinder', 'String')
    fire = Sheet('M_Flame', shading_model=unreal.MaterialShadingModel.MSM_UNLIT)
    fire.end(emissive_color=fire.node('Multiply', (('A', fire.node('Constant3Vector', constant=unreal.LinearColor(*about['flame'], 1))), ('B', fire.node('ScalarParameter', parameter_name='Candela', default_value=10.0)))))
    glow = Sheet('M_Glow', shading_model=unreal.MaterialShadingModel.MSM_UNLIT, blend_mode=unreal.BlendMode.BLEND_ADDITIVE)
    glow.end(emissive_color=glow.code('return Light * CandleGlow(length(At - .5f) * Wide);', output.CMOT_FLOAT3, 'Glow', 'Candle', At=glow.node('TextureCoordinate'), Wide=glow.node('ScalarParameter', parameter_name='Wide', default_value=.3), Light=glow.node('VectorParameter', parameter_name='Light')))


def tent(cloth):
    """The cloth of the tent. Its inner side shines with the video of the light demo, and some of the sun comes through. The code for the video is the page's own, StageTent.cpp gives it its numbers. cloth: the painted texture."""
    with open(os.path.join(PROJECT, 'Saved', 'Sky', 'tent.json')) as f:
        about = json.load(f)
    if not cloth:
        raise RuntimeError('The tent has no painted texture. Run StageBuilder/run.sh first.')
    sheet = Sheet('M_Tent', two_sided=True)
    node = sheet.node
    paint = node('Multiply', (('A', node('TextureSample', texture=cloth)), ('B', node('Constant3Vector', constant=unreal.LinearColor(*about['paint'], 1)))))
    text = '\n'.join((
        'const float3 vW = At.xzy / 100;',  # the names of the page
        'const float3 uP[3] = {First, Second, Third};',
        'const float uT = Flowed;',
        about['video'],
        'const float3 Out = Normal.xzy * Side;',  # towards the camera
        f'const float Through = max(dot(-Out, KeyWay), 0) * {about["sun"]:.4f} / 3.14159265f;',
        'return ((Side > 0 ? Strength : 0) * c + Key * Through) * Paint * Candela;'))
    colours = {name: node('VectorParameter', parameter_name=name) for name in ('First', 'Second', 'Third', 'KeyWay', 'Key')}
    shows = sheet.code(text, unreal.CustomMaterialOutputType.CMOT_FLOAT3, 'Video', None, At=node('TruncateLWC', (('', node('WorldPosition')),)), Normal=node('VertexNormalWS'), Side=node('TwoSidedSign'), Paint=paint,
                       Flowed=node('ScalarParameter', parameter_name='Flowed'), Strength=node('ScalarParameter', parameter_name='Strength'), Candela=node('ScalarParameter', parameter_name='Candela', default_value=10.0), **colours)
    return sheet.end(base_color=paint, roughness=node('Constant', r=.95), emissive_color=shows)


def wood(noise):
    """The planks of the heart that StageFire.cpp builds on the playa. noise: the texture."""
    sheet, output = Sheet('M_Wood'), unreal.CustomMaterialOutputType
    node, code, grey = sheet.node, sheet.code, dict(sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE, texture=noise)
    at = node('TruncateLWC', (('', node('WorldPosition')),))
    coarse = node('TextureSample', (('UVs', code('return float2(At.x + At.z, At.y - At.z) * .0021f;', output.CMOT_FLOAT2, 'Coarse', None, At=at)),), **grey)
    fine = node('TextureSample', (('UVs', code('return float2(At.x + At.z * .7f, At.y - At.z * .9f) * .0113f;', output.CMOT_FLOAT2, 'Fine', None, At=at)),), **grey)
    sheet.end(
        base_color=code('return WoodPaint(Own.x, At.z / 100, Coarse.r, Fine.r);', output.CMOT_FLOAT3, 'Paint', 'Wood', Own=node('TextureCoordinate'), At=at, Coarse=coarse, Fine=fine),
        emissive_color=code('return WoodGlow(At.z / 100, Coarse.r, Fine.r, Flicker) * Candela;', output.CMOT_FLOAT3, 'Embers', 'Wood', At=at, Coarse=coarse, Fine=fine,
                            Flicker=node('ScalarParameter', parameter_name='Flicker', default_value=1.0), Candela=node('ScalarParameter', parameter_name='Candela', default_value=10.0)),
        roughness=node('Constant', r=.95),
        specular=node('Constant', r=.1))


def moved(name, **values):
    """A material that bends one shape for each of those who have a row in Table, see MovedMesh.h. Gives back the sheet, what its code needs to find a row, and where a corner was made."""
    numbers = dict(parameter_name='Table', texture=unreal.load_asset(f'{HERE}/StreetsNear'), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)  # any picture of numbers. The app puts in its own
    sheet = Sheet(name, used_with_instanced_static_meshes=True, **values)
    return sheet, sheet.node, dict(Table=sheet.node('TextureObjectParameter', **numbers), Who=sheet.node('PerInstanceCustomData')), sheet.node('PreSkinnedPosition')


def before(sheet, rows):
    """How many rows further down everybody was in the last frame: 0 for now. From both, Unreal knows how a corner has moved."""
    then = sheet.node('PreviousFrameSwitch')
    sheet.wire(sheet.node('Constant', r=0), then, 'CurrentFrame', 'Current Frame')
    sheet.wire(sheet.node('Constant', r=rows), then, 'PreviousFrame', 'Previous Frame')
    return then


def between(sheet, file, text, kind, about, **inputs):
    """Worked out for every corner, and blended from one to the next."""
    return sheet.node('VertexInterpolator', (('', sheet.code(text, kind, about, file, **inputs)),))


def crowd():
    """The people of StageCrowd.cpp, and the soft shadow under each of them. There is one body for all: Shaders/Crowd.ush bends it."""
    output = unreal.CustomMaterialOutputType
    sheet, node, person, at = moved('M_Crowd', two_sided=True, tangent_space_normal=False)
    first, second = (node('TextureCoordinate', coordinate_index=i) for i in range(2))  # the bone and what it is made of, then what is worn and how far along a pattern this is
    body = dict(person, At=at, Faces=node('PreSkinnedNormal'), First=first, Second=second)
    bent = 'CrowdBody(Table, Who{}, At.xzy / 100, Faces.xzy, float3(First, Second.x))'  # the page's metres with y up
    faces = between(sheet, 'Crowd', f'return {bent.format("")}.Faces.xzy;', output.CMOT_FLOAT3, 'Faces', **body)
    lamp = between(sheet, 'Crowd', 'return CrowdLamp(Table, Who, First.y, Second.y, Seconds) + CrowdGlow(Table, Who, At.xzy / 100, First);', output.CMOT_FLOAT3, 'Lamp', **person, At=at, First=first, Second=second, Seconds=node('ScalarParameter', parameter_name='Seconds'))
    sheet.end(
        world_position_offset=sheet.code(f'return {bent.format(" + Then")}.At.xzy * 100 - At;', output.CMOT_FLOAT3, 'Body', 'Crowd', **body, Then=before(sheet, PEOPLE)),
        normal=sheet.code('return normalize(Faces) * Side;', output.CMOT_FLOAT3, 'Side', None, Faces=faces, Side=node('TwoSidedSign')),
        base_color=between(sheet, 'Crowd', 'return CrowdPaint(Table, Who, First.y);', output.CMOT_FLOAT3, 'Paint', **person, First=first),
        emissive_color=node('Multiply', (('A', lamp), ('B', node('ScalarParameter', parameter_name='Light')))),
        roughness=node('Constant', r=.9))

    sheet, node, person, at = moved('M_Feet', shading_model=unreal.MaterialShadingModel.MSM_UNLIT, blend_mode=unreal.BlendMode.BLEND_ALPHA_COMPOSITE)
    lamp = between(sheet, 'Crowd', 'return CrowdCell(Table, Who, 4).xyz * CrowdCell(Table, Who, 13).w;', output.CMOT_FLOAT3, 'Lamp', **person)
    high = between(sheet, 'Crowd', 'return CrowdCell(Table, Who, 7).w;', output.CMOT_FLOAT1, 'High', **person)
    dark = sheet.code('return CrowdShadow(Off, Lamp, Light, High);', output.CMOT_FLOAT4, 'Shadow', 'Crowd', Off=node('TextureCoordinate'), Lamp=lamp, Light=node('ScalarParameter', parameter_name='Light'), High=high)
    sheet.end(
        world_position_offset=sheet.code('return CrowdFeet(Table, Who, At.xy / 100).xzy * 100 - At;', output.CMOT_FLOAT3, 'Feet', 'Crowd', **person, At=at),
        emissive_color=node('ComponentMask', (('', dark),), r=True, g=True, b=True, a=False),
        opacity=node('ComponentMask', (('', dark),), r=False, g=False, b=False, a=True))


def animals():
    """The cats, bunnies and others of StageAnimals.cpp, which Shaders/Animals.ush bends. The shadow under them is that of the people."""
    output = unreal.CustomMaterialOutputType
    sheet, node, animal, at = moved('M_Animals', two_sided=True, tangent_space_normal=False)
    first, second = (node('TextureCoordinate', coordinate_index=i) for i in range(2))  # the four numbers of a part, see AnimalBody
    body = dict(animal, At=at, Faces=node('PreSkinnedNormal'), First=first, Second=second)
    bent = 'AnimalBody(Table, Who{}, At.xzy / 100, Faces.xzy, float4(First, Second))'  # the page's metres with y up
    faces = between(sheet, 'Animals', f'return {bent.format("")}.Faces.xzy;', output.CMOT_FLOAT3, 'Faces', **body)
    lamp = between(sheet, 'Animals', 'return AnimalLamp(Table, Who, float4(First, Second));', output.CMOT_FLOAT3, 'Lamp', **animal, First=first, Second=second)
    sheet.end(
        world_position_offset=sheet.code(f'return {bent.format(" + Then")}.At.xzy * 100 - At;', output.CMOT_FLOAT3, 'Body', 'Animals', **body, Then=before(sheet, ANIMALS)),
        normal=sheet.code('return normalize(Faces) * Side;', output.CMOT_FLOAT3, 'Side', None, Faces=faces, Side=node('TwoSidedSign')),
        base_color=between(sheet, 'Animals', 'return AnimalPaint(Table, Who, First.y);', output.CMOT_FLOAT3, 'Paint', **animal, First=first),
        emissive_color=node('Multiply', (('A', lamp), ('B', node('ScalarParameter', parameter_name='Light')))),
        roughness=node('Constant', r=.9))


def worms(noise):
    """The sandworms of StageWorms.cpp and the sand that they throw up. Shaders/Worm.ush bends their skin, and puts every cloud of sand in its place as a square that faces the camera. noise: the texture."""
    output, colour = unreal.CustomMaterialOutputType, dict(sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE, texture=noise)

    def light(sheet, *names):
        return {name: sheet.node('VectorParameter', parameter_name=name) for name in names}

    sheet, node, worm, made = moved('M_Worm', two_sided=True, tangent_space_normal=False)
    first, second = (node('TextureCoordinate', coordinate_index=i) for i in range(2))  # the four numbers of a corner, see WormBody
    skin, bent = dict(worm, First=first, Second=second), 'WormBody(Table, Who{}, float4(First, Second))'
    faces = between(sheet, 'Worm', f'return {bent.format("")}.Faces;', output.CMOT_FLOAT3, 'Faces', **skin)
    about = between(sheet, 'Worm', f'return {bent.format("")}.About;', output.CMOT_FLOAT4, 'About', **skin)
    coarse, finer = (node('TextureSample', (('UVs', sheet.code(f'return About.yx * float2({u}f, {v}f);', output.CMOT_FLOAT2, 'Grain', None, About=about)),), **colour) for u, v in ((.32, .11), (1.27, .6)))
    here, eye = (node('TruncateLWC', (('', node(kind)),)) for kind in ('WorldPosition', 'CameraPositionWS'))
    facing = sheet.code('\n'.join((
        'const float3 Flat = normalize(cross(ddx(At), ddy(At)) + 1e-9f);',
        'return WormFacing(About, Finer.r, normalize(Faces + 1e-5f), dot(Flat, Eye - At) < 0 ? -Flat.xzy : Flat.xzy).xzy;')), output.CMOT_FLOAT3, 'Facing', 'Worm', About=about, Finer=finer, Faces=faces, At=here, Eye=eye)
    paint = sheet.code('return WormHide(About, Coarse.r, Finer.r, normalize(Faces + 1e-5f).y);', output.CMOT_FLOAT3, 'Hide', 'Worm', About=about, Coarse=coarse, Finer=finer, Faces=faces)
    sheet.end(
        world_position_offset=sheet.code(f'return {bent.format(" + Then")}.At.xzy * 100 - Made;', output.CMOT_FLOAT3, 'Body', 'Worm', **skin, Made=made, Then=before(sheet, WORMS)),
        normal=facing,
        base_color=paint,
        emissive_color=sheet.code('return Paint * WormGlow(At.xzy / 100, Facing.xzy, Moon, Lamps) * (Candela / 3.14159265f);', output.CMOT_FLOAT3, 'Glow', 'Worm', Paint=paint, At=here, Facing=facing, Candela=node('ScalarParameter', parameter_name='Candela', default_value=10.0), **light(sheet, 'Moon', 'Lamps')),
        roughness=node('Constant', r=1),
        specular=node('Constant', r=0))

    sheet, node, worm, made = moved('M_Sand', shading_model=unreal.MaterialShadingModel.MSM_UNLIT, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, two_sided=True)
    first, second = (node('TextureCoordinate', coordinate_index=i) for i in range(2))
    cloud = dict(worm, First=first, Second=second, Made=made)  # Made: half a metre to each side, and one metre up for the clods of a landing
    found = 'const FWormSand Its = WormSand(Table, Who, float4(First, Second), Made.z / 100);'
    eye = node('TruncateLWC', (('', node('CameraPositionWS')),))
    seen = between(sheet, 'Worm', f'{found} return float4(Made.xy / 50, Its.Dense, Made.z / 100);', output.CMOT_FLOAT4, 'Seen', **cloud)
    lit = between(sheet, 'Worm', f'{found} return WormSandLight(Its.At, Key, Above, Moon, Lamps);', output.CMOT_FLOAT3, 'Light', **cloud, **light(sheet, 'Key', 'Above', 'Moon', 'Lamps'))
    sheet.end(
        world_position_offset=sheet.code('\n'.join((
            found,
            'const float3 Middle = Its.At.xzy * 100;',
            'const float Wide = WormSandWide(Its, max(dot(Middle - Eye, ResolvedView.ViewForward), 50) / 100, ResolvedView.ViewToClip[1][1]);',
            'return Middle + (ResolvedView.ViewRight * Made.x + ResolvedView.ViewUp * Made.y) * Wide - Made;')), output.CMOT_FLOAT3, 'Sand', 'Worm', **cloud, Eye=eye),
        emissive_color=sheet.code('return WormSandPaint(Seen.w) * Light * (1.15f * Candela / 3.14159265f);', output.CMOT_FLOAT3, 'Paint', 'Worm', Seen=seen, Light=lit, Candela=node('ScalarParameter', parameter_name='Candela', default_value=10.0)),
        opacity=sheet.code('return Seen.z * WormStep(1, .1f, length(Seen.xy)) * Fade;', output.CMOT_FLOAT1, 'Dense', 'Worm', Seen=seen, Fade=node('DepthFade', fade_distance_default=40.0)))  # it does not end in a line where it meets the ground
