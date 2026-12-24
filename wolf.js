function createWolfPack(){
  const geometry=new T.BufferGeometry();
  for(const [name,data] of Object.entries(wolfAsset.buffers)){
    const raw=atob(data),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    if(name==='index')geometry.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer),1));
    else{
      const values=name==='skinIndex'?new Uint16Array(bytes.buffer):new Float32Array(bytes.buffer);
      geometry.setAttribute(name,new T.BufferAttribute(values,name==='uv'?2:name.startsWith('skin')?4:3));
    }
  }
  const loader=new T.TextureLoader(),material=new T.MeshStandardMaterial({metalness:1});
  for(const [name,src] of Object.entries(wolfAsset.textures)){
    const map=loader.load(src);
    map.flipY=false;
    if(name==='map')map.colorSpace=T.SRGBColorSpace;
    material[name]=map;
  }
  const skeletons=[];
  function spawn(){
    const wolf=new T.Group(),mesh=new T.SkinnedMesh(geometry,material);
    const joints={},bones=wolfAsset.joints.map(([name,parent,x,y,z])=>{
      const bone=new T.Bone();
      bone.name=name;
      bone.position.set(x,y,z);
      joints[name]=bone;
      return bone;
    });
    wolfAsset.joints.forEach(([,parent],i)=>(bones[parent]||mesh).add(bones[i]));
    mesh.updateMatrixWorld(true);
    const skeleton=new T.Skeleton(bones);
    mesh.bind(skeleton);
    skeletons.push(skeleton);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.scale.setScalar(3);
    wolf.add(mesh);
    const legs=[];
    for(const front of [true,false])for(const left of [true,false]){
      const joint=part=>joints[(front?'Front':'Back')+'_Leg_'+part+'_'+(left?'L':'R')];
      const upper=joint('Upper'),lower=joint('Lower'),ankle=joint('Ankle');
      const a=lower.position,b=ankle.position;
      const lenA=Math.hypot(a.y,a.z),lenB=Math.hypot(b.y,b.z);
      const restA=Math.atan2(-a.z,-a.y),restB=Math.atan2(-b.z,-b.y);
      const bend=Math.sign(restB-restA);
      // Solve in the animal's vertical plane so diagonal pairs plant together.
      legs.push((phase,stride,bob)=>{
        const angle=phase+(left===front?0:Math.PI);
        const lift=Math.max(0,Math.sin(angle))*stride;
        const z=a.z+b.z-.125*stride*Math.cos(angle);
        const down=-a.y-b.y+bob-.082*lift;
        const cosine=(down*down+z*z-lenA*lenA-lenB*lenB)/(2*lenA*lenB);
        const knee=bend*Math.acos(T.MathUtils.clamp(cosine,-1,1));
        const hip=Math.atan2(-z,down)-Math.atan2(lenB*Math.sin(knee),lenA+lenB*Math.cos(knee));
        upper.rotation.x=hip-restA;
        lower.rotation.x=knee-(restB-restA);
        ankle.rotation.x=restB-hip-knee+.22*lift;
      });
    }
    const hips=joints.Hips,rest=hips.position.clone();
    let time=Math.random()*6,phase=time,stride=0,bite=1,fall=0,turn=0;
    wolf.face=(direction,dt)=>{
      if(direction.lengthSq()<.0001)return 0;
      const error=Math.atan2(direction.x,direction.z)-wolf.rotation.y;
      const angle=Math.atan2(Math.sin(error),Math.cos(error));
      const step=T.MathUtils.clamp(angle,-8*dt,8*dt);
      wolf.rotation.y+=step;
      turn=angle-step;
      return Math.abs(turn);
    };
    wolf.bite=()=>{bite=0;};
    wolf.animateWolf=(dt,speed)=>{
      if(!wolf.hp){
        fall=Math.min(1,fall+dt*2.2);
        const roll=fall*1.5;
        mesh.rotation.z=roll;
        // Roll about the ribcage while the legs buckle beneath it.
        mesh.position.set(1.15*Math.sin(roll)-.48*fall,
          1.15*(1-Math.cos(roll))-.72*fall,0);
        if(fall===1)wolf.visible=false;
        return;
      }
      if(fall){fall=0;mesh.rotation.z=0;mesh.position.set(0,0,0);bite=1;stride=0;}
      time+=dt;
      bite=Math.min(1,bite+dt/.52);
      const snap=Math.sin(Math.PI*bite)**2;
      const pace=Math.max(speed/wolf.scale.x,Math.min(1.6,Math.abs(turn)*2));
      stride=T.MathUtils.damp(stride,Math.min(1,pace/3.6),15,dt);
      phase+=dt*(6+pace*3.3)*stride;
      const bob=stride*(.012*Math.cos(2*phase)-.02)-.035*snap;
      hips.position.set(rest.x,rest.y+bob,rest.z+.07*snap);
      for(const leg of legs)leg(phase,stride,bob);
      joints.Spine_2.rotation.x=.025*Math.sin(time*3)-.08*snap;
      joints.Spine_4.rotation.x=.05*stride*Math.sin(phase*2)+.28*snap;
      joints.Head.rotation.set(-.12+.05*Math.sin(time*2.2)+.32*snap,
        T.MathUtils.clamp(turn,-.32,.32)+(wolf.opponent?0:.18*Math.sin(time*1.4)*(1-stride)),0);
      turn=0;
      joints.Chin.rotation.x=.08+.1*stride+.63*Math.sin(Math.PI*Math.min(1,bite*1.45));
      joints.Ear_L.rotation.x=.11*Math.sin(time*4)+.38*snap;
      joints.Ear_R.rotation.x=.09*Math.sin(time*4+.7)+.38*snap;
      joints.Tail_Base.rotation.set(.32*stride,.22*Math.sin(time*3+phase*.5),0);
      joints.Tail_Mid.rotation.y=.25*Math.sin(time*3+phase*.5-.9);
      joints.Tail_End.rotation.x=.14*Math.sin(time*3.5-1);
    };
    return wolf;
  }
  return {spawn,dispose(){
    skeletons.forEach(s=>s.dispose());
    geometry.dispose();
    for(const name of Object.keys(wolfAsset.textures))material[name].dispose();
    material.dispose();
  }};
}
