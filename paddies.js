let riceShapes;
function riceGeometry(){
  // Each clump is shared by the plants in every field.
  function shape(build){
    const vertices=[],colors=[],indices=[];
    function point(x,y,z,light){
      colors.push(light,light,light);
      vertices.push(x,y,z);
      return colors.length/3-1;
    }
    build(point,indices);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const leaves=shape((point,faces)=>{
    for(let i=0;i<11;i++){
      const a=i*2.4,x=Math.cos(a),z=Math.sin(a),outer=i/10;
      const h=.88-.37*outer+.07*Math.sin(i*4),spread=.09+.26*outer;
      for(let j=0;j<=4;j++){
        const t=j/4,r=.025+spread*t**1.65,w=.041*(1-t**3);
        const y=h*t+.12*Math.sin(Math.PI*t)-.12*outer*t**4;
        const light=(.29+.71*t)*(1-.09*(i%3));
        const n=point(x*r-z*w,y,z*r+x*w,light);
        point(x*(r-.34*w),y+.18*w,z*(r-.34*w),light*1.24);
        point(x*r+z*w,y,z*r-x*w,light*.85);
        if(j)for(let k=n;k<n+2;k++)faces.push(k-3,k,k-2,k-2,k,k+1);
      }
    }
  });
  const heads=shape((point,faces)=>{
    for(let i=0;i<3;i++){
      const a=i*2.1,x=Math.cos(a),z=Math.sin(a);
      const stem=point(-z*.012,.28,x*.012,.52);
      point(z*.012,.28,-x*.012,.52);
      point(x*.045-z*.012,.9+i*.045,z*.045+x*.012,.85);
      point(x*.045+z*.012,.9+i*.045,z*.045-x*.012,.85);
      faces.push(stem,stem+1,stem+2,stem+1,stem+3,stem+2);
      for(let j=0;j<=10;j++){
        const t=j/10,r=.045+.235*t,y=.89+i*.045+.23*t-.32*t*t;
        const w=j===10?0:j%2?.048:.021;
        const n=point(x*r-z*w,y,z*r+x*w,.86);
        point(x*r,y+w,z*r,1.24);
        point(x*r+z*w,y,z*r-x*w,.98);
        point(x*r,y-w,z*r,.58);
        if(j)for(let k=0;k<4;k++){
          const u=n+k,v=n+(k+1)%4;
          faces.push(u-4,u,v,v,v-4,u-4);
        }
      }
    }
  });
  const shade=shape((point,faces)=>{
    point(0,0,0,1);
    for(let i=0;i<10;i++){
      point(.31*Math.cos(i*Math.PI/5),0,.26*Math.sin(i*Math.PI/5),0);
      faces.push(0,1+(i+1)%10,i+1);
    }
  });
  const rgba=new Float32Array(shade.attributes.position.count*4).fill(1);
  for(let i=7;i<rgba.length;i+=4)rgba[i]=0;
  shade.setAttribute('color',new T.BufferAttribute(rgba,4));
  return {leaves,heads,shade};
}

function riceBed(seed){
  const shapes=riceShapes??=riceGeometry();
  const crop=new T.Group(),temp=new T.Object3D();
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const layer=(geometry,material)=>{
    const mesh=new T.InstancedMesh(geometry,material,85);
    mesh.receiveShadow=true;
    crop.add(mesh);
    return mesh;
  };
  const foliage=color=>new T.MeshLambertMaterial({color,vertexColors:true,side:T.DoubleSide});
  const leaves=layer(shapes.leaves,foliage(0x87c543));
  const heads=layer(shapes.heads,foliage(0xffcd48));
  const shade=layer(shapes.shade,new T.MeshBasicMaterial({
    color:0x543b17,transparent:true,opacity:.38,depthWrite:false,side:T.DoubleSide,
    vertexColors:true
  }));
  let n=0;
  for(let row=-2;row<=2;row++)for(let col=-8;col<=8;col++){
    temp.position.set(col*.53+(rand()-.5)*.14,.018,row*.62+(rand()-.5)*.15);
    temp.rotation.y=rand()*Math.PI*2;
    const size=.84+rand()*.28;
    temp.scale.set(size,.85+rand()*.28,size);
    temp.updateMatrix();
    for(const mesh of crop.children)mesh.setMatrixAt(n,temp.matrix);
    leaves.setColorAt(n,new T.Color(1,.85+rand()*.15,.72+rand()*.28));
    heads.setColorAt(n,new T.Color(1,.78+rand()*.22,.8));
    n++;
  }
  crop.userData.roots=leaves.instanceMatrix.array.slice();
  crop.visible=false;
  return crop;
}

function beginPlanting(unit,job){
  const site=job.site;
  const facing=site.model.rotation.y;
  site.door={x:site.x+4*Math.round(Math.sin(facing)),z:site.z+4*Math.round(Math.cos(facing))};
  site.fields=[];
  for(let i=0;i<4;i++){
    const angle=i*Math.PI/2;
    const a=Math.round(Math.cos(angle)),b=Math.round(Math.sin(angle));
    const bed=new T.Group();
    bed.position.set(site.x+2*a+5*b,0,site.z+5*a-2*b);
    bed.rotation.y=angle;
    const crop=riceBed(433+i*137);
    bed.add(crop);
    scene.add(bed);
    site.fields.push({x:site.x+2*a+4*b,z:site.z+4*a-2*b,crop,growth:0});
  }
  renderer.shadowMap.needsUpdate=true;
  job.planting=1;
  job.duration=1.6;
  job.elapsed=0;
  if(unit)routeTo(unit,site.fields[0]);
}

function plantPaddy(unit,job,dt){
  const field=job.site.fields[job.planting-1];
  job.elapsed+=dt;
  unit.rotation.y=Math.atan2(field.crop.parent.position.x-field.x,field.crop.parent.position.z-field.z);
  if(job.elapsed<job.duration)return false;
  field.crop.visible=true;
  updateCrop(field);
  if(job.planting===4)return true;
  job.elapsed=0;
  job.planting++;
  routeTo(unit,job.site.fields[job.planting-1]);
  return false;
}

function updateCrop(field){
  const [leaves,heads,shade]=field.crop.children;
  const g=field.growth,height=.26+.74*g;
  const width=.51+.49*Math.sqrt(g);
  const roots=field.crop.userData.roots;
  const matrix=new T.Matrix4(),scale=new T.Vector3();
  function grow(mesh,y){
    scale.set(width,y,width);
    for(let i=0;i<mesh.count;i++){
      matrix.fromArray(roots,i*16).scale(scale);
      mesh.setMatrixAt(i,matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
    mesh.boundingSphere=null;
  }
  grow(leaves,height);
  leaves.material.color.setHex(0x75c73b).lerp(new T.Color(0xd6a52c),g**3);
  heads.visible=g>.6;
  if(heads.visible)grow(heads,height*Math.min(1,(g-.6)*3+.45));
  heads.material.color.setHex(0xb6cc45).lerp(new T.Color(0xffcf52),g**4);
  grow(shade,1);
}

function growPaddies(dt){
  let changed=false;
  for(const site of placed){
    if(!site.fields)continue;
    for(const field of site.fields){
      if(!field.crop.visible||field.growth>=1)continue;
      const stage=Math.floor(field.growth*24);
      field.growth=Math.min(1,field.growth+dt/16);
      if(Math.floor(field.growth*24)!==stage){
        updateCrop(field);
        changed=true;
      }
    }
  }
  return changed;
}

function harvestRice(unit,dt){
  const work=unit.work;
  if(!work.node){
    const field=work.camp.fields.find(f=>f.growth>=1&&!f.worker);
    if(!field){
      work.state='Waiting for rice';
      return;
    }
    const route=findRoute(unit,field);
    if(!route)return;
    work.node=field;
    field.worker=unit;
    work.state='Walking to paddy';
    work.timer=0;
    assignRoute(unit,route);
    return;
  }
  const field=work.node;
  work.state='Harvesting rice';
  unit.rotation.y=Math.atan2(field.crop.parent.position.x-field.x,field.crop.parent.position.z-field.z);
  work.timer+=dt;
  if(work.timer<3)return;
  // Return to the granary door, not the outer edge of the field.
  const route=findRoute(unit,work.camp.door);
  if(!route)return;
  field.growth=0;
  updateCrop(field);
  field.worker=null;
  work.node=null;
  work.carrying=true;
  work.state='Delivering 10 food';
  showRice(unit);
  assignRoute(unit,route);
}
function showRice(unit){
  if(!unit.rice){
    unit.rice=new T.Group();
    for(let k=-2;k<=2;k++){
      const sheaf=new T.Mesh(new T.CylinderGeometry(.14,.07,1.1,6),new T.MeshLambertMaterial({color:0xffc94d}));
      sheaf.position.set(k*.13,1.3,-.41);
      sheaf.rotation.z=-k*.15;
      unit.rice.add(sheaf);
    }
    unit.add(unit.rice);
  }
  unit.cargo=unit.rice;
  unit.cargo.visible=true;
}
