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

// Build a palm in local space, then instance it at each tree's saved scale.
function coconutPalm(variant,detail){
  const positions=[],colors=[];
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  const tau=2*Math.PI;
  const color=new T.Color();
  function tri(a,b,c,tint,light=1){
    color.setHex(tint).multiplyScalar(light);
    for(const p of [a,b,c]){
      positions.push(p.x,p.y,p.z);
      colors.push(color.r,color.g,color.b);
    }
  }
  function quad(a,b,c,d,tint,light){
    tri(a,b,c,tint,light);
    tri(a,c,d,tint,light);
  }
  const trunk=t=>v((variant ? .15 : .09)*t*t,.78*t,.038*Math.sin(t*3));
  const sides=[9,7,5][detail],bands=[17,10,6][detail];
  let prev;
  for(let i=0;i<=bands;i++){
    const t=i/bands;
    const radius=.017+.012*(1-t)+.026*Math.exp(-20*t)+.009*t**9;
    const ring=Array.from({length:sides},(_,j)=>{
      const a=tau*j/sides;
      return trunk(t).add(v(radius*Math.cos(a),.002*Math.sin(a*2+i),radius*Math.sin(a)));
    });
    if(prev)ring.forEach((p,j)=>{
      const k=(j+1)%sides;
      const shade=.84+.14*Math.sin(i*7+j*3);
      const a=prev[j].clone().lerp(p,.12),b=prev[k].clone().lerp(ring[k],.12);
      if(!detail)quad(prev[j],prev[k],b,a,0x563721,shade);
      quad(detail?prev[j]:a,detail?prev[k]:b,ring[k],p,i>bands-3?0x826236:0xb18254,shade);
    });
    prev=ring;
  }
  const heart=trunk(1);
  const count=[16,12,9][detail],segments=[12,8,5][detail];
  for(let i=0;i<count;i++){
    const angle=i*2.39996+variant*.8;
    const age=i/(count-1);
    const length=(.19+.23*Math.sin(age*2.3))*(1+.08*Math.sin(i*5));
    const forward=v(Math.cos(angle),0,Math.sin(angle)),side=v(-forward.z,0,forward.x);
    const tint=[0xb4df45,0x85c334,0x55a340,0x378638,0x266d3a][Math.floor(age*4.99)];
    function stem(t){
      return heart.clone().addScaledVector(forward,t*length)
        .addScaledVector(side,.033*Math.sin(i*4)*t*t)
        .add(v(0,(.42-.26*age)*t-(.23+.18*age)*t*t,0));
    }
    for(let j=0;j<segments;j++){
      const t=j/segments,u=(j+1)/segments;
      const a=stem(t),b=stem(u);
      for(const sign of [-1,1]){
        function edge(f){
          const width=(.012+.057*Math.sin(Math.PI*f)**.72)*(1-.2*age);
          return stem(f).addScaledVector(side,width*sign)
            .addScaledVector(forward,width*.62).add(v(0,-width*(.4+.32*age),0));
        }
        const c=edge(t),d=edge(u);
        const brightness=(sign>0?1:.78)*(.84+.18*u+.08*Math.sin(j*4+i));
        // Open notches between adjacent leaflets, with a continuous central ridge.
        c.lerp(a,.12+.17*Math.abs(Math.sin(i+j)));
        quad(a,b,d,c,tint,brightness);
        if(!detail){
          const rib=a.clone().addScaledVector(side,sign*.004*(1-t));
          rib.y-=.001;
          tri(a,b,rib,0xc6cf54,.85);
        }
      }
    }
  }
  const fruit=new T.IcosahedronGeometry(1,0);
  const attr=fruit.attributes.position;
  for(let i=0;i<(detail===2?4:9);i++){
    const angle=i*2.4;
    const center=heart.clone().add(v(.059*Math.cos(angle),-.034-(i%3)*.024,.059*Math.sin(angle)));
    const point=k=>new T.Vector3().fromBufferAttribute(attr,k).multiply(v(.027,.036,.027)).add(center);
    for(let j=0;j<attr.count;j+=3)tri(point(j),point(j+1),point(j+2),[0xe6a427,0xb5ba36,0xb9791d][i%3]);
  }
  fruit.dispose();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

// Palmyra palm: upright bole, overlapping old leaf bases and folded fans.
function palmyraPalm(detail){
  const vertices=[],colors=[],color=new T.Color();
  const vec=(x,y,z)=>new T.Vector3(x,y,z);
  function face(a,b,c,tone,light=1){
    color.setHex(tone).multiplyScalar(light);
    for(const p of [a,b,c]){
      vertices.push(p.x,p.y,p.z);
      colors.push(color.r,color.g,color.b);
    }
  }
  const radial=(a,r,h)=>vec(Math.cos(a)*r,h,Math.sin(a)*r);
  const sides=[10,8,6][detail], bands=[14,9,5][detail];
  let previous;
  for(let j=0;j<=bands;j++){
    const t=j/bands;
    const radius=.031+.027*Math.exp(-16*t)+.016*t**6;
    const row=Array.from({length:sides},(_,k)=>radial(k*2*Math.PI/sides+.07*j,radius,t*.72));
    if(previous)row.forEach((p,k)=>{
      const n=(k+1)%sides;
      const light=.78+.12*Math.cos(k*3+j)+.12*t;
      face(previous[k],previous[n],p,0x75503b,light);
      face(previous[n],row[n],p,0x986c46,light);
      if(detail===0&&t>.64){
        const tip=radial((k+.5)*2*Math.PI/sides+.07*j,radius+.021,t*.72+.02);
        face(previous[k],previous[n],tip,0x996230,light);
        face(previous[k],tip,p,0x553722);
      }
    });
    previous=row;
  }
  const fans=[21,16,11][detail],ribs=[13,9,6][detail];
  for(let i=0;i<fans;i++){
    const age=i/(fans-1),a=i*2.39996;
    const pitch=1.36-age*2.08+.08*Math.sin(i*5);
    const out=radial(a,Math.cos(pitch),Math.sin(pitch));
    const across=radial(a+Math.PI/2,1,0);
    const up=radial(a,-Math.sin(pitch),Math.cos(pitch));
    const base=vec(0,.73-.076*age,0);
    const joint=base.clone().addScaledVector(out,.105+.064*age);
    const length=.196+.045*Math.sin(age*Math.PI);
    const tone=[0xaacb46,0x79b337,0x489846,0x297847,0x226341][Math.floor(age*4.99)];
    const left=base.clone().addScaledVector(across,-.013);
    const right=base.clone().addScaledVector(across,.013);
    const ridge=joint.clone().addScaledVector(up,.012);
    face(left,right,joint,0xa2973d);
    face(left,ridge,joint,0xc2b552);
    face(right,joint,ridge,0x768032);
    // Connected folds split into individual leaf tips toward the rim.
    function blade(f,r,fold){
      const angle=(f-.5)*2.32;
      return joint.clone().addScaledVector(out,length*r*Math.cos(angle))
        .addScaledVector(across,length*r*Math.sin(angle))
        .addScaledVector(up,fold*r+.028*r*Math.cos(angle))
        .add(vec(0,-(.04+.11*age)*r**3,0));
    }
    for(let k=0;k<ribs;k++){
      const f=k/ribs,g=(k+1)/ribs,m=(f+g)/2;
      const l=blade(f,.65,0),r=blade(g,.65,0),peak=blade(m,.69,.016);
      const tip=blade(m,.95+.06*Math.sin(i*31+k*13),.012);
      face(joint,l,peak,tone,1.08);
      face(joint,peak,r,tone,.76);
      face(l,tip,peak,tone,1.22);
      face(peak,tip,r,tone,.91);
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh.computeVertexNormals();
  return mesh;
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
    const palm=variant<3;
    const geometryAt=i=>variant===2?palmyraPalm(i):palm?coconutPalm(variant,i):decodeTree(levels[i]);
    const meshes=lockTreesToLOD0?[geometryAt(0)]:[0,1,2].map(geometryAt);
    const instances=trees.filter(t=>t.variant===variant);
    const leaves=palm?new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x080c02}):new T.MeshLambertMaterial({
      color:palette[variant%palette.length],map,alphaTest:.42,side:T.DoubleSide,
      emissive:0x112a0d
    });
    // Dynamic mode uses a separate batch for offscreen shadow casters.
    function batch(geometry){
      const mesh=new T.InstancedMesh(geometry,palm?leaves:[bark,leaves],instances.length);
      mesh.name=variant===2?'Palmyra palm':palm?'Coconut palm '+variant:file;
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
        const i=Math.min(level,palm?2:levels.length-1);
        forest.geometry=meshes[i]??=geometryAt(i);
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
