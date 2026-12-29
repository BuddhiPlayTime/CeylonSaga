import {makeUluAssets} from './ulu/index.mjs';
import {makeBallistaPart} from './ballista.mjs';
import {makeMarketplace} from './marketplace.mjs';
import {makeQuarry} from './quarry.mjs';
import {makeLumberCamp} from './lumber-camp.mjs';
import {makeGranary} from './granary.mjs';
import {makeWatchtower} from './watchtower.mjs';
import {makeBarrack} from './barrack.mjs';
import {makeStable} from './stable.mjs';
import {makeHouse} from './house.mjs';
import {makePalace} from './palace.mjs';
import {MeshoptSimplifier as simplify} from 'meshoptimizer';
import sharp from 'sharp';

// Work only on packaged copies. Keep each original UV island and animated part.
const decode=s=>new Float32Array(Uint8Array.from(Buffer.from(s,'base64')).buffer);
const encode=a=>Buffer.from(a.buffer).toString('base64');

function reduce(name,xyz,normals,uv) {
  const count=xyz.length/3;
  if(count%3||normals.length!==xyz.length||uv.length!==count*2)throw Error('Invalid mesh '+name);
  // Weld repeated corners with the same UV, keeping hard lighting boundaries.
  const lut=new Map(),indices=new Uint32Array(count),attr=new Float32Array(count*5);
  for(let i=0;i<count;i++){
    const x=3*i,u=2*i;
    const key=[xyz[x],xyz[x+1],xyz[x+2],uv[u],uv[u+1],
      ...[0,1,2].map(j=>Math.round(normals[x+j]*1000))].join(',');
    if(!lut.has(key))lut.set(key,i);
    indices[i]=lut.get(key);
    attr.set([uv[u],uv[u+1],normals[x],normals[x+1],normals[x+2]],5*i);
  }
  const target=name==='royalPalaceAsset'?11000:name.endsWith('Asset')?Math.min(7200,Math.ceil(count/9)):Math.max(96,Math.ceil(count/18));
  const [faces]=target*3>=count?[indices]:simplify.simplifyWithAttributes(
    indices,xyz,3,attr,5,[.8,.8,.035,.035,.035],null,target*3,.04,['Permissive','Prune']);
  const [remap,size]=simplify.compactMesh(faces);
  if(size>65535||!faces.length)throw Error('Invalid reduced mesh '+name);
  function compact(a,n){
    const out=new Float32Array(size*n);
    for(let i=0;i<count;i++)if(remap[i]<size)
      for(let j=0;j<n;j++)out[remap[i]*n+j]=a[i*n+j];
    return encode(out);
  }
  return {attrs:{position:compact(xyz,3),normal:compact(normals,3),uv:compact(uv,2)},index:encode(new Uint16Array(faces))};
}

async function texture(src,limit) {
  const bytes=Buffer.from(src.split(',')[1],'base64');
  const result=await sharp(bytes).resize(limit,limit,{fit:'inside',withoutEnlargement:true})
    .jpeg({quality:90,chromaSubsampling:'4:4:4'}).toBuffer();
  return 'data:image/jpeg;base64,'+result.toString('base64');
}

export async function optimizeBuildings(js,stats) {
  if(!js.includes('attrs:{position:'))return js;
  await simplify.ready;
  const pattern=/(\w+)([=:])\{attrs:\{position:"([^"]+)",normal:"([^"]+)",uv:"([^"]+)"\},color:"([^"]+)",normal:"([^"]+)",rm:"([^"]+)"\}/g;
  const parts=[];
  let start=0;
  for(const m of js.matchAll(pattern)){
    const [,name,sep,p,n,u,color,normal,rm]=m;

    let model;
    if(js.startsWith('const ballistaParts=') && sep===':'){
      if(name.startsWith('tripo_part_')){
        // The new Arm includes these rigid fittings. Drop their leading commas.
        if(m.index!==start+1||js[start]!==',')throw Error('Unexpected ballista part layout');
        start=m.index+m[0].length;
        stats.before+=Buffer.byteLength(p,'base64')/36;
        stats.parts++;
        continue;
      }
      model=await makeBallistaPart(name);
    }else if(name==='houseAsset'||name==='house2Asset'){
      model=await makeHouse(name==='houseAsset'?1:2);
    }else if(name==='barrackAsset'||name==='barrack2Asset'){
      model=await makeBarrack(name==='barrackAsset'?1:2);
    }else if(name==='watchtowerAsset'){
      model=await makeWatchtower();
    }else if(name==='stableAsset'||name==='stable2Asset'){
      model=await makeStable(name==='stableAsset'?1:2);
    }else if(name==='granaryAsset'||name==='granary2Asset'){
      model=await makeGranary(name==='granaryAsset'?1:2);
    }else if(name==='lumberCampAsset'||name==='lumberCamp2Asset'){
      model=await makeLumberCamp(name==='lumberCampAsset'?1:2);
    }else if(name==='stoneQuarryAsset'||name==='stoneQuarry2Asset'){
      model=await makeQuarry(name==='stoneQuarryAsset'?1:2);
    }else if(name==='market1Asset'||name==='market2Asset'){
      model=await makeMarketplace(name==='market1Asset'?1:2);
    }else if(name==='royalPalaceAsset'){
      model=await makePalace();
      stats.palaceTriangles=Buffer.from(model.index,'base64').length/6;
    }else{
      model=reduce(name,decode(p),decode(n),decode(u));
      const limit=name.endsWith('Asset')||name==='Foundation'?768:256;
      model.color=await texture(color,limit);
      model.normal=await texture(normal,limit/2);
      model.rm=await texture(rm,128);
    }
    stats.before+=Buffer.byteLength(p,'base64')/36;
    stats.after+=Buffer.from(model.index,'base64').length/6;
    stats.parts++;
    parts.push(js.slice(start,m.index),name,sep,JSON.stringify(model));
    start=m.index+m[0].length;
  }
  parts.push(js.slice(start));
  if(stats.palaceTriangles&&!stats.ulu){
    const assets=await makeUluAssets();
    stats.ulu=assets.length;
    parts.push(';const uluAssets='+JSON.stringify(assets)+';');
  }
  return parts.join('');
}
