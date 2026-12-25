import fs from 'node:fs';
import * as T from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
global.window={innerWidth:800,innerHeight:600,URL};
global.document={createElementNS:()=>({addEventListener(){}})};

const clips={};
function load(file,key,position){
  const data=fs.readFileSync('Characters/'+file+'.FBX');
  const clip=new FBXLoader().parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'').animations[0];
  clip.name=key;
  clip.tracks=clip.tracks.filter(t=>t.name===position||t.name.endsWith('.quaternion')&&t.name!=='Armature.quaternion');
  clips[key]=T.AnimationClip.toJSON(clip.optimize());
}
load('Horse/Animations/Calvalry_Horse_Lvl2_RiggedArmature_Death','horseDeath','hips.position');
for(const variant of ['A','B'])load('MahaNaga/MahaNaga/Animations/Horseman_G_Death_'+variant,'riderDeath'+variant,'pelvis.position');
function rig(name){
  const asset=Function('const storyMotion={};'+fs.readFileSync('build/'+name+'.js','utf8')+';return '+name+'Asset')();
  for(const attr of Object.values(asset.geometries[0].data.attributes)){
    if(typeof attr.array==='string')attr.array=new globalThis[attr.type](Uint8Array.from(Buffer.from(attr.array,'base64')).buffer);
  }
  const model=new T.ObjectLoader().parse(asset);
  model.updateMatrixWorld(true);
  return model;
}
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

const src=rig('mahanaga');
for(const id of ['cavalry','horseArcher']){
  const dst=rig(id);
  const correction=name=>axes(src,name).invert().multiply(axes(dst,name));
  const clip=T.AnimationClip.parse(clips[id==='cavalry'?'riderDeathA':'riderDeathB']);
  clip.name=id+'Death';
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
}
delete clips.riderDeathB;
fs.writeFileSync('build/troop-deaths.js','Object.assign(storyMotion,'+JSON.stringify(clips)+');');
