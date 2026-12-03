import {writeFile} from 'node:fs/promises';
import {TRACK_SAMPLES,TRACK_LENGTH,SECTIONS,ROAD_HALF,BOOST_PADS,ITEM_ROWS,COIN_SPOTS,surfaceAt} from '../games/galeheart-rally/track.js';
await writeFile(new URL('../assets/galeheart-rally/course.json',import.meta.url),JSON.stringify({name:'Lanternwind Harbor',length:TRACK_LENGTH,sections:SECTIONS,roadHalf:ROAD_HALF,rows:TRACK_SAMPLES.map(p=>({s:p.s,bank:surfaceAt(p.s).bank,vertices:[-13,-12,-11,0,11,12,13].map(l=>surfaceAt(p.s,l))})),boostPads:BOOST_PADS,itemRows:ITEM_ROWS,crystals:COIN_SPOTS}));
