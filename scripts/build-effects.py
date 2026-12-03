#!/usr/bin/env python3
"""Author Galeheart's original effect textures and editable Effekseer projects.
No sample effects or sample textures are imported. Export with build-effects.mjs.
"""
from pathlib import Path
import math
import xml.etree.ElementTree as E
import struct, zlib
def png(path,rows):
 def chunk(k,v):return struct.pack('>I',len(v))+k+v+struct.pack('>I',zlib.crc32(k+v)&0xffffffff)
 path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',128,128,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(b'\0'+bytes(r) for r in rows)))+chunk(b'IEND',b''))
ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'art/effects'; OUT=ROOT/'assets/galeheart-rally/effects'
SRC.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
for kind in ['glint','streak','wind','halo','leaf']:
 rows=[]
 for y in range(128):
  row=[]
  for x in range(128):
   u=(x-63.5)/63.5;v=(y-63.5)/63.5;r=math.hypot(u,v);a=math.atan2(v,u)
   if kind=='glint': alpha=max(0,1-r)**3 + .5*math.exp(-abs(u)*55-abs(v)*3)+.5*math.exp(-abs(v)*55-abs(u)*3)
   elif kind=='streak':alpha=max(0,1-abs(v)*14)**1.5*max(0,1-abs(u))**.4
   elif kind=='wind':alpha=math.exp(-((r-(.6+.11*math.sin(a*2)))/.032)**2)*max(0,math.sin(a+.4))**.6
   elif kind=='halo':alpha=math.exp(-((r-.73)/.028)**2)*(.65+.35*math.cos(a*12)**6)+.18*math.exp(-((r-.61)/.045)**2)
   else:alpha=max(0,1-abs(u-v*.3)*6-abs(v)**1.4)**2
   row.extend((255,255,255,round(min(1,alpha)*255)))
  rows.append(row)
 png(OUT/(kind+'.png'),rows)
 png(SRC/(kind+'.png'),rows)
def el(parent,name,value=None):
 e=E.SubElement(parent,name)
 if value is not None:e.text=str(value)
 return e
def random(parent,name,lo,hi=None):
 if hi is None:hi=lo
 e=el(parent,name);el(e,'Center',(lo+hi)/2);el(e,'Max',hi);el(e,'Min',lo);return e
def vector(parent,name,x,y,z):
 e=el(parent,name)
 for key,v in zip('XYZ',[x,y,z]):random(e,key,*(v if isinstance(v,tuple) else (v,)))
 return e
def sprite(children,name,texture,count,life,size,spread=0,speed=0,growth=0,interval=.25,flat=False,rotate=0,y=0):
 n=el(children,'Node');el(n,'Name',name)
 cv=el(n,'CommonValues');mg=el(cv,'MaxGeneration');el(mg,'Value',count);random(cv,'Life',life);random(cv,'GenerationTime',interval)
 # Parent translation is sampled at creation, so emitted wind trails stay in the world.
 el(cv,'LocationEffectType',2)
 loc=el(n,'LocationValues');el(loc,'Type',1);pva=el(loc,'PVA');vector(pva,'Location',(-spread,spread),y,(-spread,spread));vector(pva,'Velocity',(-speed,speed),(.01,speed*.6+.01),(-speed,speed))
 rot=el(n,'RotationValues');el(rot,'Type',1);rp=el(rot,'PVA');vector(rp,'Rotation',90 if flat else 0,0,(0,360));vector(rp,'Velocity',0,0,rotate)
 sc=el(n,'ScalingValues');el(sc,'Type',3);sp=el(sc,'SinglePVA');random(sp,'Scale',size*.7,size*1.15);random(sp,'Velocity',growth)
 rc=el(n,'RendererCommonValues');el(rc,'ColorTexture',texture+'.png');el(rc,'AlphaBlend',2);el(rc,'FadeInType',1);el(el(rc,'FadeIn'),'Frame',2);el(rc,'FadeOutType',1);el(el(rc,'FadeOut'),'Frame',max(6,life*.7));el(rc,'ZTest',True);el(rc,'ZWrite',False)
 draw=el(n,'DrawingValues');el(draw,'Type',2);el(el(draw,'Sprite'),'Billboard',2 if flat else 3)
 return n
recipes={
 'impact':[('Impact cuts','streak',18,22,1.6,.15,.24,-.025,.1,False,4,0),('Contact flash','glint',2,14,3,0,0,-.06,.1,False,0,0)],
 'gust':[('Wind arcs','wind',5,32,2.6,.3,.035,.025,3,False,6,0),('Air streaks','streak',14,25,.7,.6,.07,-.008,1,False,2,0)],
 'aegis':[('Bloom arcs','wind',4,50,4,.3,.025,.015,4,False,2,0),('Leaf sparks','leaf',12,45,.7,1.8,.025,-.004,1,False,3,0)],
 'sonic':[('Ground crest','halo',1,36,2,0,0,.42,.1,True,0,0),('Crest sparks','streak',24,27,1,.25,.36,-.015,.1,False,1,0)],
 'rescue':[('Courier leaves','leaf',16,48,.6,1.1,.05,-.003,1,False,4,0),('Returning wind','wind',3,36,2.4,.2,.02,.03,3,False,3,0)],
 'drift':[('Drift cuts','streak',7,16,.6,.2,.05,-.015,.4,False,3,0),('Drift glints','glint',5,13,.5,.3,.09,-.014,.3,False,0,0)],
}
for key,nodes in recipes.items():
 root=E.Element('EffekseerProject');r=el(root,'Root');el(r,'Name','Root');children=el(r,'Children')
 for args in nodes:sprite(children,*args)
 el(root,'ToolVersion','1.43');el(root,'Version',3);el(root,'StartFrame',0);el(root,'EndFrame',100);el(root,'IsLoop',False)
 E.indent(root);E.ElementTree(root).write(SRC/(key+'.efkproj'),encoding='utf-8',xml_declaration=True)
print('Authored 6 effect projects and 5 original textures.')
