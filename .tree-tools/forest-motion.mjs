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
const dir='Forest_EnemySwordsman/Animations/AS_Knight_';
const dst=read('Forest_EnemySwordsman/FEn_SwordsmanV2/FEn_SwordsmanV2'),src=read('Archer/Animations/IP_idle_neutral');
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
const sword=read('Swordsman/Swordsman_Lvl1');
const result={sword:correction(sword,'hand_r').invert().toArray(),bow:correction(src,'hand_l').invert().toArray(),knight:{},ranger:{}};
function encode(clip){
 clip.optimize();
 const data=T.AnimationClip.toJSON(clip);
 for(const t of data.tracks)for(const k of ['times','values'])t[k]=Buffer.from(new Float32Array(t[k]).buffer).toString('base64');
 return data;
}
for(const [name,file] of Object.entries({idle:'Idle_A',march:'Walk_F',run:'Jog_F',sprint:'Sprint',attack1:'Atk_3Combo_A_1',attack2:'Atk_3Combo_A_2',die:'Dmg_Die'})){
 const knight=read(dir+file);
 const clip=knight.animations[0];
 clip.tracks=clip.tracks.filter(t=>t.name==='pelvis.position'||t.name.endsWith('.quaternion'));
 result.knight[name]=retarget(clip,knight,true);
}
const source=Function(fs.readFileSync('build/archer.js','utf8')+';return archerMotionData')();
for(const [name,data] of Object.entries(source)){
 result.ranger[name]=retarget(T.AnimationClip.parse(data),src);
}
function retarget(clip,src,keepRoot=false){
 clip.tracks=clip.tracks.filter(t=>bone(dst,t.name.split('.')[0])&&(keepRoot||t.name!=='root.quaternion'));
 for(const t of clip.tracks){
  if(t.name==='root.quaternion')continue;
  const n=t.name.split('.')[0],a=bone(src,n),b=bone(dst,n);
  if(!a||!b)continue;
  const pre=correction(src,a.parent.name).invert(),post=correction(src,n);
  if(t.name.endsWith('.quaternion')){
   for(let i=0;i<t.values.length;i+=4)q.fromArray(t.values,i).premultiply(pre).multiply(post).normalize().toArray(t.values,i);
  }else if(t.name==='pelvis.position'){
   for(let i=0;i<t.values.length;i+=3)v.fromArray(t.values,i).sub(a.position).applyQuaternion(pre).multiplyScalar(b.position.length()/a.position.length()).add(b.position).toArray(t.values,i);
  }
 }
 return encode(clip);
}
fs.writeFileSync('build/forest-motion.js','const forestMotionData='+JSON.stringify(result)+';');
