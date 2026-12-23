import fs from 'node:fs';
import * as T from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
global.window={innerWidth:800,innerHeight:600,URL};
global.document={createElementNS:()=>({addEventListener(){}})};
const dir='Characters/Assaguththa/Assaguththa/';
const bytes=fs.readFileSync(dir+'Assaguththa.fbx');
const dst=new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
const src=new T.ObjectLoader().parse(Function(fs.readFileSync('build/mahanaga.js','utf8')+';return mahanagaAsset')());
const motions=Function(fs.readFileSync('build/story-motion.js','utf8')+';return storyMotion')();
src.updateMatrixWorld(true);
dst.updateMatrixWorld(true);
const mesh=dst.getObjectByProperty('isSkinnedMesh',true);
mesh.material=new T.MeshStandardMaterial();
mesh.normalizeSkinWeights();
const asset=dst.toJSON();
for(const attr of Object.values(asset.geometries[0].data.attributes)){
  attr.array=Buffer.from(new globalThis[attr.type](attr.array).buffer).toString('base64');
}
const textures={};
for(const name of ['basecolor','normal','roughness','metallic']){
  textures[name]='data:image/jpeg;base64,'+fs.readFileSync(dir+'textures/warrior_character_3d_model_'+name+'.jpg','base64');
}
// Transfer rotation in each limb's rest frame. Keep the target's bone lengths.
function axes(model,name){
  const bone=model.getObjectByName(name);
  const world=bone.getWorldQuaternion(new T.Quaternion());
  const side=name.slice(-1);
  const child={upperarm:'lowerarm',lowerarm:'hand',hand:'middle_01',thigh:'calf',calf:'foot'}[name.split('_')[0]];
  if(!child)return world;
  const point=n=>model.getObjectByName(n+'_'+side).getWorldPosition(new T.Vector3());
  const x=point(child).sub(bone.getWorldPosition(new T.Vector3())).normalize();
  const guide=child==='middle_01'?point('index_01').sub(point('pinky_01')):new T.Vector3(0,1,0);
  const z=x.clone().cross(guide).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,z.clone().cross(x),z)).invert().multiply(world);
}
const correction=name=>axes(src,name).invert().multiply(axes(dst,name));
const clips={};
for(const key of ['rideIdle','gallop']){
  const clip=T.AnimationClip.parse(motions[key]);
  clip.name='assaguththa_'+key;
  for(const track of clip.tracks){
    const name=track.name.split('.')[0];
    const from=src.getObjectByName(name),to=dst.getObjectByName(name);
    const pre=name==='root'?new T.Quaternion():correction(from.parent.name).invert();
    const post=correction(name);
    const values=track.values;
    if(track.name.endsWith('.quaternion')){
      for(let i=0;i<values.length;i+=4)
        new T.Quaternion().fromArray(values,i).premultiply(pre).multiply(post).normalize().toArray(values,i);
    }else if(track.name==='pelvis.position'){
      for(let i=0;i<values.length;i+=3)
        new T.Vector3().fromArray(values,i).sub(from.position).applyQuaternion(pre)
          .multiplyScalar(to.position.length()/from.position.length()).add(to.position).toArray(values,i);
    }
  }
  clips[clip.name]=T.AnimationClip.toJSON(clip.optimize());
}
fs.writeFileSync('build/assaguththa.js','const assaguththaAsset='+JSON.stringify(asset)+',assaguththaTextures='+JSON.stringify(textures)+';\nObject.assign(storyMotion,'+JSON.stringify(clips)+');\n');
