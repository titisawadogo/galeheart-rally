"""Fit Kay Lousberg's Adventurers Rogue to Galeheart's animated driving skeleton."""
import bpy
from math import pi
from mathutils import Matrix, Vector


def fit_rider(root, source, courier, width, height, headwear=()):
    rig = bpy.data.objects['CourierRig']

    previous = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(source))
    imported = set(bpy.data.objects) - previous
    donor = next(obj for obj in imported if obj.type == 'ARMATURE')
    # Aim each limb in armature space, preserving the artist's shoulder roll.
    def aim(name, direction):
        bone = donor.pose.bones[name]
        start = bone.head.copy()
        turn = (bone.tail - start).rotation_difference(Vector(direction))
        bone.matrix = Matrix.Translation(start) @ turn.to_matrix().to_4x4() @ Matrix.Translation(-start) @ bone.matrix
        bpy.context.view_layer.update()

    for side, suffix in [(1, '.l'), (-1, '.r')]:
        aim('upperarm' + suffix, (side * .12, -.20, -.22))
        aim('lowerarm' + suffix, (-side * .07, -.26, -.07))
        aim('upperleg' + suffix, (side * .04, -.28, -.02))
        aim('lowerleg' + suffix, (0, -.14, -.16))

    pose = Matrix.Translation((0, -.12, .52)) @ Matrix.Rotation(pi, 4, 'Z') @ Matrix.Diagonal(Vector((width,width,height,1)))
    for obj in sorted(imported, key=lambda item: item.name):
        part = obj.name.partition('_')[2]
        body_part = part in ('ArmLeft','ArmRight','Body','Head','Head_Hooded','LegLeft','LegRight')
        if obj.type != 'MESH' or not (body_part or obj.name in headwear):
            continue
        evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        surface = bpy.data.meshes.new_from_object(evaluated)
        surface.transform(pose @ obj.matrix_world)
        rider = bpy.data.objects.new(courier.capitalize() + '_' + part, surface)
        bpy.context.collection.objects.link(rider)
        rider.parent = rig
        # The evaluated mesh carries deform indices in the donor's group order.
        # Recreate those groups, then accumulate into the game's animated bones.
        original = [group.name for group in obj.vertex_groups]
        weights = [[(original[g.group], g.weight) for g in v.groups] for v in surface.vertices]
        for name in original:
            rider.vertex_groups.new(name=name)
        rider.vertex_groups.clear()
        groups = {b.name: rider.vertex_groups.new(name=b.name) for b in rig.data.bones}
        for i, influences in enumerate(weights):
            if not influences:
                groups['head' if obj.name in headwear else 'spine'].add([i], 1, 'REPLACE')
            for name, weight in influences:
                if 'arm' in name or 'hand' in name or 'wrist' in name:
                    limb = 'arm.' if name.startswith('upperarm') else 'forearm.'
                    target = limb + ('L' if name.endswith('.l') else 'R')
                elif name == 'head':
                    target = 'head'
                elif name in ('spine', 'chest'):
                    target = 'spine'
                else:
                    target = 'root'
                groups[target].add([i], weight, 'ADD')
        mod = rider.modifiers.new('Courier skin', 'ARMATURE')
        mod.object = rig
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)

    bpy.ops.file.pack_all()


def storm_equipment(root, mesh, empty, material, box, bar):
    rig = bpy.data.objects['CourierRig']
    # Two folded tails with an amber selvedge, pivoted at the knot for wind motion.
    teal = material('Flight scarf', '#147e83')
    amber = material('Woven border', '#eeac45')
    ivory = material('Canvas postbag', '#cb9762')
    leather = material('Harness', '#473530')
    # Storm goggles ride above the eyebrows; each piece follows the animated head.
    from math import cos, sin, tau
    head_parts = []
    def head_piece(obj):
        head_parts.append(obj)
        bpy.context.view_layer.update()
        world = obj.matrix_world.copy()
        obj.parent = rig
        obj.parent_type = 'BONE'
        obj.parent_bone = 'head'
        bpy.context.view_layer.update()
        obj.matrix_world = world

    glass = material('Storm goggle glass', '#227388', .48)
    points = [(.54*cos(tau*i/28), -.13+.48*sin(tau*i/28), 2.36) for i in range(28)]
    for i, point in enumerate(points):
        head_piece(bar('Goggle strap',point,points[(i+1)%len(points)],.036,leather,root))
    for side in (-1,1):
        center=(side*.205,.345,2.39)
        rim=box('Brass storm goggles',center,(.35,.115,.215),amber,root,bevel=.065)
        rim.rotation_euler.z=side*-.18
        head_piece(rim)
        lens=box('Storm lens',(center[0],center[1]+.055,center[2]),(.277,.057,.151),glass,root,bevel=.035)
        lens.rotation_euler.z=side*-.18
        head_piece(lens)
    head_piece(bar('Goggle bridge',(-.076,.39,2.40),(.076,.39,2.40),.027,amber,root))
    bpy.ops.object.select_all(action='DESELECT')
    for piece in head_parts:
        piece.select_set(True)
    bpy.context.view_layer.objects.active = head_parts[0]
    bpy.ops.object.join()
    head_parts[0].name = 'Storm goggles'
    for side in (-1, 1):
        tail = empty('ScarfTail_' + ('L' if side < 0 else 'R'), (side * .12, -.37, 1.80), root)
        points, faces, colors = [], [], []
        for step, (x, y, z, width) in enumerate([(0,0,0,.10),(.05,-.22,.02,.16),(.13,-.48,-.02,.18),(.22,-.76,-.10,.16),(.27,-.99,-.17,.08)]):
            points.extend([(side*(x-width/2),y,z-.035), (side*(x+width*.24),y,z+.02), (side*(x+width/2),y,z)])
            if step:
                j = step*3
                faces.extend([(j-3,j-2,j+1,j), (j-2,j-1,j+2,j+1)])
                colors.extend([0,1])
        mesh('Woven tail', points, faces, [teal, amber], colors, tail)
        bag = box('Waxed canvas pannier', (side*.68,-.98,1.10), (.40,.46,.41), ivory,root,bevel=.08)
        bag.rotation_euler.y = side*.12
        box('Pannier flap',(side*.68,-1.215,1.17),(.39,.04,.23),leather,root,bevel=.04)
        for offset in (-.10,.10):
            bar('Brass strap',(side*.68+offset,-1.24,1.05),(side*.68+offset,-1.24,1.18),.018,amber,root)
    bpy.ops.file.pack_all()
