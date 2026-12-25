import fs from 'node:fs';
import * as T from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
global.window={innerWidth:800,innerHeight:600,URL};
global.document={createElementNS:()=>({addEventListener(){}})};
const cavalry=process.argv[2]==='cavalry';
const ranged=process.argv[2]==='horseArcher';
const id=ranged?'horseArcher':cavalry?'cavalry':'assaguththa';
const dir=ranged?'Units/CavalryArcher/':cavalry?'Units/Calvalry/':'Characters/Assaguththa/Assaguththa/';
const bytes=fs.readFileSync(dir+(ranged?'CavalryArcher.fbx':cavalry?'Calvalry.fbx':'Assaguththa.fbx'));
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
const prefix='tripo_image_a88b33c3-93c8-46bb-b1ae-477225fc4020_0_';
const maps={basecolor:prefix+'0',normal:'tripo_image_a88b33c3_2',roughness:prefix+'Roughness',metallic:prefix+'Metallic'};
for(const name of ['basecolor','normal','roughness','metallic']){
  const file=ranged?maps[name].replace('a88b33c3-93c8-46bb-b1ae-477225fc4020','be993243-f8cb-40b7-917d-3f55a5152c22').replace('a88b33c3','be993243'):cavalry?maps[name]:'warrior_character_3d_model_'+name;
  textures[name]='data:image/jpeg;base64,'+fs.readFileSync(dir+'textures/'+file+'.jpg','base64');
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
if(ranged)for(const key of ['Combat','fire_loop_stright']){
  const data=fs.readFileSync('Characters/MahaNaga/MahaNaga/Animations/Horseman_Archer_'+key+'.FBX');
  const clip=new FBXLoader().parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'').animations[0];
  clip.tracks=clip.tracks.filter(t=>t.name==='pelvis.position'||t.name.endsWith('.quaternion'));
  console.log(key,clip.duration,clip.tracks.slice(0,3).map(t=>[t.name,...t.values.slice(0,4)]));
  motions[key]=T.AnimationClip.toJSON(clip);
}
for(const key of ranged?['Combat','gallop','fire_loop_stright']:['rideIdle','gallop']){
  const clip=T.AnimationClip.parse(motions[key]);
  clip.name=id+'_'+key;
  clip.tracks=clip.tracks.filter(track=>dst.getObjectByName(track.name.split('.')[0]));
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
  console.log(clip.name,clip.tracks.length);
}
fs.writeFileSync('build/'+id+'.js','const '+id+'Asset='+JSON.stringify(asset)+','+id+'Textures='+JSON.stringify(textures)+';\nObject.assign(storyMotion,'+JSON.stringify(clips)+');\n');
