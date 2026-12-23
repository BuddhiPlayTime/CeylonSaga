import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import fs from 'node:fs';
import * as T from 'three';
global.window={innerWidth:800,innerHeight:600,URL};
global.document={createElementNS:()=>({addEventListener(){}})};
const dir='Units/Forest_EnemySwordsman/FEn_SwordsmanV2/';
const bytes=fs.readFileSync(dir+'FEn_SwordsmanV2.fbx');
const root=new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
root.updateMatrixWorld(true);
const mesh=root.getObjectByProperty('isSkinnedMesh',true);
mesh.material=new T.MeshStandardMaterial();
mesh.normalizeSkinWeights();
const rig=root.toJSON();
for(const attr of Object.values(rig.geometries[0].data.attributes)){
 const a=new globalThis[attr.type](attr.array);
 attr.array=Buffer.from(a.buffer).toString('base64');
}
const texture=name=>'data:image/jpeg;base64,'+fs.readFileSync(dir+'textures/forest_warrior_3d_model_'+name+'.jpg','base64');
const asset={color:texture('basecolor'),normal:texture('normal'),rm:texture('rm')};
fs.writeFileSync('build/forest-enemy.js','const forestEnemyRig='+JSON.stringify(rig)+',forestEnemyAsset='+JSON.stringify(asset)+';');
console.log(mesh.skeleton.bones.map(b=>b.name).join(' '));
