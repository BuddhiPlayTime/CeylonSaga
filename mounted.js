function createMountedKing(){
  const group=new T.Group();
  const loader=new T.TextureLoader();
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
  const rider=rig(mahanagaAsset,mahanagaTextures,.023,['rideIdle','gallop']);
  const spine=mount.model.getObjectByName('spine_2');
  const pelvis=rider.model.getObjectByName('pelvis');
  const seat=new T.Vector3();
  const hips=new T.Vector3();
  // Store the saddle centre in spine coordinates so it follows every gait.
  group.updateMatrixWorld(true);
  const saddle=spine.worldToLocal(new T.Vector3(0,2.12,-.06));
  group.animate=(dt,speed)=>{
    mount.animate(dt,speed);
    rider.animate(dt,speed);
    seat.copy(saddle);
    spine.localToWorld(seat);
    pelvis.getWorldPosition(hips);
    group.worldToLocal(seat);
    group.worldToLocal(hips);
    rider.pivot.position.add(seat.sub(hips));
  };
  group.animate(0,0);
  group.dispose=()=>{
    mount.dispose();
    rider.dispose();
  };
  return group;
}
