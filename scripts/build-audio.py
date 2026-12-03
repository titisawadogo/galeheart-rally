"""Deterministic original synthesis: no recordings, samples, or song transcriptions."""
from pathlib import Path
import wave,math,random,json
ROOT=Path(__file__).resolve().parents[1]/'assets/galeheart-rally/audio';ROOT.mkdir(exist_ok=True)
RATE=22050

def save(name,data):
 import array
 peak=max(.01,max(abs(x) for x in data));samples=array.array('h',(int(max(-1,min(1,x/peak*.83))*32767) for x in data))
 with wave.open(str(ROOT/(name+'.wav')),'wb') as f:f.setparams((1,2,RATE,len(data),'NONE','not compressed'));f.writeframes(samples.tobytes())
def add(data,start,length,freq,amp=.1,kind='pluck'):
 start=int(start*RATE);n=int(length*RATE)
 for j in range(n):
  if start+j>=len(data):break
  t=j/RATE;env=min(1,t/.008)*math.exp(-t*(5 if kind=='pluck' else 1.5))*(min(1,(length-t)/.05))
  v=math.sin(math.tau*freq*t)+.23*math.sin(math.tau*freq*2*t)+.08*math.sin(math.tau*freq*3*t)
  data[start+j]+=v*env*amp
beat=60/132;duration=64*beat;data=[0.0]*int(duration*RATE)
chords=[[50,57,62,66],[47,54,59,62],[43,50,55,59],[45,52,57,61]]
melody=[74,78,81,78,76,74,69,73,74,81,83,81,78,76,73,69,71,74,78,76,74,71,67,69,73,76,81,78,76,73,69,73]
for bar in range(16):
 chord=chords[bar%4]
 for k in chord:add(data,bar*4*beat,beat*3.8,440*2**((k-69)/12),.035,'pad')
 for b in range(4):
  start=(bar*4+b)*beat;add(data,start,beat*.6,440*2**((chord[0]-12-69)/12),.11)
  note=melody[(bar*4+b)%len(melody)];add(data,start,beat*.7,440*2**((note-69)/12),.10)
  if b%2:add(data,start+beat*.5,beat*.3,440*2**((note+7-69)/12),.04)
  for j in range(int(.12*RATE)):
   t=j/RATE;idx=int(start*RATE)+j
   if idx<len(data):data[idx]+=math.sin(math.tau*(48*t+35*.025*(1-math.exp(-t/.025))))*math.exp(-t*35)*.15
for i in range(int(.02*RATE)):data[i]*=i/(.02*RATE);data[-i-1]*=i/(.02*RATE)
save('harbor-flight',data)
rng=random.Random(332)
for name,seconds,f0,f1 in [('ui',.12,700,1000),('crystal',.22,900,1500),('boost',.55,150,650),('hit',.35,180,45),('power',.4,450,1000),('countdown',.18,500,500),('go',.5,750,1200),('finish',1.8,520,1040),('sail',.7,150,500)]:
 data=[]
 for i in range(int(seconds*RATE)):
  t=i/RATE;phase=math.tau*(f0*t+(f1-f0)*t*t/(2*seconds));env=min(1,t/.01)*max(0,1-t/seconds)**1.3
  noise=(rng.random()*2-1)*(.5 if name in ['hit','sail','boost'] else .03)
  value=(math.sin(phase)+.28*math.sin(phase*1.5)+noise)*env
  if name=='finish':value=(math.sin(math.tau*[523.25,659.25,783.99,1046.5][min(3,int(t/.4))]*t)+noise)*env
  data.append(value)
 save(name,data)
(ROOT/'provenance.json').write_text(json.dumps({'authoring':'Original deterministic composition and synthesized effects from scripts/build-audio.py','third_party_recordings':False,'music_bpm':132,'music_seconds':duration},indent=2))
print('Original music and nine sound effects generated.')
