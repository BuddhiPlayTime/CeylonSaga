requireGameOrigin();
function createWolfPack(){
  const loader=new T.TextureLoader();
  const maps=wolfAsset.images.map(src=>{
    const map=loader.load(src);
    map.flipY=false;
    return map;
  });
  maps[1].colorSpace=T.SRGBColorSpace;
  const material=new T.MeshStandardMaterial({map:maps[1],normalMap:maps[2],
    metalnessMap:maps[0],roughnessMap:maps[0],metalness:1,side:T.DoubleSide});
  const clips=wolfAsset.clips.map(c=>T.AnimationClip.parse(c));
  const template=new T.ObjectLoader().parse(wolfAsset.asset);
  const source=template.getObjectByProperty('isSkinnedMesh',true);
  source.material.dispose();
  source.material=material;
  source.castShadow=source.receiveShadow=true;
  source.frustumCulled=false;
  const skeletons=[];
  function spawn(){
    const wolf=new T.Group(),model=template.clone();
    const mesh=model.getObjectByProperty('isSkinnedMesh',true);
    // Cloned skinned meshes need their own bones while sharing the geometry.
    const skeleton=source.skeleton.clone();
    skeleton.bones=source.skeleton.bones.map(b=>model.getObjectByName(b.name));
    mesh.bind(skeleton,source.bindMatrix);
    skeletons.push(skeleton);
    model.scale.setScalar(3);
    wolf.add(model);
    const mixer=new T.AnimationMixer(model);
    const actions=Object.fromEntries(clips.map(c=>[c.name,mixer.clipAction(c)]));
    const {Idle,Walk,Run,Sprint,Bite,Death}=actions;
    const strides=[Walk,Run,Sprint];
    // Align front-left paw contact across the three clips.
    const offsets=[.25,.16,.75];
    let phase=Math.random(),pace=0,dead=false;
    Idle.play().time=Math.random()*Idle.getClip().duration;
    for(const action of strides)action.play().setEffectiveWeight(0).paused=true;
    for(const action of [Bite,Death]){
      action.setLoop(T.LoopOnce,1);
      action.clampWhenFinished=true;
    }
    wolf.face=(direction,dt)=>{
      if(direction.lengthSq()<.0001)return 0;
      const error=Math.atan2(direction.x,direction.z)-wolf.rotation.y;
      const angle=Math.atan2(Math.sin(error),Math.cos(error));
      const step=T.MathUtils.clamp(angle,-8*dt,8*dt);
      wolf.rotation.y+=step;
      return Math.abs(angle-step);
    };
    wolf.bite=()=>{
      if(!dead)Bite.reset().setEffectiveWeight(0).play();
    };
    wolf.animateWolf=(dt,speed)=>{
      if(!wolf.hp){
        if(!dead){
          dead=true;
          pace=0;
          for(const action of [Idle,...strides,Bite])action.fadeOut(.1);
          Death.reset().fadeIn(.1).play();
        }
        mixer.update(dt);
        if(Death.paused)wolf.visible=false;
        return;
      }
      if(dead){
        Death.stop();
        Bite.stop();
        for(const action of [Idle,...strides])action.enabled=true;
        dead=false;
      }
      // Wolves top out at 4 units/s. Larger wolves take longer strides.
      pace=T.MathUtils.damp(pace,speed,16,dt);
      const smooth=T.MathUtils.smoothstep;
      const moving=smooth(pace,.03,.55);
      const run=smooth(pace,1.1,2.65);
      const sprint=smooth(pace,2.7,4);
      // Ground distance per cycle from the planted paw's backward motion.
      const distance=T.MathUtils.lerp(T.MathUtils.lerp(1.55,2.95,run),3.05,sprint);
      phase=(phase+speed*dt/(distance*wolf.scale.x))%1;
      const bite=Bite.isRunning()?smooth(Bite.time+dt,0,.08)*
        smooth(Bite.getClip().duration-Bite.time,0,.14):0;
      Bite.setEffectiveWeight(bite);
      Idle.setEffectiveWeight((1-moving)*(1-bite));
      const weight=moving*(1-bite);
      Walk.setEffectiveWeight(weight*(1-run));
      Run.setEffectiveWeight(weight*(run-sprint));
      Sprint.setEffectiveWeight(weight*sprint);
      for(let i=0;i<strides.length;i++){
        const action=strides[i];
        action.time=((phase+offsets[i])%1)*action.getClip().duration;
      }
      mixer.update(dt);
    };
    return wolf;
  }
  return {spawn,dispose(){
    skeletons.forEach(s=>s.dispose());
    source.geometry.dispose();
    maps.forEach(map=>map.dispose());
    material.dispose();
  }};
}
