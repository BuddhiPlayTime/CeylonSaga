function createStoneQuarry(){
  const geometry=new T.BufferGeometry();
  for(const [name,data] of Object.entries(stoneQuarryAsset.attrs)){
    const raw=atob(data),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(bytes.buffer),name==='uv'?2:3));
  }
  const loader=new T.TextureLoader();
  const load=src=>loader.load(src,()=>{dirty=true;});
  const map=load(stoneQuarryAsset.color);
  map.colorSpace=T.SRGBColorSpace;
  const rm=load(stoneQuarryAsset.rm);
  const material=new T.MeshStandardMaterial({map,normalMap:load(stoneQuarryAsset.normal),roughnessMap:rm,metalnessMap:rm,metalness:1});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='StoneQuarry';

  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}



