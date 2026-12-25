requireGameOrigin();
function storyAnimator(model,names){
  const mixer=new T.AnimationMixer(model);
  const actions=names.map(name=>{
    const clip=T.AnimationClip.parse(storyMotion[name]);
    return mixer.clipAction(clip).play();
  });
  // Abhaya's three-stride walk starts on the opposite foot to his one-stride run.
  const chief=names[1]==='chiefWalk';
  if(chief)actions[2].time=actions[2].getClip().duration*.5;
  let velocity=0;
  return (dt,speed,reset=false)=>{
    velocity=reset?0:T.MathUtils.damp(velocity,speed,12,dt);
    const moving=T.MathUtils.smoothstep(velocity,0,1.2);
    const running=T.MathUtils.smoothstep(velocity,2.3,5);
    if(actions.length===3){
      actions[0].weight=1-moving;
      actions[1].weight=moving*(1-running);
      actions[2].weight=moving*running;
      if(chief){
        const walkPeriod=actions[1].getClip().duration/3;
        const runPeriod=actions[2].getClip().duration;
        const cadence=T.MathUtils.lerp(1/walkPeriod,1/runPeriod,running);
        const rate=cadence*T.MathUtils.clamp(velocity/T.MathUtils.lerp(1.9,4.1,running),.6,1.55);
        actions[1].timeScale=walkPeriod*rate;
        actions[2].timeScale=runPeriod*rate;
      }else{
        actions[1].timeScale=T.MathUtils.clamp(velocity/1.95,.55,1.55);
        actions[2].timeScale=T.MathUtils.clamp(velocity/4.2,.65,1.7);
      }
    }else if(actions.length===2){
      const gallop=moving*(.18+.82*running);
      actions[0].weight=1-gallop;
      actions[1].weight=gallop;
      actions[1].timeScale=actions[1].getClip().duration/.46666667*T.MathUtils.clamp(velocity/4.2,.65,1.7);
    }
    mixer.update(dt);
  };
}

function createStandingCharacter(asset,textures){
  const guide=new T.Group();
  const model=new T.ObjectLoader().parse(asset);
  const mesh=model.getObjectByProperty('isSkinnedMesh',true);
  const loader=new T.TextureLoader();
  const texture=name=>loader.load(textures[name]);
  mesh.material.dispose();
  mesh.material=new T.MeshStandardMaterial({
    map:texture('basecolor'),normalMap:texture('normal'),
    roughnessMap:texture('roughness'),metalnessMap:texture('metallic'),metalness:1
  });
  mesh.material.map.colorSpace=T.SRGBColorSpace;
  mesh.frustumCulled=false;
  model.updateMatrixWorld(true);

  const wrapper=new T.Group();
  wrapper.rotation.x=-Math.PI/2;
  wrapper.scale.setScalar(.021);
  wrapper.add(model);
  guide.add(wrapper);
  const clips=asset===abhayaAsset
    ? ['chiefIdle','chiefWalk','chiefRun']
    : asset===tissaAsset ? ['tissaIdle']
    : asset===sumittaAsset ? ['sumittaIdle'] : ['princeIdle'];
  const motion=storyAnimator(model,clips);
  guide.animate=(dt,speed=0)=>motion(dt,speed);
  guide.standInCouncil=(x,floorY,z,height)=>{
    guide.walking=false;
    motion(0,0,true);
    guide.position.set(0,0,0);
    guide.rotation.set(0,Math.atan2(-x,-z),0);
    guide.scale.setScalar(1);
    guide.updateMatrixWorld(true);

    // Measure the posed skin once, excluding the selection ring and rig helpers.
    const point=new T.Vector3();
    const bounds=new T.Box3();
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,point);
      bounds.expandByPoint(point.applyMatrix4(mesh.matrixWorld));
    }
    const scale=height/(bounds.max.y-bounds.min.y);
    guide.scale.setScalar(scale);
    guide.position.set(x,floorY-bounds.min.y*scale,z);
  };
  guide.dispose=()=>{
    mesh.geometry.dispose();
    mesh.skeleton.dispose();
    for(const value of Object.values(mesh.material))if(value?.isTexture)value.dispose();
    mesh.material.dispose();
  };
  return guide;
}
