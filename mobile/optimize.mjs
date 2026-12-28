import {optimizeUnits,checkUnits} from './units.mjs';
import {optimizeBuildings} from './buildings.mjs';
import {profileMobile} from './profiler.mjs';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

// Injected into the packaged game only. Keep individual poses and mixers.
function mobileRig(data) {
  const loader = new T.ObjectLoader();
  const cache = mobileRig.meshes ??= new WeakMap();
  const parse = loader.parseGeometries;
  loader.parseGeometries = function(list, ...args) {
    if (!list) return parse.call(this,list,...args);
    if (!cache.has(list)) cache.set(list,parse.call(this,list,...args));
    return cache.get(list);
  };
  return loader.parse(data);
}

function mobileSize(renderer,canvas) {
  const [limit,budget] = ({
    low:[.7,600000], medium:[1,1100000], high:[1.5,2000000]
  })[canvas.dataset.quality || 'medium'];
  const ratio = Math.min(devicePixelRatio,limit,Math.sqrt(budget / Math.max(1,innerWidth*innerHeight)));
  renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio);
}

function tuneGame(file) {
  let js = readFileSync(file,'utf8');
  patch('document.querySelector("#portrait"),n=new T.WebGLRenderer({canvas:t,alpha:!0,antialias:!0})',
        'document.querySelector("#portrait"),n=window.mobilePortraitRenderer(t,T)');
  // Match the touch browser's model scale on the native release bundle.
  patch('s.add(s.ring),cacheUnitRig(s)','s.add(s.ring),s.bodyGroup.scale.multiplyScalar(2),cacheUnitRig(s)');
  patch('n.y+=a.horseman?4.2:3','n.y+=a.horseman?8.4:6');
  patch('n.mesh?5:n.horseman?4:2.75','n.mesh?5:n.horseman?8:5.5');
  patch('Se.ring.scale.setScalar(1.4)','Se.scale.multiplyScalar(2),Se.ring.scale.setScalar(.7)');
  patch('3.65:2.6,S.project(c)','3.65:2.6,(h===Se||h.bodyGroup)&&(S.y*=2),S.project(c)');
  // A new PC release may change the minifier output. Fail closed on drift.
  function patch(from,to) {
    if (!js.includes(from) || js.indexOf(from)!==js.lastIndexOf(from))
      throw Error('Review Android rendering hook for '+from);
    js=js.replace(from,()=>to);
  }
  patch('new T.ObjectLoader().parse(e.forestEnemy?', 'mobileRig(e.forestEnemy?');
  patch('new T.WebGLRenderer({canvas,antialias:!0})','profileMobile(new T.WebGLRenderer({canvas,antialias:!1}))');
  patch('const e=renderer.render.bind(renderer),t=new T.Vector2','const e=renderer.mobileOutline,t=new T.Vector2');
  patch('renderer.setSize(innerWidth,innerHeight,!1)','mobileSize(renderer,canvas)');
  patch('renderer.setPixelRatio(Math.min(devicePixelRatio,[1.5,1,.7][t]))','canvas.dataset.quality=e');
  patch('applyQuality(["low","medium"].includes(preference)?preference:"high")','applyQuality(["low","medium","high"].includes(preference)?preference:"medium")');
  patch('sun.shadow.mapSize.set(4096,4096)','sun.shadow.mapSize.set(2048,2048)');
  patch('?4096:1024;sun.shadow.mapSize','?2048:1024;sun.shadow.mapSize');
  patch('function attachVillager(',profileMobile.toString()+'\n'+mobileRig.toString()+'\n'+mobileSize.toString()+'\nfunction attachVillager(');
  // The five original factories retain their transforms, textures and animation pivots.
  for(const fn of ['createHouse','createGranary','createLumberCamp','createWatchtower','texturedBuilding']){
    const start=js.indexOf('function '+fn+'(');
    const end=js.indexOf('new T.TextureLoader',start);
    const body=js.slice(start,end);
    const vars=body.match(/const (\w+)=new T.BufferGeometry;.*?Object.entries\((\w+)\.attrs\)/);
    if(start<0||end-start>450||!vars)throw Error('Review indexed loader '+fn);
    const [,geo,asset]=vars;
    patch(body,body.replace('new T.BufferGeometry;', 'new T.BufferGeometry;'+geo+
      '.setIndex(new T.BufferAttribute(new Uint16Array(Uint8Array.from(atob('+asset+'.index),ch=>ch.charCodeAt(0)).buffer),1));'));
  }
  patch('const a=o(e.rm),s=new T.MeshStandardMaterial({map:r,normalMap:o(e.normal),roughnessMap:a,metalnessMap:a,metalness:1})',
    'const s=new T.MeshLambertMaterial({map:r,vertexColors:true,side:T.DoubleSide})');
  patch('return e===2&&(t.rotation.y+=Math.PI/30),t.scale.multiplyScalar(1.44),t}', 'return t.scale.multiplyScalar(1.44),t}');
  patch('models[stableKind].rotation.y+=12*Math.PI/180,','');
  patch('n.rotation.y+=Math.PI/2,upgradedBarrack=', 'upgradedBarrack=');
  patch('const r=n(watchtowerAsset.rm),a=new T.MeshStandardMaterial({map:o,normalMap:n(watchtowerAsset.normal),roughnessMap:r,metalnessMap:r,metalness:1})',
    'const a=new T.MeshLambertMaterial({map:o,vertexColors:true,side:T.DoubleSide})');
  patch('const r=n(granaryAsset.rm),a=new T.MeshStandardMaterial({map:o,normalMap:n(granaryAsset.normal),roughnessMap:r,metalnessMap:r,metalness:1})',
    'const a=new T.MeshLambertMaterial({map:o,vertexColors:true,side:T.DoubleSide})');
  patch('const r=n(lumberCampAsset.rm),a=new T.MeshStandardMaterial({map:o,normalMap:n(lumberCampAsset.normal),roughnessMap:r,metalnessMap:r,metalness:1})',
    'const a=new T.MeshLambertMaterial({map:o,vertexColors:true,side:T.DoubleSide})');
  patch('s.name="LumberCamp_Lvl1",s.rotation.y=Math.PI/3,','s.name="LumberCamp_Lvl1",');
  patch('n.rotation.y=models[3].children[0].rotation.y-Math.PI/3,upgradedCamp=', 'upgradedCamp=');
  patch('n.rotation.y+=Math.PI/2,upgradedGranary=', 'upgradedGranary=');
  // The Android GLB supplies a base color and scalar PBR properties, no extra maps.
  patch('const s=r(e.rm),i=new T.MeshStandardMaterial({map:a,normalMap:r(e.normal),roughnessMap:s,metalnessMap:s,metalness:1})',
    'const s=e.rm&&r(e.rm),i=e.attrs.color?new T.MeshLambertMaterial({map:a,vertexColors:true,side:T.DoubleSide}):new T.MeshStandardMaterial(e.palaceMaterial?{map:a,...e.palaceMaterial}:{map:a,normalMap:r(e.normal),roughnessMap:s,metalnessMap:s,metalness:1})');
  writeFileSync(file,js);
}

export async function optimizeMobile(out) {
  const dist=join(out,'dist'), files=readdirSync(dist);
  tuneGame(join(dist,files.find(f=>f.startsWith('game.'))));
  mkdirSync(join(out,'textures'),{recursive:true});
  const seen=new Map(),units={};
  const stats={before:0,after:0,parts:0};
  let before=0,after=0;
  for(const name of files.filter(f=>f.startsWith('assets.'))) {
    const file=join(dist,name);
    const js=await optimizeUnits(await optimizeBuildings(readFileSync(file,'utf8'),stats),units);
    let start=0;
    const parts=[];
    for(const m of js.matchAll(/data:image\/(jpeg|png);base64,([\w+/=]+)/g)) {
      const bytes=Buffer.from(m[2],'base64');
      const hash=createHash('sha256').update(bytes).digest('hex');
      if(!seen.has(hash)) {
        const image=sharp(bytes);
        const {width,height,format}=await image.metadata();
        const url='textures/'+hash+'.'+format;
        const resize=Math.max(width,height)>1024;
        if(resize) {
          image.resize(1024,1024,{fit:'inside'});
          if(format==='jpeg') image.jpeg({quality:89,chromaSubsampling:'4:4:4'});
          const info=await image.toFile(join(out,url));
          after+=info.width*info.height;
        } else {
          writeFileSync(join(out,url),bytes);
          after+=width*height;
        }
        before+=width*height;
        seen.set(hash,url);
      }
      parts.push(js.slice(start,m.index),seen.get(hash));
      start=m.index+m[0].length;
    }
    if(start) writeFileSync(file,parts.join('')+js.slice(start));
  }
  checkUnits(units);
  if(!stats.palaceTriangles||stats.parts!==35)throw Error('Review building part count: '+stats.parts);
  console.log('Building triangles',stats);
  if(!seen.size) throw Error('Missing Android texture assets');
  console.log(seen.size,'unique textures, pixels:',before,'->',after);
}
