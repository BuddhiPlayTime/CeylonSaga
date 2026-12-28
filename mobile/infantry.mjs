import {NodeIO} from '@gltf-transform/core';
import {fileURLToPath} from 'node:url';

// The GLB and the animated FBX share the same bind pose in metres and cm.
// Keep the game's skeleton, clips and grip, remapping the GLB's joint palette.
export async function infantryModel(source,rigName,assetName,model){
  const doc=await new NodeIO().read(fileURLToPath(new URL('./Mobile_Source/Units/'+model+'_Mobile.glb',import.meta.url)));
  const root=doc.getRoot(),mesh=root.listMeshes()[0].listPrimitives()[0];
  const rig=source.slice(source.indexOf(rigName+'='),source.indexOf(assetName+'='));
  const names=new Map([...rig.matchAll(/uuid:"([^"]+)",type:"Bone",name:"([^"]+)"/g)].map(m=>[m[1],m[2]]));
  const bones=JSON.parse(rig.match(/skeletons:\[\{bones:(\[[^\]]+\])/)[1]).map(id=>names.get(id));
  const palette=root.listSkins()[0].listJoints().map(node=>{
    while(node){
      const id=bones.indexOf(node.getName());
      if(id>=0)return id;
      node=node.getParentNode();
    }
    return -1;
  });
  const attr=key=>mesh.getAttribute(key).getArray();
  const position=Float32Array.from(attr('POSITION'),x=>x*100);
  const uv=Float32Array.from(attr('TEXCOORD_0'),(x,i)=>i%2?1-x:x);
  const skinWeight=attr('WEIGHTS_0');
  const skinIndex=Uint16Array.from(attr('JOINTS_0'),(joint,i)=>{
    const id=palette[joint];
    if(skinWeight[i] && !(id>=0))throw Error('Unmapped '+model+' joint '+joint);
    return skinWeight[i]?id:0;
  });
  const attributes={};
  for(const [key,array] of Object.entries({position,normal:attr('NORMAL'),uv,skinIndex,skinWeight})){
    attributes[key]={itemSize:array.length*3/position.length,type:array.constructor.name,
      normalized:false,array:Buffer.from(array.buffer,array.byteOffset,array.byteLength).toString('base64')};
  }
  const array=Array.from(mesh.getIndices().getArray());
  const data={attributes,index:{type:'Uint16Array',array},groups:[{start:0,count:array.length,materialIndex:0}]};
  const material=mesh.getMaterial();
  const image=t=>'data:'+t.getMimeType()+';base64,'+Buffer.from(t.getImage()).toString('base64');
  const textures={color:image(material.getBaseColorTexture()),normal:image(material.getNormalTexture()),rm:image(material.getMetallicRoughnessTexture())};
  return {data,textures};
}
