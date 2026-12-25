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
    let active=actions.Idle.play(),pace=0;
    active.time=Math.random()*active.getClip().duration;
    function play(action,once=false){
      if(active===action)return;
      active.fadeOut(.12);
      active=action.reset().fadeIn(.12).play();
      if(once){
        active.setLoop(T.LoopOnce,1);
        active.clampWhenFinished=true;
      }
    }
    wolf.face=(direction,dt)=>{
      if(direction.lengthSq()<.0001)return 0;
      const error=Math.atan2(direction.x,direction.z)-wolf.rotation.y;
      const angle=Math.atan2(Math.sin(error),Math.cos(error));
      const step=T.MathUtils.clamp(angle,-8*dt,8*dt);
      wolf.rotation.y+=step;
      return Math.abs(angle-step);
    };
    wolf.bite=()=>play(actions.Bite,true);
    wolf.animateWolf=(dt,speed)=>{
      if(!wolf.hp){
        pace=0;
        play(actions.Death,true);
        mixer.update(dt);
        if(active.paused)wolf.visible=false;
        return;
      }
      pace=T.MathUtils.damp(pace,speed/wolf.scale.x,15,dt);
      if(active!==actions.Bite||active.paused){
        const gait=pace<.18?'Idle':pace<2.8?'Walk':pace<6?'Run':'Sprint';
        play(actions[gait]);
        active.timeScale=gait==='Idle'?1:T.MathUtils.clamp(pace/({Walk:1.8,Run:4.5,Sprint:7}[gait]),.65,1.5);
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
