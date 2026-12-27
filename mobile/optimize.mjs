import {mobileBuildings} from './buildings.mjs';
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
  const init=js.match(/models=buildings\.map\(\(\)=>new T\.Group\);models\[0\]\.add\(createHouse\(\)\);[\s\S]*?models\[palaceKind\]\.add\(texturedBuilding\(royalPalaceAsset,"RoyalPalace"\)\);/);
  if (!init || init[0].length>2500 || !init[0].includes('function buildingModel('))
    throw Error('Review Android model initialization');
  patch(init[0], 'buildingModel=('+mobileBuildings.toString()+')(T,buildings),models=buildings.map((_,k)=>buildingModel(k));');
  writeFileSync(file,js);
}

export async function optimizeMobile(out) {
  const dist=join(out,'dist'), files=readdirSync(dist);
  tuneGame(join(dist,files.find(f=>f.startsWith('game.'))));
  mkdirSync(join(out,'textures'),{recursive:true});
  const seen=new Map();
  // Preserve script URLs and ordering for the release loader, but omit PC meshes.
  const skipped=new Set();
  const imports=/^(?:house2?|granary2?|watchtower|stoneQuarry2?|lumberCamp2?|barrack2?|market[12]|stable2?|royalPalace)Asset$/;
  let before=0,after=0;
  for(const name of files.filter(f=>f.startsWith('assets.'))) {
    const file=join(dist,name);
    let js=readFileSync(file,'utf8');
    if(js.startsWith('const ballistaParts=')){
      const wolf=js.indexOf(',wolfAsset=');
      if(wolf<0)throw Error('Review shared ballista and wolf assets');
      js='const '+js.slice(wolf+1);
      writeFileSync(file,js);
      skipped.add('ballistaParts');
    } else if(js.match(/^const (\w+)=/)?.[1].match(imports)){
      const names=[...js.matchAll(/(?:const |,)(\w+)=/g)].map(m=>m[1]);
      if(!names.every(n=>imports.test(n)))throw Error('Unexpected mixed building bundle '+name);
      names.forEach(n=>skipped.add(n));
      writeFileSync(file,'// Android uses generated buildings.\n');
      continue;
    }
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
  if(skipped.size!==17)throw Error('Review Android building assets: '+[...skipped]);
  if(!seen.size) throw Error('Missing Android texture assets');
  console.log(seen.size,'unique textures, pixels:',before,'->',after);
}
