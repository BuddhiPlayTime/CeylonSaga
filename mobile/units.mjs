import {infantryModel} from './infantry.mjs';
import {MeshoptSimplifier as meshopt} from 'meshoptimizer';

// Triangle budgets per independently animated body. Heroes have close-up dialogue scenes.
const budgets={
  villagerAsset:4200,soldierRig:3800,archerRig:4200,forestEnemyRig:4000,
  horseAsset:5600,cavalryAsset:4300,horseArcherAsset:4600,
  abhayaAsset:9500,mahanagaAsset:9500,assaguththaAsset:6500,tissaAsset:9000,sumittaAsset:9000,
  wolfAsset:4800,ravagerAsset:4800,serpentData:null,basiliskData:null,
  bowGeometryData:780,swordAsset:800
};
const decode=(text,Type)=>new Type(Uint8Array.from(Buffer.from(text,'base64')).buffer);
const encode=a=>Buffer.from(a.buffer).toString('base64');

// Keep an original vertex at each surviving corner. Never interpolate bone IDs.
// Include bone influences in the error metric so bends at moving joints survive.
function reduce(name,attributes,original,stats) {
  const {position,normal,uv,skinIndex,skinWeight}=attributes;
  const count=position.length/3;
  if(!Number.isInteger(count)||uv.length!==count*2||normal.length!==count*3||
     (skinIndex&&(skinIndex.length!==count*4||skinWeight.length!==count*4))||
     (original&&original.some(i=>!Number.isInteger(Number(i))||i<0||i>=count)))
    throw Error('Malformed mobile mesh '+name);
  const stride=skinIndex?13:5;
  const features=new Float32Array(count*stride);
  const welded=new Uint32Array(count),seen=new Map();
  for(let i=0;i<count;i++){
    const p=i*3,u=i*2,b=i*4,offset=i*stride;
    const key=[position[p],position[p+1],position[p+2],uv[u],uv[u+1],
      normal[p],normal[p+1],normal[p+2]];
    features.set([uv[u],uv[u+1],normal[p],normal[p+1],normal[p+2]],offset);
    if(skinIndex)for(let j=b;j<b+4;j++){
      const id=skinIndex[j],w=skinWeight[j];
      key.push(id,w);
      // Hash sparse bone weights into eight continuous channels.
      features[offset+5+(id%8)]+=w;
    }
    const id=key.join(',');
    if(!seen.has(id))seen.set(id,i);
    welded[i]=seen.get(id);
  }
  const indices=original?Uint32Array.from(original,i=>welded[i]):welded;
  const weights=[.65,.65,.035,.035,.035];
  if(skinIndex)weights.push(...Array(8).fill(.08));
  const [faces]=meshopt.simplifyWithAttributes(indices,position,3,features,stride,weights,null,
    Math.min(indices.length,budgets[name]*3),.035,['Permissive']);
  const [dest,n]=meshopt.compactMesh(faces);
  if(n>65535||!faces.length||faces.length%3||faces.some(i=>i>=n))throw Error('Invalid mobile mesh '+name);
  for(const [key,a] of Object.entries(attributes)){
    const width=a.length/count;
    if(!Number.isInteger(width))throw Error(name+' malformed '+key);
    const compact=new a.constructor(n*width);
    for(let i=0;i<count;i++)if(dest[i]<n)
      for(let j=0;j<width;j++)compact[dest[i]*width+j]=a[i*width+j];
    attributes[key]=compact;
  }
  stats[name]=[indices.length/3,faces.length/3];
  return faces;
}

// Replace only the geometry data. Skeletons, bind matrices, animation tracks,
// sockets, texture references and transforms stay byte-for-byte unchanged.
function geometry(name,data,stats) {
  const attrs={}, layout={};
  const re=/(\w+):\{itemSize:(\d+),type:"(Float32Array|Uint16Array)",array:("[^"]+"|\[[^\]]+\]),normalized:!1\}/g;
  for(const [,key,size,type,raw] of data.matchAll(re)){
    const Type=type==='Float32Array'?Float32Array:Uint16Array;
    const binary=raw.startsWith('"');
    attrs[key]=binary?decode(raw.slice(1,-1),Type):Type.from(raw.slice(1,-1).split(','),Number);
    layout[key]={itemSize:Number(size),type,binary};
  }
  if(!attrs.position||!attrs.uv||!attrs.normal||(!attrs.skinWeight&&name!=='bowGeometryData'))
    throw Error('Review Android unit attributes: '+name);
  const index=data.match(/index:\{type:"Uint(?:16|32)Array",array:\[([^\]]+)\]/);
  const original=index?.[1].split(',');
  // Serpents only appear as bosses. Keep the entire source mesh intact.
  if(budgets[name]===null){
    const triangles=(original?.length??attrs.position.length/3)/3;
    stats[name]=[triangles,triangles];
    return data;
  }
  // Shared enemies keep their small mesh and a packed original for boss encounters.
  let bossMesh;
  if(['wolfAsset','ravagerAsset','forestEnemyRig'].includes(name)){
    bossMesh={attributes:{}};
    for(const [key,{itemSize,type}] of Object.entries(layout)){
      bossMesh.attributes[key]={itemSize,type,bytes:encode(attrs[key])};
    }
    if(original)bossMesh.index=encode(Uint32Array.from(original));
    stats[name+'Boss']=[(original?.length??attrs.position.length/3)/3,(original?.length??attrs.position.length/3)/3];
  }
  const faces=reduce(name,attrs,original,stats);
  const attributes={};
  for(const [key,{itemSize,type,binary}] of Object.entries(layout)){
    attributes[key]={itemSize,type,normalized:false,array:binary?encode(attrs[key]):Array.from(attrs[key])};
  }
  return JSON.stringify({attributes,bossMesh,index:{type:'Uint16Array',array:Array.from(faces)},
    groups:[{start:0,count:faces.length,materialIndex:0}]});
}

export async function optimizeUnits(js,stats) {
  if(!js.includes('geometries:['))return js;
  await meshopt.ready;
  const pattern=/(?:const |,)(\w+)=\{(?:asset:\{)?metadata:\{[^}]+\},(?:geometries:\[\{)?uuid:"[^"]+",type:"BufferGeometry",(?:name:"[^"]*",)?data:(\{attributes:\{[^;]*?\})(?=\}(?:\]|,soldierGrip=))/g;
  const replacements=new Map();
  for(const [rig,asset,model,colorKey='color'] of [
    ['villagerAsset','villagerTextures','Villager_Male','basecolor'],
    ['archerRig','archerAsset','Archer'],
    ['soldierRig','swordsmanAsset','Swordsman'],
    ['cavalryAsset','cavalryTextures','Horseman','basecolor'],
    ['horseArcherAsset','horseArcherTextures','Horsemen_Archer','basecolor']
  ]){
    if(!js.includes(rig+'='))continue;
    const mounted=rig==='cavalryAsset'||rig==='horseArcherAsset';
    const material=new RegExp(asset+'='+/\{(?:color|basecolor):"[^"]+",normal:"[^"]+",(?:rm:"[^"]+"|roughness:"[^"]+",metallic:"[^"]+")\}/.source);
    if(!material.test(js))throw Error('Missing material for '+model);
    const {data,textures}=await infantryModel(js,rig,asset,model);
    replacements.set(rig,data);
    // Three reads green for roughness and blue for metalness from the packed GLB map.
    const maps=mounted?{roughness:textures.rm,metallic:textures.rm}:{rm:textures.rm};
    js=js.replace(material,asset+'='+JSON.stringify({[colorKey]:textures.color,normal:textures.normal,...maps}));
  }
  js=js.replace(pattern,(full,name,data)=>{
    if(stats[name]||!Object.hasOwn(budgets,name))throw Error('Review rig '+name);
    if(replacements.has(name)){
      const replacement=replacements.get(name);
      const original=data.match(/position:\{[^}]*array:"([^"]+)"/)[1];
      stats[name]=[Buffer.byteLength(original,'base64')/36,replacement.index.array.length/3];
      return full.slice(0,-data.length)+JSON.stringify(replacement);
    }
    return full.slice(0,-data.length)+geometry(name,data,stats);
  });
  return js.replace(/const swordAsset=\{meshes:\[\{position:"([^"]+)",normal:"([^"]+)",uv:"([^"]+)"\}\]/,
    (_,p,n,u)=>{
      const attrs={position:decode(p,Float32Array),normal:decode(n,Float32Array),uv:decode(u,Float32Array)};
      const faces=reduce('swordAsset',attrs,null,stats);
      // The existing weapon loader consumes triangle lists.
      for(const [key,a] of Object.entries(attrs)){
        const width=key==='uv'?2:3;
        const list=new Float32Array(faces.length*width);
        faces.forEach((v,i)=>list.set(a.subarray(v*width,(v+1)*width),i*width));
        attrs[key]=encode(list);
      }
      return 'const swordAsset={meshes:['+JSON.stringify(attrs)+']';
    });
}
export function checkUnits(stats) {
  for(const name of Object.keys(budgets))if(!stats[name])throw Error('Missing Android unit '+name);
  console.log('Unit triangles [original, Android]',stats);
}
