import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as T from 'three';
const basilisk=process.argv[2]==='basilisk';
const bytes=fs.readFileSync('Creatures/Serphant/'+(basilisk?'Basilisk':'Serphant')+'.glb');
const end=20+bytes.readUInt32LE(12),bin=bytes.subarray(end+8);
const doc=JSON.parse(bytes.subarray(20,end));
const images=doc.textures.map(({source})=>{
  const image=doc.images[source],v=doc.bufferViews[image.bufferView],start=v.byteOffset||0;
  return 'data:'+image.mimeType+';base64,'+bin.subarray(start,start+v.byteLength).toString('base64');
});
delete doc.images;delete doc.textures;delete doc.materials;
delete doc.meshes[0].primitives[0].material;
doc.buffers[0].uri='data:application/octet-stream;base64,'+bin.toString('base64');
global.ProgressEvent=class {};
const {scene,animations}=await new GLTFLoader().parseAsync(JSON.stringify(doc),'');
scene.updateMatrixWorld(true);
const asset=scene.toJSON();
const clips=animations.map(c=>T.AnimationClip.toJSON(c.optimize()));
fs.writeFileSync(basilisk?'build/basilisk.js':'build/serphant.js','const '+(basilisk?'basiliskData':'serpentData')+'='+JSON.stringify({asset,images,clips})+';');
const mixer=new T.AnimationMixer(scene);
for(const c of animations){
 mixer.stopAllAction();mixer.clipAction(c).play();mixer.update(.1);scene.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(scene,true);
 console.log(bounds.min.toArray(),bounds.max.toArray());
 console.log(c.name,...['head','tail_tip','root'].map(n=>scene.getObjectByName(n).getWorldPosition(new T.Vector3()).toArray().map(x=>x.toFixed(2))));
}
