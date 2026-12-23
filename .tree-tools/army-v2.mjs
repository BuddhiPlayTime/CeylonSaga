import fs from 'node:fs';
import * as T from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
global.window={URL};global.document={createElementNS:()=>({addEventListener(){}})};
function read(file){
 const b=fs.readFileSync('Units/'+file+'.FBX');
 const root=new FBXLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
 root.updateMatrixWorld(true);
 return root;
}
let dst;
const bone=(r,n)=>r.getObjectByName(n);
const pos=b=>b.getWorldPosition(new T.Vector3());
const rot=b=>b.getWorldQuaternion(new T.Quaternion());
const delta=(r,a,b)=>pos(bone(r,b)).sub(pos(bone(r,a)));
const q=new T.Quaternion(),v=new T.Vector3();
function frame(x,y){
 x.normalize();
 const z=x.clone().cross(y).normalize();
 return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,z.clone().cross(x),z));
}
function palm(r,s){
 return frame(delta(r,'hand_'+s,'middle_01_'+s),delta(r,'pinky_01_'+s,'index_01_'+s));
}
function basis(r,n){
 const b=bone(r,n),s=n.slice(-1);
 if(n.startsWith('hand_'))return palm(r,s);
 if(/^(upperarm|lowerarm)_/.test(n)){
   const axis=delta(r,n,(n.startsWith('upper')?'lowerarm_':'hand_')+s);
   return frame(axis,new T.Vector3(0,-1,0));
 }
 if(/^(thigh|calf)_/.test(n))return frame(delta(r,n,(n.startsWith('thigh')?'calf_':'foot_')+s),new T.Vector3(0,1,0));
 return new T.Quaternion();
}
// Express target local axes in the source bone's anatomical frame.
function correction(r,n){
 return rot(bone(r,n)).invert().multiply(basis(r,n)).multiply(basis(dst,n).invert()).multiply(rot(bone(dst,n)));
}
function retarget(clip,src,keepRoot=false){
 clip.tracks=clip.tracks.filter(t=>bone(dst,t.name.split('.')[0])&&(keepRoot||t.name!=='root.quaternion'));
 for(const t of clip.tracks){
  if(t.name==='root.quaternion'){
   // Preserve the clip's turns relative to the V2 root's upright rest orientation.
   const offset=bone(src,'root').quaternion.clone().invert().multiply(bone(dst,'root').quaternion);
   for(let i=0;i<t.values.length;i+=4)
    q.fromArray(t.values,i).multiply(offset).normalize().toArray(t.values,i);
   continue;
  }
  const n=t.name.split('.')[0],a=bone(src,n),b=bone(dst,n);
  if(!a||!b)continue;
  const pre=correction(src,a.parent.name).invert(),post=correction(src,n);
  if(t.name.endsWith('.quaternion')){
   for(let i=0;i<t.values.length;i+=4)q.fromArray(t.values,i).premultiply(pre).multiply(post).normalize().toArray(t.values,i);
  }else if(t.name==='pelvis.position'){
   for(let i=0;i<t.values.length;i+=3)v.fromArray(t.values,i).sub(a.position).applyQuaternion(pre).multiplyScalar(b.position.length()/a.position.length()).add(b.position).toArray(t.values,i);
  }
 }
 return T.AnimationClip.toJSON(clip.optimize());
}

const old=Function(fs.readFileSync('build/motion.js','utf8')+fs.readFileSync('build/archer.js','utf8')+';return {motionData,archerMotionData,bowGeometryData}')();
const output={bowGeometryData:old.bowGeometryData};
for(const [role,file,hand] of [['Swordsman','Swordsman_Lvl1_V2','hand_r'],['Archer','Archer_V2','hand_l']]){
 const dir=role+'/V2/';
 dst=read(dir+file);
 const mesh=dst.getObjectByProperty('isSkinnedMesh',true);
 console.log(role,mesh.geometry.attributes.position.count/3,mesh.skeleton.bones.length,mesh.skeleton.bones.slice(0,6).map(b=>b.name));
 const archer=role==='Archer';
 const src=read(archer?'Archer/Animations/IP_idle_neutral':'Swordsman/Swordsman_Lvl1');
 const grip=correction(src,hand).invert();
 output[archer?'archerGrip':'soldierGrip']=grip.toArray();
 mesh.material=new T.MeshStandardMaterial();
 mesh.normalizeSkinWeights();
 const rig=dst.toJSON();
 for(const attr of Object.values(rig.geometries[0].data.attributes)){
   attr.array=Buffer.from(new globalThis[attr.type](attr.array).buffer).toString('base64');
 }
 output[archer?'archerRig':'soldierRig']=rig;
 const texture=name=>'data:image/jpeg;base64,'+fs.readFileSync('Units/'+dir+'textures/warrior_character_3d_model_'+name+'.jpg','base64');
 output[archer?'archerAsset':'swordsmanAsset']={color:texture('basecolor'),normal:texture('normal'),rm:texture('rm')};
 const clips=archer?old.archerMotionData:old.motionData;
 const names={idle:'Idle_A',march:'Walk_F',run:'Jog_F',attack1:'Atk_3Combo_A_1',attack2:'Atk_3Combo_A_2',die:'Dmg_Die'};
 for(const [key,data] of Object.entries(clips)){
   if(!names[key])continue;
   const source=archer?src:read('Swordsman/Animations/AS_Knight_'+names[key]);
   clips[key]=retarget(T.AnimationClip.parse(data),source,!archer);
 }
 output[archer?'archerMotionData':'motionData']=clips;
}
fs.writeFileSync('build/army-v2.js',Object.entries(output).map(([k,v])=>'const '+k+'='+JSON.stringify(v)+';').join('\n'));
