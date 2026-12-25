requireGameOrigin();
function createStoneQuarry(level=1){
  const model=level===2?texturedBuilding(stoneQuarry2Asset,'StoneQuarry_Lvl2'):texturedBuilding(stoneQuarryAsset,'StoneQuarry');
  if(level===2)model.rotation.y+=Math.PI/30;
  model.scale.multiplyScalar(1.44);
  return model;
}
function texturedBuilding(asset,name){
  const geometry=new T.BufferGeometry();
  for(const [name,data] of Object.entries(asset.attrs)){
    const raw=atob(data),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(bytes.buffer),name==='uv'?2:3));
  }
  const loader=new T.TextureLoader();
  const load=src=>loader.load(src,()=>{dirty=true;});
  const map=load(asset.color);
  map.colorSpace=T.SRGBColorSpace;
  const rm=load(asset.rm);
  const material=new T.MeshStandardMaterial({map,normalMap:load(asset.normal),roughnessMap:rm,metalnessMap:rm,metalness:1});
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;

  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}



