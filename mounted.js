requireGameOrigin();
function createHorseman(manager){
  return createMountedRider('cavalry',manager);
}
function createMountedKing(){
  return createMountedRider('mahanaga');
}
function createMountedRider(riderName,manager){
  const group=new T.Group();
  const loader=new T.TextureLoader(manager);
  function rig(asset,textures,scale,clips){
    const model=new T.ObjectLoader().parse(asset);
    const mesh=model.getObjectByProperty('isSkinnedMesh',true);
    mesh.material.dispose();
    const material=new T.MeshStandardMaterial({map:loader.load(textures.basecolor)});
    material.map.colorSpace=T.SRGBColorSpace;
    if(textures.normal)material.normalMap=loader.load(textures.normal);
    if(textures.roughness)material.roughnessMap=loader.load(textures.roughness);
    if(textures.metallic){
      material.metalnessMap=loader.load(textures.metallic);
      material.metalness=1;
    }
    mesh.material=material;
    mesh.frustumCulled=false;
    const pivot=new T.Group();
    pivot.rotation.x=-Math.PI/2;
    pivot.scale.setScalar(scale);
    pivot.add(model);
    group.add(pivot);
    function dispose(){
      mesh.geometry.dispose();
      mesh.skeleton.dispose();
      for(const map of Object.values(material))if(map?.isTexture)map.dispose();
      material.dispose();
    }
    return {model,pivot,animate:storyAnimator(model,clips),dispose};
  }
  const mount=rig(horseAsset,horseTextures,.032,['horseIdle','horseWalk','horseRun']);
  const ranged=riderName==='horseArcher';
  const rider=ranged
    ?rig(horseArcherAsset,horseArcherTextures,.024,['horseArcher_Combat','horseArcher_gallop'])
    :riderName==='cavalry'
    ?rig(cavalryAsset,cavalryTextures,.024,['cavalry_rideIdle','cavalry_gallop'])
    :riderName==='assaguththa'
    ?rig(assaguththaAsset,assaguththaTextures,.023,['assaguththa_rideIdle','assaguththa_gallop'])
    :rig(mahanagaAsset,mahanagaTextures,.023,['rideIdle','gallop']);
  rider.animate(0,0);
  group.updateMatrixWorld(true);
  const bone=name=>rider.model.getObjectByName(name);
  let animateWeapon;
  if(ranged){
    const left=bone('hand_l');
    const local=name=>left.worldToLocal(bone(name).getWorldPosition(new T.Vector3()));
    const grip=local('middle_01_l').lerp(local('middle_02_l'),.55).lerp(local('thumb_02_l'),.3);
    const bow=new T.Mesh(new T.BufferGeometryLoader().parse(bowGeometryData),new T.MeshStandardMaterial({color:0xb57432,roughness:.64}));
    const up=local('index_01_l').sub(local('pinky_01_l')).normalize();
    const back=new T.Vector3(0,0,-1).transformDirection(left.matrixWorld.clone().invert());
    const side=back.clone().cross(up).normalize();
    bow.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(up,side,up.clone().cross(side)));
    bow.position.copy(grip).sub(new T.Vector3(0,0,-2.8).applyQuaternion(bow.quaternion));
    left.add(bow);
    const mixer=new T.AnimationMixer(rider.model);
    const fire=mixer.clipAction(T.AnimationClip.parse(storyMotion.horseArcher_fire_loop_stright));
    fire.setLoop(T.LoopOnce,1);
    fire.clampWhenFinished=true;
    group.swing=()=>fire.reset().setDuration(1.2).play();
    group.cancelSwing=()=>fire.stop();
    animateWeapon=dt=>{
      if(fire.isRunning())mixer.update(dt);
      else if(fire.paused)fire.stop();
    };
  }else{
  const arm=bone('upperarm_r'),forearm=bone('lowerarm_r'),hand=bone('hand_r');
  const point=b=>b.getWorldPosition(new T.Vector3());
  const palm=name=>hand.worldToLocal(point(bone(name)));
  // Fit the hilt to this rig's knuckles, from little finger toward index.
  const axis=palm('index_01_r').sub(palm('pinky_01_r')).normalize();
  const grip=palm('middle_02_r').lerp(palm('middle_01_r'),.35);
  grip.lerp(palm('thumb_02_r'),.3);
  weapon??=importedMesh(swordAsset);
  const blade=weapon.clone();
  const scale=1/rider.pivot.scale.x;
  blade.scale.setScalar(scale);
  blade.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),axis);
  blade.position.copy(grip).addScaledVector(axis,.875*scale);
  hand.add(blade);

  // Build local joint keyframes once in the rider's forward-facing space.
  const joints=[arm,forearm,hand];
  const base=joints.map(b=>b.quaternion.clone());
  function pose(upper,lower,tip){
    joints.forEach((b,i)=>{
      b.quaternion.copy(base[i]);
      b.updateWorldMatrix(true,false);
      const from=i===2?axis.clone().transformDirection(b.matrixWorld):
        point(joints[i+1]).sub(point(b)).normalize();
      const direction=new T.Vector3(...[upper,lower,tip][i]).normalize();
      const parent=b.parent.getWorldQuaternion(new T.Quaternion());
      const turn=new T.Quaternion().setFromUnitVectors(from,direction);
      b.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
    });
    return joints.map(b=>b.quaternion.clone());
  }
  const guard=pose([-.48,-1,.2],[-.1,.15,1],[-.35,.92,.35]);
  const raised=pose([-.85,.48,-.22],[-.12,1,.62],[.1,.65,-.85]);
  const strike=pose([-.45,-.32,1],[.15,-.55,1],[.38,-.72,1]);
  const finish=pose([-.32,-.78,.7],[.22,-.95,.65],[.26,-1,.32]);
  const frames=[[0,guard],[.2,raised],[.32,strike],[.43,finish],[.82,guard]];
  let elapsed=.82;
  const current=()=>joints.map(joint=>joint.quaternion.clone());
  group.swing=()=>{
    frames[0][1]=current();
    frames[3][1]=finish;
    elapsed=0;
  };
  group.cancelSwing=()=>{
    frames[3][1]=current();
    elapsed=.43;
  };
  function animateSword(dt){
    elapsed=Math.min(.82,elapsed+dt);
    const i=frames.findIndex(([time],index)=>index>0&&elapsed<=time);
    const [a,start]=frames[i-1],[b,end]=frames[i];
    const weight=T.MathUtils.smoothstep(elapsed,a,b);
    joints.forEach((joint,k)=>joint.quaternion.slerpQuaternions(start[k],end[k],weight));
  }
  animateWeapon=animateSword;
  }
  const spine=mount.model.getObjectByName('spine_2');
  const pelvis=rider.model.getObjectByName('pelvis');
  const seat=new T.Vector3();
  const hips=new T.Vector3();
  // Store the saddle centre in spine coordinates so it follows every gait.
  group.updateMatrixWorld(true);
  const saddle=spine.worldToLocal(new T.Vector3(0,2.12,-.06));
  function alignRider(){
    seat.copy(saddle);
    spine.localToWorld(seat);
    pelvis.getWorldPosition(hips);
    group.worldToLocal(seat);
    group.worldToLocal(hips);
    rider.pivot.position.add(seat.sub(hips));
  }
  group.beginDeath=()=>{
    group.cancelSwing();
    const mixer=new T.AnimationMixer(group);
    const horseClip=T.AnimationClip.parse(storyMotion.horseDeath);
    const riderClip=T.AnimationClip.parse(storyMotion[ranged?'horseArcherDeath':
      riderName==='cavalry'?'cavalryDeath':'riderDeathA']);
    for(const [clip,root] of [[horseClip,mount.model],[riderClip,rider.model]]){
      const action=mixer.clipAction(clip,root).setLoop(T.LoopOnce,1);
      action.clampWhenFinished=true;
      action.setDuration(horseClip.duration).fadeIn(.1).play();
    }
    return {
      update(dt){
        mixer.update(dt);
        // The saddle rolls below ground as the horse falls onto its side.
        mount.pivot.position.y=.21*T.MathUtils.smoothstep(mixer.time,.25,.62);
        alignRider();
        rider.pivot.position.y+=(ranged?.45:.51)*T.MathUtils.smoothstep(mixer.time,.49,.67);
        return mixer.time>=horseClip.duration;
      },
      reset(){
        mixer.stopAllAction();
        mount.pivot.position.y=0;
        group.animate(0,0);
      }
    };
  };
  group.animate=(dt,speed)=>{
    mount.animate(dt,speed);
    rider.animate(dt,speed);
    animateWeapon(dt);
    alignRider();
  };
  group.animate(0,0);
  group.dispose=()=>{
    mount.dispose();
    rider.dispose();
  };
  return group;
}
