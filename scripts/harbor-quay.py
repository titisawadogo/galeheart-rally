"""Build the two Lanternwind freight berths using Kenney's CC0 dock and ship meshes."""
import bpy
from math import pi, sin
from mathutils import Vector


def build_quay(art):
    art['reset']()
    root = art['empty']('Lanternwind freight berths')
    make, box, bar, mesh = (art[k] for k in ('material', 'box', 'bar', 'mesh'))
    timber = make('Oiled red cedar', '#654535')
    iron = make('Crane enamel', '#25565b', .32)
    gold = make('Ochre tackle', '#d69b51', .34)
    linen = make('Bleached canvas', '#eedfbc')
    rust = make('Signal vermilion', '#bc593e')
    blue = make('Petrol canvas', '#327b80')
    lamp = make('Lantern paper', '#ffcf74', .04, .32)
    templates = {}
    atlas = None
    for filename in ('ship-large', 'ship-medium', 'structure-platform-dock', 'crate', 'barrel'):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(art['ROOT']/'art/third-party/kenney'/(filename+'.glb')))
        parts = []
        for obj in set(bpy.data.objects)-before:
            if obj.type == 'MESH':
                geo = obj.data.copy()
                geo.transform(obj.matrix_world)
                if atlas is None:
                    atlas = geo.materials[0]
                geo.materials.clear()
                geo.materials.append(atlas)
                parts.append(geo)
        for obj in set(bpy.data.objects)-before:
            bpy.data.objects.remove(obj,do_unlink=True)
        templates[filename] = parts

    def place(asset, position, size, rotation, parent):
        pivot=art['empty'](asset,position,parent)
        pivot.scale=size
        pivot.rotation_euler.z=rotation
        for geo in templates[asset]:
            obj=bpy.data.objects.new(asset,geo)
            bpy.context.collection.objects.link(obj)
            obj.parent=pivot

    for j, (origin, yaw) in enumerate([((40,-152,-1.35),0), ((-209,8,29),-pi/2)]):
        berth=art['empty']('East mail quay' if not j else 'West sorting quay',origin,root)
        berth.rotation_euler.z=yaw
        for i in range(6):
            place('structure-platform-dock',((i-2.5)*7.45,0,-3.93),(3,3,3),0,berth)
        place('ship-large' if not j else 'ship-medium',(4,-17,-5.2),(2.8,2.8,2.8),pi*.52,berth)
        # Cantilevered timber crane with a counterweight, cable drum and slung parcel.
        for x in (-1.25,1.25):
            for y in (-1.1,1.1):
                bar('Crane leg',(x+14,y,0),(x*.48+14,y*.48,13),.24,iron,berth)
        for y in (-.58,.58):
            bar('Lifting jib',(14,y,12),(14,y-8,16),.25,timber,berth)
            bar('Jib stay',(14,y,16.8),(14,y-8,16),.055,iron,berth)
            bar('King post',(14,y,12),(14,y,16.8),.16,timber,berth)
        bar('Hoist cable',(14,-8,16),(14,-8,6),.045,iron,berth)
        box('Hanging bale',(14,-8,5.15),(2.1,1.8,1.7),linen,berth,bevel=.12)
        for x in (13.35,14.65):
            box('Sling webbing',(x,-8,5.15),(.10,1.83,1.73),gold,berth,bevel=.02)
            bar('Sling',(x,-8,6),(14,-8,6.9),.045,iron,berth)
        # Two market booths face the road. Folded, striped awnings project past their posts.
        for i,x in enumerate((-13,-4.5)):
            for dx in (-2.8,2.8):
                for y in (-1.5,1.7):
                    bar('Booth post',(x+dx,y,0),(x+dx,y,4.1),.11,timber,berth)
            box('Parcel counter',(x,1.5,1.03),(5.6,.9,2.06),blue,berth,bevel=.06)
            for k in range(7):
                a=x-3.15+k*.90;b=a+.90
                mesh('Market awning',[(a,-2,4.3),(b,-2,4.3),(b,.2,5.0),(a,.2,5.0),(b,2.5,4.13),(a,2.5,4.13),(b,2.5,3.76),(a,2.5,3.76)],
                     [(0,1,2,3),(3,2,4,5),(5,4,6,7)],[linen if k%2 else (rust if i==0 else blue)],parent=berth)
        for i,(x,y) in enumerate([(-18,2),(-16.5,1.6),(5,1),(7,.2),(5,-1),(-18,-.4),(8,1.6)]):
            place('barrel' if i%3==0 else 'crate',(x,y,0),(1.25,1.25,1.25),i*.43,berth)
        # A catenary of lanterns marks the market entrance.
        for x in (-20,4):
            bar('Lantern pole',(x,3,0),(x,3,6.7),.12,timber,berth)
        def wire(k):
            return (-20+24*k/8,3,6.7-1.5*sin(k*pi/8))
        for k in range(8):
            bar('Lantern cable',wire(k),wire(k+1),.035,iron,berth)
            if k%2:
                x,y,z=wire(k)
                art['orb']('Paper lantern',(x,y,z-.61),(.46,.46,.65),lamp,berth,segments=12)
                for h in (-1.12,-.10):
                    art['cylinder']('Lacquered collar',(x,y,z+h),.25,.11,rust,berth,vertices=12)
    bpy.ops.file.pack_all()
    art['export']('harbor-quay')
