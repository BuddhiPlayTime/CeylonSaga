requireGameOrigin();
// A shared cutout for each curved spray of foliage. The white corner tints the wood.
function broadleafMap(species){
  const jack=species==='Jackfruit',rubber=species==='Rubber',teak=species==='Teak';
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=512;
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,32,32);
  if(jack){
    // Rind patch outside the circular leaf UVs.
    ctx.fillStyle='#b9b53c';
    ctx.fillRect(448,448,64,64);
    for(let y=450;y<512;y+=5)for(let x=450;x<512;x+=5){
      const offset=y%2*2;
      ctx.fillStyle='#747822';
      ctx.fillRect(x+offset,y,3,3);
      ctx.fillStyle='#f5eb77';
      ctx.fillRect(x+offset,y,2,1.6);
    }
  }
  ctx.translate(256,256);
  let seed=873;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  ctx.fillStyle='#456f42';
  ctx.beginPath();
  ctx.arc(0,0,137,0,Math.PI*2);
  ctx.fill();
  for(let ring=0;ring<5;ring++){
    const count=teak?14-ring*3:rubber?30-ring*6:jack?20-ring*4:26-ring*5;
    for(let j=0;j<count;j++){
      ctx.save();
      const angle=rubber?2*Math.PI*Math.floor(j/3)/(count/3)+(j%3-1)*.16:2*Math.PI*j/count;
      ctx.rotate(angle+ring*2.4+rand()*.13);
      ctx.translate((4-ring)*30+rand()*14,0);
      ctx.rotate((rand()-.5)*.52);
      const length=78+rand()*30,width=(teak?46:rubber?15:jack?32:21)+rand()*13;
      const light=29+ring*5+rand()*13;
      const hue=(rubber?143:teak?85:jack?122:98)-ring*5+rand()*14;
      for(const side of [-1,1]){
        const paint=ctx.createLinearGradient(0,0,length,0);
        paint.addColorStop(0,'#204932');
        if(jack)paint.addColorStop(.44,side>0?'#91bc69':'#498045');
        if(rubber&&side>0)paint.addColorStop(.48,'#8fc99a');
        paint.addColorStop(.65,'hsl('+hue+',54%,'+(light+side*5)+'%)');
        paint.addColorStop(1,'hsl('+(hue-9)+',62%,'+(light+9)+'%)');
        ctx.fillStyle=paint;
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.bezierCurveTo(length*(teak?.08:.25),side*width,length*(jack||teak?.92:.6),side*width,length,0);
        ctx.fill();
      }
      ctx.strokeStyle='#e2ef9477';
      ctx.lineWidth=1.8;
      ctx.beginPath();
      ctx.moveTo(3,0);
      ctx.lineTo(length*.87,0);
      if(teak)for(let k=1;k<=4;k++)for(const side of [-1,1]){
        ctx.moveTo(length*k*.15,0);
        ctx.quadraticCurveTo(length*(k*.15+.1),side*width*.42,length*(k*.15+.18),side*width*.57);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

// Preserve tree IDs and positions for existing woodcutters.
function broadleafTree(variant,detail,species){
  const jack=species==='Jackfruit',rubber=species==='Rubber',teak=species==='Teak';
  const bark=rubber?0xb9ac95:teak?0x79503a:0x98603a;
  const positions=[],colors=[],uv=[];
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  function vertex(point,color,u=.03,w=.97){
    positions.push(point.x,point.y,point.z);
    colors.push(color.r,color.g,color.b);
    uv.push(u,w);
  }
  function limb(a,b,base,tip,sides){
    const axis=b.clone().sub(a);
    const shape=new T.CylinderGeometry(tip,base,axis.length(),sides,1,true).toNonIndexed();
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.normalize()));
    const center=a.clone().lerp(b,.5);
    const points=shape.attributes.position;
    for(let i=0;i<points.count;i++){
      const point=v(0,0,0).fromBufferAttribute(points,i).add(center);
      vertex(point,new T.Color(bark).multiplyScalar(.52+point.y*.6+.14*Math.sin(Math.floor(i/6)*4)));
    }
  }
  const fork=v(.034*Math.sin(variant),rubber?.56:teak?.49:.36,.025);
  const top=v(.045*Math.cos(variant),rubber?1.12:teak?.99:jack?.94:.85,.008);
  limb(v(0,0,0),fork,rubber?.051:teak?.088:jack?.098:.078,rubber?.032:jack?.06:.044,detail?5:7);
  if(teak&&!detail)for(let i=0;i<5;i++){
    const a=i*1.257+variant;
    limb(v(.14*Math.cos(a),.024,.14*Math.sin(a)),fork.clone().multiplyScalar(.45),.035,.024,3);
  }
  limb(fork,top,.045,.014,5);
  const sides=[9,7,5][detail];
  function spray(center,radius,height,angle,tint){
    const light=new T.Color(tint);
    const shade=light.clone().multiplyScalar(.58);
    const peak=center.clone().add(v(0,height,0));
    function edge(i){
      const a=Math.PI*2*i/sides,t=a+angle;
      return [center.clone().add(v(radius*Math.cos(t),height*.16*Math.sin(3*t),radius*.91*Math.sin(t))),
        shade,.5+.5*Math.cos(a),.5+.5*Math.sin(a)];
    }
    for(let i=0;i<sides;i++){
      vertex(peak,light,.5,.5);
      vertex(...edge(i+1));
      vertex(...edge(i));
    }
  }
  const spread=(rubber?.17:teak?.285:jack?.24:.22)+.035*Math.sin(variant*7);
  const count=[7,5,4][detail];
  for(let i=0;i<count;i++){
    const a=variant+i*2.39996;
    const r=spread*(1-(jack?.55:.33)*i/count);
    const y=rubber?.65+.39*i/count:teak?.65+.19*i/count:jack?.49+.36*i/count:.46+.27*i/count;
    const end=v(r*Math.cos(a),y,r*Math.sin(a));
    const branch=fork.clone().lerp(top,i/count*.48);
    limb(branch,end,jack?.036:.026,.009,detail?3:4);
    if(jack&&i<[4,2,1][detail]){
      const stem=branch.clone().lerp(end,i===0?.24:.76);
      const fruit=stem.clone().add(v(.042*Math.cos(a),-.116,.042*Math.sin(a)));
      limb(stem,fruit.clone().add(v(0,.065,0)),.012,.008,3);
      const radius=.052+.008*Math.cos(variant+i);
      const shape=new T.SphereGeometry(1,detail?5:7,detail?3:4).toNonIndexed();
      const {position,uv:skin}=shape.attributes;
      const tint=new T.Color(i%2?0xadf571:0xffdd75);
      for(let k=0;k<position.count;k++){
        const point=v(0,0,0).fromBufferAttribute(position,k);
        const width=radius*(1-.15*point.y);
        point.multiply(v(width,radius*1.65,width)).add(fruit);
        vertex(point,tint,.89+.095*skin.getX(k),.89+.095*skin.getY(k));
      }
    }
    if(rubber||teak){
      const tint=rubber?(variant===5?0x83d8ae:0xbada89):(variant===7?0xd2dc84:0xffb55c);
      const tips=rubber?(variant===5?0xcaf8ae:0xffb778):(variant===7?0xf5ea93:0xff9953);
      spray(end,rubber?.215:.285,rubber?.185:.115,a,tint);
      if(!detail)spray(end.clone().add(v(.038*Math.cos(a),.083,.038*Math.sin(a))),.16,.11,a+.8,tips);
      continue;
    }
    spray(end,.27+.024*Math.sin(i*5+variant),.17,a,i<3?0x83b994:0xc6e49b);
    if(!detail)spray(end.clone().add(v(.045*Math.cos(a),.092,.045*Math.sin(a))),.19,.128,a+.9,0xd4eaa2);
  }
  spray(top.clone().add(v(0,-.12,0)),.31,.195,variant,0xe2eea3);
  spray(top,rubber?.18:.225,teak?.1:.145,variant+1.5,variant===6?0xff9870:variant===8?0xffbf67:0xfff7ad);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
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

// Curved blades share a painted vein texture. Reserve the corner for solid stems and fruit.
function bananaMap(){
  const sheet=document.createElement('canvas');
  sheet.width=256;
  sheet.height=512;
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,256,512);
  for(const side of [-1,1]){
    for(let i=0;i<76;i++){
      const y=500-i*6.3;
      ctx.strokeStyle=i%3?'#356a392d':'#295b3944';
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.moveTo(128,y);
      ctx.quadraticCurveTo(128+side*70,y-9,128+side*128,y-42);
      ctx.stroke();
      if(i>6&&i<68&&(i+(side>0?3:0))%9===0){
        ctx.globalCompositeOperation='destination-out';
        ctx.beginPath();
        ctx.moveTo(128+side*130,y-46);
        ctx.lineTo(128+side*(32+29*Math.sin(i)),y-5);
        ctx.lineTo(128+side*130,y-32);
        ctx.fill();
        ctx.globalCompositeOperation='source-over';
      }
    }
  }
  ctx.fillStyle='#ffffb0';
  ctx.fillRect(124,0,8,512);
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,24,24);
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}
function bananaTree(detail){
  const xyz=[],rgb=[],uv=[];
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  function point(p,c,x=.04,y=.98){
    xyz.push(p.x,p.y,p.z);
    rgb.push(c.r,c.g,c.b);
    uv.push(x,y);
  }
  function stem(a,b,r,s,tint,n=4){
    const axis=b.clone().sub(a);
    const shape=new T.CylinderGeometry(s,r,axis.length(),n,1,true).toNonIndexed();
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.normalize()));
    const center=a.clone().lerp(b,.5);
    for(let i=0;i<n*6;i++)point(v(0,0,0).fromBufferAttribute(shape.attributes.position,i).add(center),
      new T.Color(tint).multiplyScalar(.85+.15*Math.cos(Math.floor(i/6)*4)));
  }
  const heart=v(.018,.46,0);
  stem(v(0,0,0),heart,.065,.038,0x96ac46,7);
  if(!detail)for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    stem(v(.056*Math.cos(a),0,.056*Math.sin(a)),v(.018+.04*Math.cos(a),.21+.09*Math.sin(4*i),.04*Math.sin(a)),.016,.004,i%2?0xb8954d:0x738b36,3);
  }
  const count=[11,9,7][detail],steps=[8,6,4][detail];
  for(let i=0;i<count;i++){
    const age=i/(count-1),angle=i*2.39996;
    const out=v(Math.cos(angle),0,Math.sin(angle)),side=v(-out.z,0,out.x);
    const color=new T.Color().setHSL(.225+.095*age,.65,.5-.26*age);
    function row(t,sign){
      const mid=heart.clone().addScaledVector(out,t*(.12+.35*Math.sin(age*2.1)));
      mid.y+=(.53-.22*age)*t-(.08+.47*age)*t*t;
      const width=.006+(.065+.035*age)*Math.sin(Math.PI*t)**.68;
      const edge=mid.clone().addScaledVector(side,sign*width).addScaledVector(out,-.018*Math.sin(Math.PI*t));
      edge.y+=width*(.28-.73*age+sign*.26*Math.sin(t*6+i));
      return [[mid,color.clone().multiplyScalar(1.2),.5,t],
        [edge,color.clone().multiplyScalar((sign>0?.92:.72)*(.8+.4*t)),sign>0?1:0,t]];
    }
    for(const sign of [-1,1]){
      let [a,b]=row(0,sign);
      for(let j=1;j<=steps;j++){
        const [c,d]=row(j/steps,sign);
        for(const vertex of [a,c,b,b,c,d])point(...vertex);
        a=c;b=d;
      }
    }
  }
  const hook=v(.115,.445,.102);
  stem(heart,hook,.014,.01,0x798b32);
  stem(hook,v(.115,.205,.102),.01,.005,0x829838);
  if(detail<2)for(let i=0;i<(detail?8:15);i++){
    const a=i*2.4,dir=v(Math.cos(a),0,Math.sin(a));
    const root=v(.115,.327+.032*Math.floor(i/5),.102);
    const bend=root.clone().addScaledVector(dir,.042);
    bend.y-=.013;
    const tip=bend.clone().addScaledVector(dir,.019);
    tip.y+=.043;
    const skin=i%3?0xeac631:0xb9cf37;
    stem(root,bend,.009,.016,skin,3);
    stem(bend,tip,.016,.004,skin,3);
  }
  stem(v(.115,.21,.102),v(.115,.27,.102),.003,.03,0xa22b52,6);
  stem(v(.115,.27,.102),v(.115,.295,.102),.03,.005,0x711d42,6);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

// Reserve trunk positions independently of canopy size and harvest state.
function spaceTreeTrunks(trees,allowed){
  const gap=2.6,cells=new Map();
  function reserve(x,z){
    const a=Math.floor(x/gap),b=Math.floor(z/gap);
    for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
      const nearby=cells.get(i+','+j);
      if(nearby?.some(t=>(t.x-x)**2+(t.z-z)**2<gap*gap))return false;
    }
    const key=a+','+b;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push({x,z});
    return true;
  }
  const crowded=[];
  for(const tree of trees)if(!reserve(tree.x,tree.z))crowded.push(tree);
  // Mission groves have no saved IDs. Village trees must retain their array order.
  if(!allowed){
    const rejected=new Set(crowded);
    return trees.filter(tree=>!rejected.has(tree));
  }
  for(const tree of crowded){
    for(let i=1;i<=4096;i++){
      const a=tree.angle+i*2.39996323,r=.52*Math.sqrt(i);
      const x=tree.x+r*Math.cos(a),z=tree.z+r*Math.sin(a);
      if(!allowed(x,z,tree)||!reserve(x,z))continue;
      Object.assign(tree,{x,z,shifted:true});
      break;
    }
  }
  return trees;
}

const lockTreesToLOD0=true; // Set false to restore zoom-based switching.
function plantForest(scene,trees){
  const canopies=new Map();
  const transform=new T.Object3D();
  const batches=[];
  const refreshers=[];
  const detailChanges=[];
  Array.from({length:13},(_,variant)=>variant).forEach(variant=>{
    const palm=variant<3;
    const species=variant>=9?'Jackfruit':variant>=7?'Teak':variant>=5?'Rubber':variant===4?'Banana':'Broadleaf';
    const geometryAt=i=>variant===2?palmyraPalm(i):palm?coconutPalm(variant,i):variant===4?bananaTree(i):broadleafTree(variant,i,species);
    const meshes=lockTreesToLOD0?[geometryAt(0)]:[0,1,2].map(geometryAt);
    const instances=trees.filter(t=>t.variant===variant);
    const leaves=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x080c02});
    if(!palm){
      if(!canopies.has(species))canopies.set(species,variant===4?bananaMap():broadleafMap(species));
      leaves.map=canopies.get(species);
      leaves.alphaTest=.38;
    }
    // Dynamic mode uses a separate batch for offscreen shadow casters.
    function batch(geometry,capacity=instances.length){
      const mesh=new T.InstancedMesh(geometry,leaves,capacity);
      mesh.name=variant===2?'Palmyra palm':palm?'Coconut palm '+variant:species+' '+variant;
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
      // Village trees span the whole map. Cull small regions independently.
      // Mission groves already have their own visibility and cloning logic.
      const cells=new Map();
      instances.forEach(({x,z},i)=>{
        const key=scene.isScene?Math.floor(x/28)+','+Math.floor(z/28):'grove';
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(i);
      });
      const regions=Array.from(cells.values(),ids=>({ids,forest:batch(meshes[0],ids.length)}));
      detailChanges.push(level=>{
        const i=Math.min(level,2);
        for(const {forest} of regions){
          forest.geometry=meshes[i]??=geometryAt(i);
          forest.boundingSphere=null;
        }
      });
      function refresh(){
        for(const {forest,ids} of regions){
          forest.count=0;
          for(const i of ids)if(!instances[i].cleared)forest.setMatrixAt(forest.count++,matrices[i]);
          forest.instanceMatrix.needsUpdate=true;
          forest.boundingSphere=null;
        }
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
