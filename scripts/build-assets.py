"""Original Galeheart Rally art: geometry, rigs and materials authored here.
Blender +Y forward/+Z up maps to glTF -Z forward/+Y up. Selected third-party art is credited in NOTICE.md.
"""
import bpy, math, random, json
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'assets/galeheart-rally';SRC=ROOT/'art/source'
SRC.mkdir(parents=True,exist_ok=True);ROSTER=json.loads((OUT/'roster.json').read_text());M={};PARTS=[]
def reset():
 global M,PARTS
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0;M={};PARTS=[]
def rgba(h):
 v=[int(h.lstrip('#')[i:i+2],16)/255 for i in [0,2,4]]
 return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in v)+(1,)
def material(name,color,metal=0,glow=0):
 if name in M:return M[name]
 m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes.get('Principled BSDF');n.inputs['Base Color'].default_value=rgba(color);n.inputs['Roughness'].default_value=.62;n.inputs['Metallic'].default_value=metal
 if glow:n.inputs['Emission Color'].default_value=rgba(color);n.inputs['Emission Strength'].default_value=glow
 M[name]=m;return m
def finish(o,name,m,parent=None,bone=None):
 o.name=name
 if m:o.data.materials.append(m)
 if parent:o.parent=parent
 if bone:PARTS.append((o,bone))
 return o
def empty(name,loc=(0,0,0),parent=None):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.location=loc
 if parent:o.parent=parent
 return o
def box(name,p,scale,m,parent=None,bone=None,bevel=.06):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.scale=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:
  mod=o.modifiers.new('Tailored edges','BEVEL');mod.width=bevel;mod.segments=2;bpy.ops.object.modifier_apply(modifier=mod.name)
 return finish(o,name,m,parent,bone)
def orb(name,p,scale,m,parent=None,bone=None,segments=16):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=10,location=p);o=bpy.context.object;o.scale=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 for f in o.data.polygons:f.use_smooth=True
 return finish(o,name,m,parent,bone)
def cylinder(name,p,r,h,m,parent=None,rot=(0,0,0),vertices=16,bone=None):
 bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=h,location=p,rotation=rot);return finish(bpy.context.object,name,m,parent,bone)
def cone(name,p,r1,r2,h,m,parent=None,vertices=12):
 bpy.ops.mesh.primitive_cone_add(vertices=vertices,radius1=r1,radius2=r2,depth=h,location=p);return finish(bpy.context.object,name,m,parent)
def torus(name,p,r,t,m,parent=None,rot=(0,0,0),bone=None):
 bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,major_segments=20,minor_segments=8,location=p,rotation=rot);return finish(bpy.context.object,name,m,parent,bone)
def bar(name,a,b,r,m,parent=None,bone=None):
 a,b=Vector(a),Vector(b);o=cylinder(name,(a+b)/2,r,(b-a).length,m,parent,bone=bone);o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler();return o
def mesh(name,verts,faces,mats,indices=None,parent=None):
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
 for m in mats:me.materials.append(m)
 if indices:
  for f,i in zip(me.polygons,indices):f.material_index=i
 if parent:o.parent=parent
 return o
def hairlock(a,b,r,m,root):
 a,b=Vector(a),Vector(b);d=(b-a).normalized();u=d.cross(Vector((0,1,0))).normalized();v=d.cross(u)
 verts=[a+(u*math.cos(i*math.tau/5)+v*math.sin(i*math.tau/5))*r for i in range(5)]+[b]
 o=mesh('Swept hair',verts,[(i,(i+1)%5,5) for i in range(5)]+[(4,3,2,1,0)],[m],parent=root);PARTS.append((o,'head'))
def export(name):
 bpy.ops.object.select_all(action='SELECT')
 options=dict(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,export_animations=True,export_cameras=False,export_lights=False,export_animation_mode='ACTIONS')
 valid=bpy.ops.export_scene.gltf.get_rna_type().properties.keys();bpy.ops.export_scene.gltf(**{k:v for k,v in options.items() if k in valid})
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(name+'.blend')));print('GALEHEART_ASSET '+name,flush=True)
# Shared proportions are deliberately varied per courier; clothing uses lofted
# quad rings instead of intersecting spheres. Hands remain on the steering wheel.
PROFILES={
 'veya':dict(w=.34,h=1.03,head=.95,coat='#e6d9bb',hair='sweep',jaw=.80),
 'orro':dict(w=.51,h=.96,head=1.08,coat='#304a46',hair='mohawk',jaw=1.12),
 'nessa':dict(w=.30,h=.94,head=.95,coat='#aab46f',hair='braids',jaw=.76),
 'cael':dict(w=.35,h=1.15,head=.94,coat='#344a69',hair='quiff',jaw=.87),
 'lumi':dict(w=.31,h=1.04,head=1.0,coat='#4c3c61',hair='bob',jaw=.77),
 'brin':dict(w=.55,h=1.08,head=1.10,coat='#796b46',hair='beard',jaw=1.10),
 'suri':dict(w=.32,h=1.09,head=.97,coat='#c8b8a4',hair='bun',jaw=.82),
 'tavi':dict(w=.29,h=.87,head=.96,coat='#bd8a3d',hair='cap',jaw=.85),
}
def loft(name,rings,mat,root,bone=None,n=24):
 verts=[]
 for z,cx,cy,rx,ry in rings:
  verts.extend([(cx+rx*math.cos(i*math.tau/n),cy+ry*math.sin(i*math.tau/n),z) for i in range(n)])
 faces=[tuple(range(n-1,-1,-1))]
 for j in range(len(rings)-1):
  for i in range(n):faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
 faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
 o=mesh(name,verts,faces,[mat],parent=root)
 for p in o.data.polygons:p.use_smooth=True
 if bone:PARTS.append((o,bone))
 return o
def curve(name,points,r,mat,root,bone=None):
 # A continuous bevelled spline gives seam lines, eyebrows and hair ribbons.
 data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D';data.resolution_u=8;data.bevel_depth=r;data.bevel_resolution=2
 s=data.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
 for p,v in zip(s.bezier_points,points):p.co=v;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
 o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o=bpy.context.object;o.select_set(False)
 return finish(o,name,mat,root,bone)
def courier(c,root):
 p=PROFILES[c['id']];w=p['w'];h=p['h'];hs=p['head'];jaw=p['jaw']
 skin=material('Skin',c['skin']);hair=material('Hair',c['hair']);coat=material('Tailored canvas',p['coat']);trim=material('Crew',c['color']);pants=material('Twill','#47565a');dark=material('Leather','#25312f');brass=material('Hardware',c['accent'],.65);white=material('Eye ivory','#fff2d6');iris=material('Iris',c['color']);ink=material('Lashes','#252724');cloth=material('Shirt','#f0e4ca')
 # Seated pelvis, shaped waist, bust and sloping shoulder line.
 zneck=1.79*h
 loft('Tailored courier coat',[(.98,0,-.27,w*.82,.22),(1.12*h,0,-.27,w*.86,.24),(1.38*h,0,-.26,w,.245),(1.60*h,0,-.26,w*1.12,.25),(1.70*h,0,-.26,w,.22),(zneck,0,-.26,.13,.14)],coat,root,'spine')
 box('Shirt bib',(0,.002,1.53*h),(.20,.035,.34),cloth,root,'spine',.025)
 for side in [-1,1]:
  label='L' if side<0 else 'R';hip=(side*w*.63,-.27,1.02);knee=(side*.33,.41,.83);foot=(side*.34,.89,.64)
  bar('Trouser thigh',hip,knee,.145*(w/.34)**.4,pants,root,'root');orb('Knee seam',knee,(.16,.16,.14),pants,root,'root')
  bar('Trouser calf',knee,foot,.115,pants,root,'root');boot=box('Laced riding boot',(foot[0],foot[1],.61),(.28,.46,.24),dark,root,'root',.07)
  for j in range(3):bar('Boot lace',(foot[0]-.07,foot[1]-.10+j*.07,.74),(foot[0]+.07,foot[1]-.07+j*.07,.74),.009,brass,root,'root')
  shoulder=(side*w,-.24,1.64*h);elbow=(side*(w+.11),.06,1.37*h);hand=(side*.30,.54,1.30)
  bar('Coat sleeve',shoulder,elbow,.13*(w/.34)**.55,coat,root,'arm.'+label);orb('Sleeve elbow',elbow,(.13,.14,.13),coat,root,'arm.'+label)
  bar('Rolled cuff',elbow,(side*(w+.07),.18,1.34*h),.145,trim,root,'forearm.'+label)
  bar('Forearm',elbow,hand,.095*(w/.34)**.3,skin,root,'forearm.'+label);orb('Riding glove',hand,(.115,.13,.11),dark,root,'forearm.'+label)
  orb('Glove thumb',(hand[0]-side*.08,hand[1]+.05,hand[2]),(.045,.075,.055),skin,root,'forearm.'+label)
  lapel=box('Collar',(side*.13,.025,1.72*h),(.16,.065,.26),trim,root,'spine',.025);lapel.rotation_euler[1]=side*-.25
  box('Pocket welt',(side*w*.58,.005,1.30*h),(w*.52,.045,.045),trim,root,'spine',.01)
  for j in range(3):orb('Jacket fastener',(side*.065,.025,1.28*h+j*.12),(.014,.012,.014),brass,root,'spine',12)
 curve('Shoulder seam',[(-w*.93,-.06,1.67*h),(-w*.50,-.01,1.56*h),(-w*.48,.001,1.17*h)],.009,trim,root,'spine')
 box('Waist belt',(0,-.015,1.09*h),(w*1.7,.07,.09),dark,root,'spine',.02);box('Belt buckle',(.11,.035,1.09*h),(.095,.03,.07),brass,root,'spine',.01)
 # Sculptural head: separate jaw, cheek, temple and crown rings.
 cz=2.12*h;cy=-.24;rx=.275*hs
 bar('Neck',(0,-.24,zneck-.08),(0,-.24,cz-.20),.115,skin,root,'spine')
 loft('Sculpted face',[(cz-.29*hs,0,cy+.025,rx*.43*jaw,.13*hs),(cz-.23*hs,0,cy+.016,rx*.76*jaw,.19*hs),(cz-.11*hs,0,cy,rx*.98,.225*hs),(cz+.04*hs,0,cy,rx,.236*hs),(cz+.19*hs,0,cy-.015,rx*.97,.225*hs),(cz+.30*hs,0,cy-.025,rx*.76,.18*hs),(cz+.34*hs,0,cy-.03,.08,.08)],skin,root,'head',32)
 for side in [-1,1]:
  ex=side*rx*.46;ez=cz+.025*hs;ey=cy+.218*hs
  orb('Ear',(side*rx,cy,cz-.025),(.052,.048,.080),skin,root,'head');orb('Ear hollow',(side*(rx+.019),cy+.035,cz-.03),(.024,.017,.043),coat,root,'head',12)
  # Almond eyelids frame contained sclera; small irises avoid toy-like bulging eyes.
  orb('Eye', (ex,ey,ez),(.085*hs,.023,.047*hs),white,root,'head',20);orb('Iris',(ex,ey+.021,ez),(.032,.012,.039),iris,root,'head',16);orb('Pupil',(ex,ey+.031,ez),(.017,.009,.028),ink,root,'head',12);orb('Eye catchlight',(ex-.012,ey+.039,ez+.016),(.009,.006,.011),white,root,'head',8)
  curve('Upper eyelid',[(ex-.079*hs,ey+.007,ez),(ex,ey+.027,ez+.047*hs),(ex+.079*hs,ey+.007,ez+.003)],.009,ink,root,'head')
  curve('Brow',[(ex-.07,ey-.012,ez+.103),(ex,ey+.006,ez+.115),(ex+.07,ey-.015,ez+.095)],.014,hair,root,'head')
 orb('Nose bridge',(0,cy+.226,cz-.048),(.032,.033,.073),skin,root,'head');orb('Nose tip',(0,cy+.255,cz-.095),(.047,.040,.038),skin,root,'head')
 curve('Mouth',[(-.055,cy+.191,cz-.179),(0,cy+.208,cz-.188),(.060,cy+.187,cz-.176)],.009,material('Lip','#824d40'),root,'head')
 # Hair cap follows the cranium; distinct silhouettes are built per character.
 loft('Hair crown',[(cz+.10,0,cy-.085,rx*1.02,.205),(cz+.22,0,cy-.05,rx*1.04,.232),(cz+.33,0,cy-.06,rx*.88,.20),(cz+.40,0,cy-.07,.07,.06)],hair,root,'head')
 style=p['hair']
 if style in ['sweep','quiff']:
  for j in range(7):
   x=-rx+.065*j
   curve('Swept sculpted lock',[(x,cy-.13,cz+.25),(x+.13,cy+.04,cz+.40+(j%3)*.015),(x+.09,cy+.22,cz+.17+.018*j)],.065 if style=='sweep' else .080,hair,root,'head')
  for side in [-1,1]:curve('Temple lock',[(side*rx,cy,cz+.17),(side*(rx+.015),cy+.02,cz+.02),(side*rx*.9,cy+.02,cz-.09)],.045,hair,root,'head')
 elif style=='braids':
  for side in [-1,1]:
   for j in range(8):orb('Braid weave',(side*(rx+.02+.025*math.sin(j)),cy-.10,cz+.1-j*.095),(.07,.065,.075),hair,root,'head',12)
   box('Braid binding',(side*(rx+.02),cy-.1,cz-.52),(.13,.09,.06),brass,root,'head',.02)
 elif style=='bob':
  for side in [-1,1]:loft('Bob panel',[(cz-.22,side*rx*.77,cy-.06,.10,.17),(cz+.04,side*rx*.91,cy-.07,.10,.20),(cz+.24,side*rx*.72,cy-.08,.11,.16)],hair,root,'head')
  for j in range(5):curve('Blunt fringe',[(-rx+.11*j,cy+.05,cz+.28),(-rx+.11*j,cy+.20,cz+.14)],.055,hair,root,'head')
 elif style=='bun':
  orb('High gathered bun',(0,cy-.04,cz+.45),(.19,.16,.17),hair,root,'head');torus('Bun band',(0,cy-.04,cz+.38),.15,.018,brass,root,bone='head')
 elif style in ['beard','mohawk']:
  loft('Angular beard',[(cz-.37,0,cy+.02,.09,.09),(cz-.22,0,cy+.04,rx*.9,.18),(cz-.10,0,cy-.015,rx*1.0,.20)],hair,root,'head')
  if style=='mohawk':
   for j in range(5):orb('Crest',(0,cy-.23+j*.09,cz+.36),(.10,.1,.17-j*.013),hair,root,'head')
 elif style=='cap':
  orb('Flight cap',(0,cy-.03,cz+.29),(rx*1.14,.255,.18),trim,root,'head');box('Cap visor',(0,cy+.23,cz+.23),(.43,.25,.045),dark,root,'head',.06)
 # Each role has one readable piece of equipment.
 if c['id']=='veya':
  for side in [-1,1]:
   torus('Storm goggle rim',(side*.12,cy+.177,cz+.25),.092,.023,brass,root,(math.pi/2,0,0),'head');orb('Storm goggle lens',(side*.12,cy+.185,cz+.25),(.075,.025,.068),material('Storm glass','#427c81',.65),root,'head')
 elif c['id']=='orro':
  box('Mechanic apron',(0,.045,1.30),(w*1.35,.06,.55),dark,root,'spine',.04)
  for side in [-1,1]:bar('Apron brace',(side*.28,.045,1.64),(side*.19,.085,1.19),.025,brass,root,'spine')
 elif c['id']=='nessa':
  for side in [-1,1]:curve('Leaf shoulder',[(side*.17,-.05,1.64),(side*.39,-.07,1.78),(side*.45,-.08,1.57)],.065,trim,root,'spine')
 elif c['id']=='cael':curve('Long navigator scarf',[(.05,-.18,1.90),(-.28,-.39,1.73),(-.37,-.75,1.58),(-.24,-1.0,1.39)],.095,trim,root,'spine')
 elif c['id']=='lumi':torus('Moon circlet',(0,cy,cz+.28),rx*1.02,.018,brass,root,bone='head')
 elif c['id']=='brin':
  for side in [-1,1]:box('Bridge harness',(side*.24,.03,1.46),(.10,.06,.57),dark,root,'spine',.02)
 elif c['id']=='suri':
  for side in [-1,1]:torus('Reading glasses',(side*.125,cy+.25,cz+.02),.09,.012,brass,root,(math.pi/2,0,0),'head')
  bar('Glasses bridge',(-.03,cy+.25,cz+.02),(.03,cy+.25,cz+.02),.01,brass,root,'head')
 # All couriers carry an actual satchel with flap, clasp and stitching.
 box('Satchel',(.50,-.35,1.02),(.31,.23,.40),dark,root,'root',.065);box('Satchel flap',(.50,-.216,1.13),(.30,.035,.19),coat,root,'root',.035);box('Satchel clasp',(.50,-.19,1.12),(.055,.025,.08),brass,root,'root',.008)
 curve('Delivery strap',[(-w*.72,-.005,1.69*h),(0,.055,1.40*h),(.40,.01,1.05)],.025,dark,root,'spine')
 bind_driving_rig(root,w,h,zneck,cz)

def bind_driving_rig(root,w,h,zneck,cz):
 # Bind garments and create animation pivots shared by all drivers.
 data=bpy.data.armatures.new('CourierSkeleton');rig=bpy.data.objects.new('CourierRig',data);bpy.context.collection.objects.link(rig);rig.parent=root
 bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
 specs={'root':((0,-.25,.8),(0,-.25,1.15),None),'spine':((0,-.25,1.15),(0,-.25,zneck),'root'),'head':((0,-.25,zneck),(0,-.25,cz+.4),'spine')}
 for side,label in [(-1,'L'),(1,'R')]:specs['arm.'+label]=((side*w,-.24,1.64*h),(side*(w+.11),.06,1.37*h),'spine');specs['forearm.'+label]=((side*(w+.11),.06,1.37*h),(side*.30,.54,1.30),'arm.'+label)
 for name,(a,b,parent) in specs.items():
  bone=data.edit_bones.new(name);bone.head=a;bone.tail=b
  if parent:bone.parent=data.edit_bones[parent]
 bpy.ops.object.mode_set(mode='OBJECT');bpy.ops.object.select_all(action='DESELECT')
 # Join each material as its own skinned garment, retaining editable clothing.
 groups={}
 for o,bone in PARTS:
  g=o.vertex_groups.new(name=bone);g.add(list(range(len(o.data.vertices))),1,'REPLACE');groups.setdefault(o.data.materials[0].name,[]).append(o)
 for name,objects in groups.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();o=bpy.context.object;o.name='Courier_'+name;o.parent=rig;mod=o.modifiers.new('Courier skin','ARMATURE');mod.object=rig
 for clip in ['Drive','Celebrate']:
  action=bpy.data.actions.new(clip);rig.animation_data_create();rig.animation_data.action=action
  for frame,t in [(1,0),(12,1),(24,0),(36,-1),(48,0)]:
   for name in ['spine','head','arm.L','arm.R']:
    b=rig.pose.bones[name];b.rotation_mode='XYZ';b.rotation_euler=(0,0,t*(.018 if name=='head' else .009))
    if clip=='Celebrate' and name.startswith('arm.'):b.rotation_euler[1]=t*(.55 if name.endswith('L') else -.55)
    b.keyframe_insert('rotation_euler',frame=frame,group=name)
  track=rig.animation_data.nla_tracks.new();track.name=clip;track.strips.new(clip,1,action);rig.animation_data.action=None
 bpy.context.scene.frame_set(1)
# Fit each uniform around its pilot and keep gear below the open sail.
DRIVERS={
 'veya':('rogue',1.09,1.09,()),
 'orro':('barbarian',1.20,1.00,()),
 'nessa':('mage',.94,1.02,()),
 'cael':('rogue_hooded',1.02,1.15,()),
 'lumi':('mage',1.02,1.04,('Mage_Hat',)),
 'brin':('knight',1.18,1.10,('Knight_Helmet',)),
 'suri':('knight',.98,1.05,()),
 'tavi':('barbarian',.90,.92,('Barbarian_Hat',)),
}

def race_equipment(c,root):
 """Working cargo gives each vehicle a recognizable rear profile."""
 job=c['id'];paint=material('Crew enamel',c['color'],.32);trim=material('Crew brass',c['accent'],.52)
 dark=material('Rubberized leather','#383e3c');canvas=material('Oiled canvas','#e5d5ad')
 if job=='orro':
  for side in (-1,1):
   for i in range(2):
    x=side*(.56+.20*i);bar('Upright exhaust',(x,-.97,1.02),(x,-1.32,1.65+.28*i),.105,dark,root)
    torus('Exhaust collar',(x,-1.32,1.65+.28*i),.105,.030,trim,root)
  box('Mechanic toolbox',(0,-1.43,.91),(.98,.32,.28),paint,root,bevel=.06)
 elif job=='nessa':
  for side in (-1,1):
   for i in range(3):
    x=side*(.51+i*.13);z=1.04+i*.10
    verts=[(x,-.45,z),(x+side*.21,-.85,z+.19),(x+side*.19,-1.30,z+.37),(x,-1.55,z+.52),(x-side*.09,-.99,z+.21)]
    mesh('Leaf vane',verts,[(0,1,2,3),(0,3,4)],[paint,trim],[0,1],root)
    bar('Leaf midrib',verts[0],verts[3],.021,trim,root)
 elif job=='cael':
  for side in (-1,1):
   verts=[(side*.52,-.59,1.05),(side*.74,-1.42,1.07),(side*1.16,-1.68,1.94),(side*.92,-1.05,1.72)]
   mesh('Swept tailplane',verts,[(0,1,2),(0,2,3)],[paint,canvas],[0,1],root)
   bar('Wing spar',verts[0],verts[2],.039,trim,root)
 elif job=='lumi':
  for side in (-1,1):
   x=side*.74;bar('Lamp bracket',(side*.52,-.82,1.06),(x,-1.1,1.62),.036,trim,root)
   orb('Moonlamp',(x,-1.10,1.47),(.18,.17,.26),material('Violet lamp','#edaaf3',.14,.85),root)
   for z in (1.27,1.67):cylinder('Lantern cap',(x,-1.10,z),.16,.07,dark,root)
   torus('Lamp cage',(x,-1.1,1.47),.21,.018,trim,root,(math.pi/2,0,0))
 elif job=='brin':
  for side in (-1,1):
   x=side*.71;cylinder('Tow drum',(x,-1.11,1.34),.28,.45,dark,root,(0,math.pi/2,0))
   for j in (-2,-1,0,1,2):torus('Coiled line',(x+j*.072,-1.11,1.34),.26,.045,canvas,root,(0,math.pi/2,0))
   bar('Towing frame',(x,-.65,1.0),(x,-1.36,1.69),.062,trim,root)
 elif job=='suri':
  for i in range(4):
   x=(i-1.5)*.27;z=1.10+(i%2)*.105
   bar('Rolled chart',(x,-.80,z),(x+.19,-1.38,z+.43),.123,canvas,root)
   bar('Chart band',(x+.09,-1.08,z+.21),(x+.12,-1.16,z+.27),.13,paint,root)
  box('Document case',(0,-1.06,1.04),(1.19,.51,.22),dark,root,bevel=.06)
 elif job=='tavi':
  for side in (-1,1):
   verts=[(side*.60,-.62,1.05),(side*1.25,-.99,1.45),(side*1.19,-1.46,1.49),(side*.59,-1.30,1.09)]
   mesh('Survey wing',verts,[(0,1,2,3)],[paint],parent=root)
   for i in range(3):
    x=side*(.68+.21*i);bar('Canvas rib',(x,-.78-i*.10,1.14+i*.12),(x,-1.32-i*.04,1.16+i*.12),.024,trim,root)
  bar('Signal aerial',(.61,-1.02,1.10),(.76,-1.15,2.1),.022,dark,root)
  mesh('Survey pennant',[(.76,-1.15,2.10),(.76,-1.56,2.0),(.76,-1.15,1.88)],[(0,1,2)],[trim],parent=root)

def racer(c):
 reset();root=empty('RacerRoot');paint=material('Enamel',c['color'],.42);cream=material('Ivory','#ded6bf',.15);metal=material('Copper',c['accent'],.72);dark=material('Chassis','#263a3b',.55);rubber=material('Rubber','#242c2b');light=material('Galeheart amber','#ffc363',.15,1.2)
 wide={'orro':1.12,'brin':1.18,'nessa':.93,'tavi':.91}.get(c['id'],1);length={'cael':1.12,'lumi':1.06,'tavi':.92}.get(c['id'],1)
 box('Tub chassis',(0,0,.57),(1.48*wide,2.7*length,.24),dark,root,bevel=.12)
 # A sculpted tapered fairing; broad rear shoulders taper into the nose.
 loft('Sculpted nose',[(.68,0,.85*length,.63*wide,.75*length),(.78,0,.86*length,.66*wide,.78*length),(.94,0,.82*length,.55*wide,.69*length),(1.03,0,.71*length,.39*wide,.46*length)],cream,root,n=32)
 curve('Nose enamel spine',[(0,.26,.99),(0,.65,1.05),(0,1.20,1.0),(0,1.47,.84)],.065,paint,root)
 box('Rear power bay',(0,-1.0,.84),(1.46*wide,.57,.42),paint,root,bevel=.16)
 for side in [-1,1]:
  curve('Tubular frame',[(side*.65,-1.28,.50),(side*.87,-.80,.55),(side*.88,.62,.55),(side*.57,1.56,.55)],.055,metal,root)
  box('Side fairing',(side*.77*wide,-.03,.76),(.24,1.55*length,.27),paint,root,bevel=.10)
  for front,y in [('F',1.02*length),('R',-1.03*length)]:
   wheel=empty('Wheel_'+front+('_L' if side<0 else '_R'),(side*1.04*wide,y,.49),root)
   torus('Sport tire',(0,0,0),.335,.145,rubber,wheel,(0,math.pi/2,0));cylinder('Wheel rim',(side*.035,0,0),.275,.30,metal,wheel,(0,math.pi/2,0),24)
   torus('Rim inset',(side*.20,0,0),.223,.025,cream,wheel,(0,math.pi/2,0));cylinder('Hub center',(side*.20,0,0),.083,.04,dark,wheel,(0,math.pi/2,0),16)
   for j in range(6):
    a=j*math.tau/6;bar('Cast spoke',(side*.225,.065*math.sin(a),.065*math.cos(a)),(side*.225,.22*math.sin(a+.20),.22*math.cos(a+.20)),.023,paint,wheel)
   for j in range(16):
    a=j*math.tau/16;o=box('Tire tread',(0,.468*math.sin(a),.468*math.cos(a)),(.24,.034,.012),dark,wheel,bevel=.003);o.rotation_euler.x=-a
   bar('Suspension',(side*.55,y-.18,.65),(side*.98*wide,y,.49),.04,dark,root);bar('Suspension',(side*.55,y+.18,.65),(side*.98*wide,y,.49),.035,metal,root)
   torus('Shock spring',(side*.86*wide,y,.66),.065,.016,metal,root)
  orb('Lamp housing',(side*.48,1.44*length,.84),(.15,.12,.13),dark,root);orb('Lamp glass',(side*.48,1.53*length,.84),(.115,.04,.095),light,root)
  for j in range(4):box('Engine vent',(side*.74,-.93+j*.095,.97),(.045,.045,.18),dark,root,bevel=.015)
  curve('Exhaust',[(side*.55,-1.0,.64),(side*.68,-1.38,.68),(side*.66,-1.52,.79)],.066,metal,root)
 curve('Front bumper',[(-.69,1.43,.49),(-.51,1.69,.54),(0,1.74,.56),(.51,1.69,.54),(.69,1.43,.49)],.055,metal,root)
 box('Seat cushion',(0,-.35,.96),(.70,.69,.18),dark,root,bevel=.08);seat=box('Seatback',(0,-.67,1.25),(.71,.14,.60),paint,root,bevel=.09);seat.rotation_euler[0]=-.12
 bar('Steering column',(0,.60,.78),(0,.61,1.30),.045,metal,root);torus('Steering wheel',(0,.61,1.30),.29,.035,dark,root,(math.pi/2,0,0));bar('Steering spoke',(-.22,.61,1.30),(.22,.61,1.30),.022,metal,root)
 torus('Core cage',(0,-1.15,1.55),.36,.037,metal,root,(math.pi/2,0,0));torus('Core gimbal',(0,-1.15,1.55),.32,.025,paint,root,(0,math.pi/2,0));orb('Energy core',(0,-1.15,1.55),(.18,.17,.23),light,root,segments=24)
 for side in [-1,1]:bar('Core brace',(side*.30,-1.15,.88),(side*.27,-1.15,1.81),.027,metal,root)
 # Role-specific kart silhouette, not a colour swap.
 if c['id'] in ['orro','brin']:
  for side in [-1,1]:box('Utility pannier',(side*.64,-.94,1.12),(.34,.50,.41),cream,root,bevel=.05);box('Pannier latch',(side*.64,-.67,1.16),(.08,.03,.10),metal,root)
 elif c['id']=='nessa':
  for side in [-1,1]:curve('Fern fairing',[(side*.5,-1.1,.9),(side*1.0,-.45,1.05),(side*.75,.5,.8)],.09,paint,root)
 elif c['id']=='cael':
  for side in [-1,1]:box('Navigator fin',(side*.75,-1.10,1.12),(.08,.50,.55),paint,root,bevel=.04)
 elif c['id']=='suri':box('Map chest',(0,-1.10,1.04),(1.03,.41,.19),cream,root,bevel=.04)
 sail=empty('Sail',(0,-1.22,1.11),root);bar('Mast',(0,0,0),(0,0,1.85),.03,metal,sail)
 verts=[(-2.1,0,1.24),(-1.05,.19,1.62),(0,0,1.9),(1.05,.19,1.62),(2.1,0,1.24),(0,.48,.7)]
 mesh('Sail cloth',verts,[(0,1,5),(1,2,5),(2,3,5),(3,4,5)],[cream,paint],[0,1,1,0],sail)
 for i in range(4):bar('Sail leading edge',verts[i],verts[i+1],.024,metal,sail)
 for i in [0,1,3,4]:bar('Sail batten',verts[i],verts[5],.012,metal,sail)
 from runpy import run_path
 riders=run_path(str(ROOT/'scripts/courier-art.py'))
 profile=PROFILES[c['id']];h=profile['h']
 bind_driving_rig(root,profile['w'],h,1.79*h,2.12*h)
 base,width,height,hat=DRIVERS[c['id']]
 riders['fit_rider'](root,ROOT/'art/third-party/kaykit'/(base+'-rest.glb'),c['id'],width,height,hat)
 if c['id']=='veya':
  riders['storm_equipment'](root,mesh,empty,material,box,bar)
 else:
  race_equipment(c,root)
 export(c['id'])

def circuit():
 reset();random.seed(44);course=json.loads((OUT/'course.json').read_text());rows=course['rows'];root=empty('LanternwindHarbor')
 stone=material('Limestone','#dfd7bf');road=material('Paving','#b5b5a0');edge=material('Enamel','#418f8d',.2);brass=material('Brass','#cf9d56',.5);rock=material('Basalt','#738681');grass=material('Moss','#8c9c66');roof=material('Terracotta','#b56d50');glass=material('Beacon glass','#ffca7e',.2,1.2);cloud=material('Cloud','#e5eef0')
 verts=[(p['x'],-p['z'],p['y']) for row in rows for p in row['vertices']];faces=[];indices=[]
 for i in range(len(rows)):
  for j in range(6):faces.append((i*7+j,i*7+j+1,((i+1)%len(rows))*7+j+1,((i+1)%len(rows))*7+j));indices.append(2 if j in [0,5] else 1 if j in [1,4] else 0)
 o=mesh('RideableRoad',verts,faces,[road,stone,edge],indices,root);mod=o.modifiers.new('Bridge deck','SOLIDIFY');mod.thickness=.65
 for j in [0,6]:
  v=[];f=[]
  for row in rows:
   p=row['vertices'][j];v.extend([(p['x'],-p['z'],p['y']+.15),(p['x'],-p['z'],p['y']+.8)])
  for i in range(len(rows)):f.append((i*2,((i+1)%len(rows))*2,((i+1)%len(rows))*2+1,i*2+1))
  mesh('Balustrade',v,f,[stone],parent=root)
 for i in range(0,len(rows),20):
  p=rows[i]['vertices'][3];cylinder('Bridge pier',(p['x'],-p['z'],p['y']-8),1.25,15,stone,root)
  for j in [0,6]:
   q=rows[i]['vertices'][j];bar('Lamp post',(q['x'],-q['z'],q['y']+.8),(q['x'],-q['z'],q['y']+3.1),.10,brass,root);orb('Lantern',(q['x'],-q['z'],q['y']+3.1),(.25,.25,.4),glass,root,segments=12)
 def island(x,y,z,r):
  cone('Floating basalt',(x,y,z-12),r*.40,r*.96,24,rock,root,18);cone('Basalt shelf',(x,y,z-2.2),r*.96,r*1.03,4,stone,root,24);cylinder('Garden crown',(x,y,z),r,.8,grass,root,vertices=32)
 def house(x,y,z,s=1):
  box('Courier house',(x,y,z+3*s),(6*s,5*s,6*s),stone,root);cone('Roof',(x,y,z+7*s),5*s,0,3*s,roof,root,4);box('Door',(x,y+2.53*s,z+1.8*s),(1.3*s,.08,3.6*s),edge,root)
  for side in [-1,1]:box('Window',(x+side*1.75*s,y+2.55*s,z+4*s),(1.1*s,.08,1.4*s),glass,root)
 for x,y,z,r in [(15,-85,-4,57),(120,-15,7,44),(90,67,13,38),(-25,15,8,33),(-115,54,23,34),(-125,-53,8,30)]:
  island(x,y,z,r)
  for j in range(5):a=j*math.tau/5;house(x+math.cos(a)*r*.58,y+math.sin(a)*r*.58,z+1,random.uniform(.7,1.15))
  for j in range(6):
   a=j*2.4;tx=x+math.cos(a)*r*.83;ty=y+math.sin(a)*r*.83;cylinder('Tree trunk',(tx,ty,z+2),.35,4,roof,root,vertices=8);orb('Tree crown',(tx,ty,z+5),(2.3,2.1,3.1),grass,root,segments=12)
 x,y,z=115,-15,8;cylinder('Tower base',(x,y,z+2),10,4,stone,root);cone('Lighthouse',(x,y,z+19),6.5,4.8,34,stone,root,24)
 for h in [12,24,34]:torus('Tower band',(x,y,z+h),5.6,.35,edge,root)
 cylinder('Beacon',(x,y,z+40),4,7,glass,root);cone('Beacon roof',(x,y,z+45),6,0,4,brass,root)
 rotor=empty('WindmillRotor',(x,y+5,z+25),root)
 for i in range(6):
  a=i*math.tau/6;d=Vector((math.sin(a),0,math.cos(a)));p=Vector((math.cos(a),0,-math.sin(a)));mesh('Windmill sail',[d*4-p*.4,d*15-p*2,d*15+p*2,d*4+p*.4],[(0,1,2,3)],[stone],parent=rotor);bar('Rotor spar',(0,0,0),d*15,.16,brass,rotor)
 for frame,a in [(1,0),(121,math.tau)]:rotor.rotation_euler[1]=a;rotor.keyframe_insert('rotation_euler',frame=frame)
 p=rows[0]['vertices'][3];x,y,z=p['x'],-p['z'],p['y']
 for side in [-1,1]:cylinder('Start arch',(x,y+side*13,z+5),.65,10,stone,root)
 bar('Arch beam',(x,y-13,z+10),(x,y+13,z+10),.38,brass,root);torus('Rally sun',(x,y,z+10),1.8,.25,brass,root,(0,math.pi/2,0))
 for i in range(55):
  a=random.uniform(0,math.tau);r=random.uniform(80,430);orb('Cloud bank',(math.cos(a)*r,math.sin(a)*r,random.uniform(-70,-32)),(random.uniform(13,40),random.uniform(12,30),random.uniform(4,8)),cloud,root,segments=12)
 water=material('Cloudfall','#9bd7dc',.1,.15)
 for x,y,z in [(62,-88,-5),(122,52,13),(-130,81,23)]:box('Waterfall',(x,y,z-23),(3.5,1.2,47),water,root)
 for i in range(9):a=i*2.4;px=math.cos(a)*340;py=math.sin(a)*340;pz=random.uniform(-10,50);island(px,py,pz,random.uniform(10,25));house(px,py,pz+1,.8)
 # High cloud banks and a second wind beacon give the horizon depth.
 for i in range(20):
  a=i*2.4;r=360+random.uniform(-35,60);orb('Horizon cloud',(math.cos(a)*r,math.sin(a)*r,random.uniform(-5,28)),(random.uniform(25,45),random.uniform(18,35),random.uniform(7,14)),cloud,root,segments=12)
 island(110,150,18,28);cylinder('North beacon',(110,150,42),4,45,stone,root);cylinder('North lantern',(110,150,68),3.8,7,glass,root);cone('North roof',(110,150,74),6,0,5,brass,root)
  # Architectural detail uses the same centerline as the rideable road.
 iron=material('Harbor iron','#36595b',.55);plaster=material('Warm plaster','#dcccb0');wood=material('Shutters','#417874');fabric=material('Sail canvas','#ebd8b4');tile=material('Roof seam','#8e5749');leaf=material('Canopy light','#a2af6e')
 for i in range(0,len(rows),8):
  row=rows[i];nxt=rows[(i+1)%len(rows)]['vertices'][3];p=row['vertices'][3];dx=nxt['x']-p['x'];dy=-(nxt['z']-p['z']);yaw=math.atan2(dy,dx)
  # Small barrier posts and a continuous top rail give scale and depth.
  for side,j in [(-1,0),(1,6)]:
   q=row['vertices'][j];bar('Rail upright',(q['x'],-q['z'],q['y']+.45),(q['x'],-q['z'],q['y']+1.15),.055,iron,root)
   t=rows[(i+8)%len(rows)]['vertices'][j];bar('Rail cap',(q['x'],-q['z'],q['y']+1.14),(t['x'],-t['z'],t['y']+1.14),.065,brass,root)
  if i%32==0:
   # A suspended stone arch under the deck, visible from the next bridge.
   a=row['vertices'][0];b=row['vertices'][6];va=Vector((a['x'],-a['z'],a['y']-1));vb=Vector((b['x'],-b['z'],b['y']-1));points=[]
   for k in range(13):
    t=k/12;v=va.lerp(vb,t);v.z-=4*math.sin(t*math.pi);points.append(v)
   curve('Bridge arch',points,.30,stone,root)
  if i%56==0:
   for side,j in [(-1,0),(1,6)]:
    q=row['vertices'][j];x,y,z=q['x'],-q['z'],q['y'];bar('Pennant mast',(x,y,z+1),(x,y,z+5.8),.065,brass,root)
    d=Vector((math.cos(yaw),math.sin(yaw),0));o=mesh('Harbor pennant',[(x,y,z+5.5),Vector((x,y,z+5.5))+d*1.8,Vector((x,y,z+3.4))+d*1.4,(x,y,z+3.2)],[(0,1,2,3)],[edge if side<0 else fabric],parent=root)
 # Start-line ceramic inlay is fitted to the ribbon, not a floating rectangle.
 for i in range(3):
  row=rows[i];other=rows[(i+1)%len(rows)]
  for j in range(1,5):
   q=[]
   for rr,k in [(row,j),(row,j+1),(other,j+1),(other,j)]:p=rr['vertices'][k];q.append((p['x'],-p['z'],p['y']+.022))
   mesh('Grid inlay',q,[(0,1,2,3)],[cream if (i+j)%2 else iron] if 'cream' in locals() else [fabric if (i+j)%2 else iron],parent=root)
 # Quayside town: tall narrow houses, timber shutters, cornices and balconies.
 for x,y,z,r in [(15,-85,-4,57),(120,-15,7,44),(90,67,13,38),(-25,15,8,33),(-115,54,23,34),(-125,-53,8,30)]:
  for j in range(5):
   a=j*math.tau/5;hx=x+math.cos(a)*r*.58;hy=y+math.sin(a)*r*.58
   for floor in [3.0,5.3]:
    for side in [-1,1]:
     xx=hx+side*1.6;box('Window recess',(xx,hy+2.6,z+floor),(1.08,.10,1.35),iron,root,bevel=.03);box('Window glass',(xx,hy+2.67,z+floor),(.72,.035,1.03),glass,root,bevel=.01)
     box('Stone lintel',(xx,hy+2.72,z+floor+.72),(1.35,.25,.16),plaster,root,bevel=.03);box('Window sill',(xx,hy+2.76,z+floor-.72),(1.35,.38,.15),plaster,root,bevel=.03)
     for sd in [-1,1]:box('Timber shutter',(xx+sd*.50,hy+2.74,z+floor),(.24,.09,1.18),wood,root,bevel=.02)
   box('Eave',(hx,hy,z+6.1),(6.6,5.5,.24),wood,root,bevel=.05);box('Chimney',(hx+1.8,hy-1,z+7.5),(.70,.70,2.1),stone,root,bevel=.05)
   box('Chimney cap',(hx+1.8,hy-1,z+8.6),(.95,.95,.18),tile,root,bevel=.03)
   if j%2==0:
    box('Balcony deck',(hx,hy+3.2,z+2.5),(3.4,1.8,.22),plaster,root,bevel=.04)
    bar('Balcony rail',(hx-1.6,hy+4.0,z+3.4),(hx+1.6,hy+4.0,z+3.4),.055,iron,root)
    for k in range(7):bar('Baluster',(hx-1.5+k*.5,hy+4.0,z+2.6),(hx-1.5+k*.5,hy+4.0,z+3.4),.035,iron,root)
  # A patterned town pavilion / delivery depot.
  box('Depot foundation',(x,y,z+.8),(11,8,1.0),plaster,root,bevel=.18)
  for side in [-1,1]:
   for v in [-1,1]:cylinder('Depot pillar',(x+side*4.6,y+v*3,z+3.8),.24,6,stone,root,vertices=12)
  cone('Depot roof',(x,y,z+7.6),8,0,2.2,edge,root,4)
  box('Depot trim',(x,y,z+6.8),(11.5,8.5,.25),brass,root,bevel=.04)
  for k in range(4):
   a=k*2.4;tx=x+math.cos(a)*r*.82;ty=y+math.sin(a)*r*.82
   orb('Layered canopy',(tx+1.3,ty-.6,z+5.4),(2.5,2.7,1.6),leaf,root,segments=12);orb('Layered canopy',(tx-.8,ty+.4,z+6.9),(2.3,2.2,1.8),grass,root,segments=12)
 # The wind beacon has a metal gallery and glazed mullions.
 for k in range(16):
  a=k*math.tau/16;xx=115+math.cos(a)*4.25;yy=-15+math.sin(a)*4.25;bar('Beacon mullion',(xx,yy,44),(xx,yy,51),.07,brass,root)
 torus('Beacon gallery',(115,-15,43),6.5,.18,brass,root)
 for k in range(24):
  a=k*math.tau/24;bar('Gallery post',(115+6.5*math.cos(a),-15+6.5*math.sin(a),42),(115+6.5*math.cos(a),-15+6.5*math.sin(a),44),.055,iron,root)

 bpy.context.scene.frame_set(1);export('lanternwind-harbor')
def powers():
 reset();root=empty('PowerObjects');gold=material('Power brass','#e5ac58',.6);teal=material('Power teal','#52c5c5',.3,1);cream=material('Paper','#eee4c9')
 for name in ['anchor','spark','needle','tailwind','echo','tempest']:
  node=empty('Power_'+name,parent=root)
  if name=='anchor':
   torus('Anchor eye',(0,0,.6),.18,.05,gold,node,(math.pi/2,0,0));bar('Anchor stem',(0,0,0),(0,0,.6),.08,gold,node)
   for side in [-1,1]:bar('Anchor hook',(0,0,.1),(side*.45,0,.25),.07,teal,node)
  elif name=='needle':mesh('Paperwing',[(-.55,0,0),(0,1,0),(.55,0,0),(0,0,.22)],[(0,1,3),(1,2,3),(2,0,3)],[cream,teal],[0,1,0],node)
  elif name=='spark':orb('Spark',(0,0,.2),(.23,.23,.23),teal,node);torus('Spark ring',(0,0,.2),.35,.045,gold,node)
  elif name=='tempest':
   orb('Storm',(0,0,.3),(.25,.25,.3),teal,node)
   for z,r in [(0,.5),(.35,.35),(.65,.2)]:torus('Storm orbit',(0,0,z),r,.035,gold,node)
  else:torus('Wind ring',(0,0,.25),.4,.07,teal,node,(math.pi/2,0,0));orb('Wind core',(0,0,.25),(.15,.15,.15),gold,node)
 export('powers')
if __name__ == '__main__':
 for c in ROSTER:racer(c)
 circuit();powers()
 from runpy import run_path
 run_path(str(ROOT/'scripts/harbor-quay.py'))['build_quay'](globals())
 print('GALEHEART_BUILD_COMPLETE',flush=True)
