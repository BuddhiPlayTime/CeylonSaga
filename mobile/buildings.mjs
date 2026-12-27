import {makeWatchtower} from './watchtower.mjs';
import {makeBarrack} from './barrack.mjs';
import {makeStable} from './stable.mjs';
import {makeHouse} from './house.mjs';
import {NodeIO} from '@gltf-transform/core';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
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

// Prefer the artist's workspace copy. A standalone Android checkout carries the same GLB.
async function mobilePalace(){
  const path='Mobile_Source/Buildings/RoyalPalace.glb';
  const source=new URL('../../'+path,import.meta.url);
  const file=existsSync(source)?source:new URL(path,import.meta.url);
  const doc=await new NodeIO().read(fileURLToPath(file));
  const nodes=doc.getRoot().listNodes().filter(n=>n.getMesh());
  const parts=nodes[0]?.getMesh().listPrimitives();
  if(nodes.length!==1||parts.length!==1||nodes[0].getWorldMatrix().some((v,i)=>v!==(i%5===0?1:0)))
    throw Error('Expected one untransformed mobile palace mesh');
  const mesh=parts[0], material=mesh.getMaterial();
  const texture=material.getBaseColorTexture();
  const position=mesh.getAttribute('POSITION').getArray();
  const normal=mesh.getAttribute('NORMAL').getArray();
  const uv=mesh.getAttribute('TEXCOORD_0').getArray();
  const indices=mesh.getIndices().getArray();
  if(!(indices instanceof Uint16Array)||!(position instanceof Float32Array)||
     !(uv instanceof Float32Array)||!(normal instanceof Float32Array)||mesh.getMode()!==4)
    throw Error('Unexpected palace vertex format');
  // Match the original width, ground the base and convert glTF UVs for TextureLoader.
  const [x,y,z]=mesh.getAttribute('POSITION').getMin([]);
  const [right,,back]=mesh.getAttribute('POSITION').getMax([]);
  const scale=13.6/(right-x);
  for(let i=0;i<position.length;i+=3){
    position[i]=(position[i]-(x+right)/2)*scale;
    position[i+1]=(position[i+1]-y)*scale;
    position[i+2]=(position[i+2]-(z+back)/2)*scale;
  }
  for(let i=1;i<uv.length;i+=2)uv[i]=1-uv[i];
  return {attrs:{position:encode(position),normal:encode(normal),uv:encode(uv)},index:encode(indices),
    color:'data:'+texture.getMimeType()+';base64,'+Buffer.from(texture.getImage()).toString('base64'),
    palaceMaterial:{roughness:material.getRoughnessFactor(),metalness:material.getMetallicFactor(),side:material.getDoubleSided()?2:0}};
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
    if(name==='houseAsset'||name==='house2Asset'){
      model=await makeHouse(name==='houseAsset'?1:2);
    }else if(name==='barrackAsset'||name==='barrack2Asset'){
      model=await makeBarrack(name==='barrackAsset'?1:2);
    }else if(name==='watchtowerAsset'){
      model=await makeWatchtower();
    }else if(name==='stableAsset'||name==='stable2Asset'){
      model=await makeStable(name==='stableAsset'?1:2);
    }else if(name==='royalPalaceAsset'){
      model=await mobilePalace();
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
  return parts.join('');
}
