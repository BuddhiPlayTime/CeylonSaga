import {makeHouse} from './house.mjs';
import {makeGranary} from './granary.mjs';
import {makeWatchtower} from './watchtower.mjs';
import {makeLumberCamp} from './lumber-camp.mjs';
import {makeQuarry} from './quarry.mjs';
import {makePalace} from './palace.mjs';
import {makeBarrack} from './barrack.mjs';
import {makeMarketplace} from './marketplace.mjs';
import {makeStable} from './stable.mjs';
import {makeBallistaPart} from './ballista.mjs';

// Keep source transforms and pack the finished meshes for lazy decoding.
// Storage is built at runtime. The ballista uses only the upgraded foundation.
export async function makeUluAssets(){
  const models=[];
  for(const generate of [makeHouse,makeGranary,makeWatchtower,makeLumberCamp,makeQuarry,
      makePalace,makeBarrack,makeMarketplace,makeStable,()=>makeBallistaPart('Foundation')]){
    const {attrs,index}=await generate(2);
    const data={index};
    for(const [key,value] of Object.entries(attrs)){
      const floats=new Float32Array(Uint8Array.from(Buffer.from(value,'base64')).buffer);
      const packed=key==='position'?Int16Array.from(floats,v=>Math.round(v*256)):
        key==='normal'?Int8Array.from(floats,v=>Math.round(v*127)):
        Uint8Array.from(floats,v=>Math.round(Math.min(1,Math.max(0,v))*255));
      data[key]=Buffer.from(packed.buffer).toString('base64');
    }
    models.push(data);
  }
  return models;
}
