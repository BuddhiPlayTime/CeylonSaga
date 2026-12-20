// The FBX leaf cards have UVs but no supplied cutout texture.
function canopyMap(){
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=256;
  const ctx=sheet.getContext('2d');
  let seed=854;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  ctx.translate(128,128);
  for(let i=0;i<24;i++){
    ctx.rotate(2.4);
    const length=65+rand()*44;
    ctx.fillStyle='#706344';
    ctx.fillRect(0,-1.6,length,3.2);
    for(let j=0;j<14;j++){
      const x=length*(.12+j*.064);
      const side=j%2?1:-1;
      ctx.fillStyle=['#aec684','#d5df99','#eaf6b0','#91b692','#fffaad'][Math.floor(rand()*5)];
      ctx.beginPath();
      ctx.ellipse(x,side*10,13+rand()*9,5+rand()*5,side*(.64+rand()*.6),0,Math.PI*2);
      ctx.fill();
    }
  }
  sheet.getContext('2d').resetTransform();
  const texture=new T.CanvasTexture(sheet);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function decodeTree({data,groups}){
  const binary=atob(data);
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  const view=new DataView(bytes.buffer);
  const count=bytes.length/11;
  const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
  const uvs=new Float32Array(count*2);
  // The converter stores XYZ as signed shorts, normals as signed bytes and UV as bytes.
  for(let i=0;i<count;i++){
    for(let c=0;c<3;c++){
      positions[i*3+c]=view.getInt16(i*11+c*2,true)/30000;
      normals[i*3+c]=view.getInt8(i*11+6+c)/127;
    }
    uvs[i*2]=bytes[i*11+9]/255;
    uvs[i*2+1]=bytes[i*11+10]/255;
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));
  for(const group of groups)geometry.addGroup(...group);
  return geometry;
}

const lockTreesToLOD0=true; // Set false to restore zoom-based switching.
function plantForest(scene,trees){
  const bark=new T.MeshLambertMaterial({color:0x915537,side:T.DoubleSide});
  const map=canopyMap();
  const palette=[0x67a657,0x87b94f,0x559d65,0x97bf54,0x76b763];
  const transform=new T.Object3D();
  const batches=[];
  const refreshers=[];
  const detailChanges=[];
  dreamscapeTrees.forEach(({file,levels},variant)=>{
    const meshes=(lockTreesToLOD0?levels.slice(0,1):levels).map(decodeTree);
    const instances=trees.filter(t=>t.variant===variant);
    const leaves=new T.MeshLambertMaterial({
      color:palette[variant%palette.length],map,alphaTest:.42,side:T.DoubleSide,
      emissive:0x112a0d
    });
    // Dynamic mode uses a separate batch for offscreen shadow casters.
    function batch(geometry){
      const mesh=new T.InstancedMesh(geometry,[bark,leaves],instances.length);
      mesh.name=file;
      mesh.castShadow=mesh.receiveShadow=true;
      scene.add(mesh);
      return mesh;
    }
    meshes[0].computeBoundingBox();
    const matrices=instances.map(tree=>{
      const {x,z,height,angle}=tree;
      transform.position.set(x,-.13,z);
      transform.rotation.y=angle;
      transform.scale.setScalar(height);
      transform.updateMatrix();
      tree.bounds=meshes[0].boundingBox.clone().applyMatrix4(transform.matrix);
      return transform.matrix.clone();
    });
    if(lockTreesToLOD0){
      const forest=batch(meshes[0]);
      detailChanges.push(level=>{
        const i=Math.min(level,levels.length-1);
        forest.geometry=meshes[i]??=decodeTree(levels[i]);
        forest.boundingSphere=null;
      });
      function refresh(){
        forest.count=0;
        matrices.forEach((matrix,i)=>{
          if(!instances[i].cleared)forest.setMatrixAt(forest.count++,matrix);
        });
        forest.instanceMatrix.needsUpdate=true;
        forest.boundingSphere=null;
      }
      refresh();
      refreshers.push(refresh);
      return;
    }
    batches.push({meshes,instances,matrices,near:batch(meshes[1]),far:batch(meshes[2])});
  });

  function clear(site){
    for(const tree of trees)if(overlapsTree(tree,site))tree.cleared=true;
    refreshers.forEach(refresh=>refresh());
  }
  function regrow(tree){
    tree.cleared=false;
    refreshers.forEach(refresh=>refresh());
  }
  function fell(tree){
    tree.cleared=true;
    refreshers.forEach(refresh=>refresh());
  }
  function restore(removed){
    trees.forEach((tree,i)=>{tree.cleared=removed.has(i);tree.worker=null;});
    refreshers.forEach(refresh=>refresh());
  }
  if(lockTreesToLOD0)return {update:()=>0,setDetail:level=>detailChanges.forEach(change=>change(level)),clear,fell,restore,regrow};
  let level=1;
  function update(span,focus,aspect){
    // Small dead bands prevent rapid switching near a zoom threshold.
    if(span<(level===0?27:25))level=0;
    else if(span>(level===2?50:52))level=2;
    else level=1;
    for(const {meshes,instances,matrices,near,far} of batches){
      near.geometry=meshes[level];
      near.count=far.count=0;
      instances.forEach(({x,z,height},i)=>{
        if(instances[i].cleared)return;
        const visible=Math.abs(x-focus.x)<span*aspect/2+height &&
          Math.abs(z-focus.z)<span/1.6+height*1.5;
        const mesh=visible?near:far;
        mesh.setMatrixAt(mesh.count++,matrices[i]);
      });
      for(const mesh of [near,far]){
        mesh.visible=mesh.count>0;
        mesh.instanceMatrix.needsUpdate=true;
        mesh.boundingSphere=null;
      }
    }
    return level;
  };
  return {update,clear,fell,restore,regrow};
}

function overlapsTree({bounds,cleared},{x,z,w,d}){
  return !cleared && bounds.min.x<x+w && bounds.max.x>x-w &&
    bounds.min.z<z+d && bounds.max.z>z-d;
}
