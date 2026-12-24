import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as T from 'three';
const bytes=fs.readFileSync('Creatures/Wolf/Wolf.glb');
const end=20+bytes.readUInt32LE(12);
const doc=JSON.parse(bytes.subarray(20,end));
delete doc.animations;
delete doc.images;
delete doc.textures;
delete doc.materials;
delete doc.meshes[0].primitives[0].material;
doc.buffers[0].uri='data:application/octet-stream;base64,'+bytes.subarray(end+8).toString('base64');
global.ProgressEvent=class {};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(doc),'');
scene.updateMatrixWorld(true);
const mesh=scene.getObjectByProperty('isSkinnedMesh',true);
// Rebuild the bind pose with axes aligned to the animal (+Z forward, +Y up).
const {bones,boneInverses}=mesh.skeleton;
const points=boneInverses.map(m=>new T.Vector3().setFromMatrixPosition(m.clone().invert()));
const joints=bones.map((b,i)=>{
  const parent=bones.indexOf(b.parent);
  return [b.name,parent,...points[i].clone().sub(points[parent]||new T.Vector3()).toArray()];
});
const buffers={};
for(const [name,attr] of Object.entries({...mesh.geometry.attributes,index:mesh.geometry.index})){
  const array=name==='index'||name==='skinIndex'?new Uint16Array(attr.array):new Float32Array(attr.array);
  buffers[name]=Buffer.from(array.buffer).toString('base64');
}
const textures={};
const prefix='tripo_image_9ea770ac-cdbe-444e-a2d1-a7a4a3605063_0_';
for(const [key,file] of Object.entries({map:prefix+'0',normalMap:'tripo_image_9ea770ac_2',metalnessMap:prefix+'Metallic',roughnessMap:prefix+'Roughness'})){
  textures[key]='data:image/jpeg;base64,'+fs.readFileSync('Creatures/Wolf/textures/'+file+'.jpg','base64');
}
fs.writeFileSync('build/wolf.js','const wolfAsset='+JSON.stringify({joints,buffers,textures})+';\n');
