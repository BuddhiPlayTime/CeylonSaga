requireGameOrigin();
function createPrologueCrossing(world,z,shapes,materials,widthScale=1){
  const crossing=new T.Group();
  crossing.scale.x=widthScale;
  crossing.position.z=z;
  world.add(crossing);
  const random=()=>T.MathUtils.seededRandom();
  const box=new T.BoxGeometry(),rock=new T.IcosahedronGeometry(1,0);
  const reed=new T.ConeGeometry(1,1,5),pose=new T.Object3D();
  const batches=new Map();
  function add(shape,color,x,y,d,w,h,l,tilt=0,yaw=0){
    if(!batches.has(shape))batches.set(shape,[]);
    pose.position.set(x,y,d);
    pose.rotation.set(0,yaw,tilt);
    pose.scale.set(w,h,l);
    pose.updateMatrix();
    batches.get(shape).push([pose.matrix.clone(),new T.Color(color)]);
  }
  // The channel winds beyond the abutments, with shallow shelves on both banks.
  function bank(x,side){
    const bend=T.MathUtils.smoothstep(Math.abs(x),4,11);
    return side*4.5+bend*(1.2*Math.sin(x*.32)+side*.48*Math.cos(x*.78));
  }
  const surface=new T.PlaneGeometry(50,2,120,20);
  surface.rotateX(-Math.PI/2);
  const positions=surface.attributes.position,colors=[];
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),v=positions.getZ(i),edge=Math.abs(v);
    positions.setZ(i,T.MathUtils.lerp(bank(x,-1),bank(x,1),(v+1)/2));
    positions.setY(i,-.006+.014*Math.sin(x*2+v*8)*Math.cos(v*14-x*.75));
    const tint=new T.Color(0x12536a).lerp(new T.Color(0x239c9c),edge)
      .lerp(new T.Color(0x91d7ac),edge**7);
    tint.multiplyScalar((.83+random()*.23)*(.52+.48*T.MathUtils.smoothstep(Math.abs(x),3,5)));
    colors.push(tint.r,tint.g,tint.b);
  }
  surface.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  surface.computeVertexNormals();
  const water=new T.MeshStandardMaterial({vertexColors:true,roughness:.32});
  const channel=new T.Mesh(surface,water);
  channel.receiveShadow=true;
  crossing.add(channel);
  shapes.add(surface);
  materials.set('channel',water);
  for(const side of [-1,1]){
    for(let i=0;i<84;i++){
      const x=i*.6-25;
      if(Math.abs(x)<3.85)continue;
      const d=bank(x,side);
      add(rock,0x917653,x,-.08,d,.98,.32,.72,0,random());
      const h=.16+random()**3*.64;
      add(rock,i%3?0x777566:0xa79778,x,h*.22,d-side*.26,.35+random()*.46,h,.54,random()*.4,random()*3);
      if(i%3===0)for(let j=-2;j<=2;j++)
        add(reed,j%2?0x809537:0xacc34c,x+j*.09,.36,d+side*.4,.09,.52+random()*.6,.08,-j*.26);
    }
    // Mortared stone feet, timber uprights and brass bindings.
    for(let i=-2;i<=2;i++){
      const x=side*3.55,d=i*2.6;
      add(box,0x635b50,x,.1,d,.64,.35,.62);
      add(box,0xa48f71,x,.29,d,.56,.12,.57);
      add(box,0x583121,x,.81,d,.31,1.12,.31);
      for(const y of [.51,1.14])add(box,0xc48b40,x,y,d,.35,.095,.35);
      add(box,0x88462a,x,1.37,d,.45,.12,.45);
      add(reed,0xdba54e,x,1.56,d,.2,.28,.2);
      if(i<2)for(const sign of [-1,1])
        add(box,0x8c512d,x,.76,d+1.3,2.55,.105,.11,sign*.25,Math.PI/2);
    }
    for(const y of [.43,1.08])add(box,0x793e22,side*3.55,y,0,.19,.15,10.6);
    add(box,0xb87339,side*3.55,1.19,0,.25,.075,10.6);
    add(box,0x492c22,side*3.66,.045,0,.22,.19,10.95);
  }
  add(box,0x442b22,0,-.024,0,7.32,.092,11);
  for(let i=0;i<22;i++){
    const d=i*.5-5.25;
    add(box,[0xaf683c,0xc3844b,0xb97a46,0xb5733e][i%4],0,.03,d,7.32,.052,.483);
    for(const x of [-3.04,3.04])add(box,0x513b2c,x,.059,d,.075,.012,.075);
  }
  for(const [shape,items] of batches){
    const material=new T.MeshStandardMaterial({roughness:.85,flatShading:true});
    const mesh=new T.InstancedMesh(shape,material,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    mesh.castShadow=mesh.receiveShadow=true;
    crossing.add(mesh);
    shapes.add(shape);
    materials.set(shape,material);
  }
  const foam=new T.MeshBasicMaterial({color:0xb1f5ec,transparent:true,opacity:.63});
  materials.set('foam',foam);
  const ripples=new T.InstancedMesh(rock,foam,112);
  ripples.frustumCulled=false;
  crossing.add(ripples);
  const flow=Array.from({length:ripples.count},()=>[random()*50,random()*.94,.12+random()*.52]);
  return {
    update(time,center,span){
      crossing.visible=Math.abs(center-z)<span+9;
      if(!crossing.visible)return;
      flow.forEach(([start,v,size],i)=>{
        const x=(start+time*(1.65-Math.abs(v-.5)))%50-25;
        const d=T.MathUtils.lerp(bank(x,-1),bank(x,1),v+.03);
        pose.position.set(x,.018,d);
        pose.rotation.set(0,.035*Math.sin(x),0);
        pose.scale.set(size*(.55+.45*Math.sin(time*3+i)),.005,.032);
        pose.updateMatrix();
        ripples.setMatrixAt(i,pose.matrix);
      });
      ripples.instanceMatrix.needsUpdate=true;
    },
    dispose(){crossing.children.forEach(mesh=>mesh.dispose?.())}
  };
}
