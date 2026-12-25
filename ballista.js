requireGameOrigin();
const ballistaKind=9;
const ballistaMinimumRange=15;
const ballistaMaximumRange=23;
function createBallistaTower(){
  const base=new T.Group(),head=new T.Group();
  const foundation=texturedBuilding(ballistaParts.Foundation,'Foundation');
  foundation.scale.setScalar(.078);
  foundation.rotation.set(0,0,0);
  base.add(foundation);
  head.name='BallistaHead';
  head.position.y=74.32*foundation.scale.y;
  head.scale.setScalar(.049);
  const weaponTurn=new T.Group();
  weaponTurn.rotation.y=3*Math.PI/180;
  head.add(weaponTurn);
  base.add(head);
  for(const [name,asset] of Object.entries(ballistaParts)){
    if(name==='Foundation')continue;
    const part=texturedBuilding(asset,name);
    if(name==='Platform'){
      part.position.y=head.position.y;
      part.scale.copy(head.scale);
      base.add(part);
    }else{
      if(name.startsWith('Wheel_')){
        part.geometry.computeBoundingBox();
        part.geometry.boundingBox.getCenter(part.position);
        part.geometry.center();
      }
      weaponTurn.add(part);
    }
  }
  const bolt=makeBallistaBolt();
  bolt.name='LoadedBolt';
  bolt.rotation.x=Math.PI/2;
  bolt.scale.setScalar(1/.049);
  bolt.position.set(0,56,6);
  head.add(bolt);
  return base;
}
function makeBallistaBolt(){
  const shape=[[0,-1.1],[.105,-1.08],[.05,-.78],[.05,.68],[.155,.68],[0,1.12]];
  const geometry=new T.LatheGeometry(shape.map(([x,y])=>new T.Vector2(x,y)),8);
  return new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xffc452}));
}
function advanceBallista(tower,battle,enemies,dt){
  const model=tower.model;
  if(tower.builder||tower.razed||model.scale.y<.99)return;
  const head=model.getObjectByName('BallistaHead');
  const bolt=head.getObjectByName('LoadedBolt');
  const interval=.45;
  const states=battle.ballistas??=new Map();
  if(!states.has(tower))states.set(tower,{reload:0,aim:null});
  const state=states.get(tower);
  state.reload=Math.max(0,state.reload-dt);
  const t=1-state.reload/interval;
  const turn=(1-(1-t)**3)*Math.PI*2;
  head.getObjectByName('Wheel_1').rotation.x=turn;
  head.getObjectByName('Wheel_2').rotation.x=turn;
  bolt.visible=t>.62;
  bolt.position.z=6-12*(1-T.MathUtils.smoothstep(t,.62,1));
  const range=ballistaMaximumRange;
  const valid=u=>{
    if(!u||u.hp<=0)return false;
    const distance=Math.hypot(u.position.x-tower.x,u.position.z-tower.z);
    return distance>=ballistaMinimumRange&&distance<=range;
  };
  if(!valid(state.aim))state.aim=nearestHostile(tower,enemies.filter(valid),range);
  const target=state.aim;
  if(!target)return;
  const angle=Math.atan2(target.position.x-tower.x,target.position.z-tower.z)-model.rotation.y;
  const diff=angle-head.rotation.y;
  const error=Math.atan2(Math.sin(diff),Math.cos(diff));
  head.rotation.y+=T.MathUtils.clamp(error,-4.8*dt,4.8*dt);
  if(state.reload||Math.abs(error)>.075)return;
  const arrow=makeBallistaBolt();
  bolt.getWorldPosition(arrow.position);
  arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),target.position.clone().sub(arrow.position).normalize());
  scene.add(arrow);
  battle.shots.push({arrow,target,damage:tower.level===2?12:8});
  state.reload=interval;
  bolt.visible=false;
}
