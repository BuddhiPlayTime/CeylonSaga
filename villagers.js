requireGameOrigin();
// One short, world-anchored acknowledgement per player order.
function showMovePing(view,x,z,y=0){
  const node=document.getElementById('movePing');
  const point=new T.Vector3(x,y+.08,z);
  const start=performance.now();
  cancelAnimationFrame(showMovePing.frame);
  function draw(now){
    const t=Math.max(0,(now-start)/620);
    if(t>=1){node.hidden=true;return;}
    point.set(x,y+.08,z).project(view);
    node.hidden=false;
    node.style.left=(1+point.x)*innerWidth/2+'px';
    node.style.top=(1-point.y)*innerHeight/2+'px';
    node.style.opacity=.94*(1-T.MathUtils.smoothstep(t,.32,1));
    node.style.transform='translate(-50%,-50%) scale('+(1+.36*(1-t)**4)+')';
    showMovePing.frame=requestAnimationFrame(draw);
  }
  draw(start);
}
const mountedTroopSpeed=6.4;
function spawnVillager(x,z,soldier=false,archer=false,forestEnemy=false,horseman=false){
  const unit=new T.Group();
  unit.position.set(x,0,z);
  unit.route=[];
  unit.phase=0;
  unit.built=0;
  unit.job=null;
  unit.work=null;
  function part(geometry,tint,x,y,z){
    const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({color:tint}));
    mesh.position.set(x,y,z);
    unit.add(mesh);
    return mesh;
  }
  unit.soldier=soldier;unit.archer=archer;
  unit.forestEnemy=forestEnemy;
  unit.horseman=horseman;
  if(horseman){
    unit.bodyGroup=archer?createMountedRider('horseArcher'):createHorseman();
    unit.add(unit.bodyGroup);
  }else attachVillager(unit,soldier);
  const shadow=part(new T.CircleGeometry(.59,24),0x30311a,0,.015,0);
  shadow.rotation.x=-Math.PI/2;
  shadow.material.transparent=true;
  shadow.material.opacity=.45;
  function ring(radius,tint){
    const mesh=new T.Mesh(new T.RingGeometry(radius-.12,radius,40),new T.MeshBasicMaterial({color:tint}));
    mesh.rotation.x=-Math.PI/2;
    mesh.visible=false;
    return mesh;
  }
  unit.ring=ring(horseman?1.24:.94,0x9eff59);
  unit.ring.position.y=.06;
  unit.add(unit.ring);
  scene.add(unit);
  return unit;
}

const combatResponseRange=24;
let selection=[];
let lastUnitClick=null;
let pointerSequence=0;
window.addEventListener('pointerdown',()=>pointerSequence++,true);
function clickedUnits(event,unit,roster){
  const previous=lastUnitClick;
  lastUnitClick=null;
  if(!unit||unit.hp===0)return [];
  if(previous?.unit===unit&&previous.sequence+1===pointerSequence&&
      event.timeStamp-previous.time<=400&&
      Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<=10){
    const type=u=>u.horseman?(u.archer?'horseArcher':'horseman'):u.archer?'archer':u.soldier?'swordsman':'villager';
    return roster.filter(u=>u.hp!==0&&type(u)===type(unit));
  }
  lastUnitClick={unit,sequence:pointerSequence,time:event.timeStamp,x:event.clientX,y:event.clientY};
  return [unit];
}
function selectGroup(units,byType=false){
  if(!byType&&['watchtower','market','tradeOrder','barrack','train','oneTrained','build','house','wood','woodAssign','stone','stoneAssign'].includes(granaryTutorial)&&units.length>1&&units.every(unit=>!unit.soldier)){
    const builder=units.find(unit=>!unit.job&&!unit.work);
    if(builder)return selectVillager(builder);
  }
  if(units.length<2)return selectVillager(units[0]||null);
  selectVillager(null);
  selection=units;
  for(const unit of units){
    unit.ring.visible=true;
  }
  const panel=document.querySelector('#groupPanel');
  panel.hidden=false;
  panel.innerHTML=units.length+' units selected<p>Right-click to move available units</p>';
}
function selectVillager(unit){
  if(typeof selectFort==='function'&&selectedFort)selectFort(null);
  if(typeof stopFort==='function'&&fortMode)stopFort();
  selection=unit?[unit]:[];
  document.querySelector('#groupPanel').hidden=true;
  selectBuilding(null);
  selected=unit;
  document.querySelector('#practice').hidden=!unit?.soldier;
  document.querySelector('#build').classList.toggle('military',!!unit?.soldier);
  document.querySelector('#build').hidden=!unit;
  if(unit&&!unit.soldier)showBuildPortraits();
  if(unit){
    if(!unit.soldier&&document.querySelector('main.woodQuest,main.stoneQuest')){
      const camp=document.querySelector('[data-kind="'+tutorialWorkplace()+'"]');
      camp.parentElement.scrollTop=camp.offsetTop;
    }
    if(!unit.soldier&&document.querySelector('main.marketQuest')){
      const button=document.querySelector('[data-kind="7"]');
      button.parentElement.scrollTop=button.offsetTop;
    }
    if(!unit.soldier&&document.querySelector('main.barrackQuest')){
      const button=document.querySelector('[data-kind="6"]');
      button.parentElement.scrollTop=button.offsetTop;
    }
    if(!unit.soldier&&granaryTutorial==='watchtower'){
      const button=document.querySelector('[data-kind="2"]');
      button.parentElement.scrollTop=button.offsetTop;
    }
    if(!unit.soldier&&granaryTutorial==='house')document.querySelector('#build .choices').scrollTop=0;
    showPortrait();
    updatePanel();
  }
  updateStock();
  for(const v of allUnits()){
    v.ring.visible=v===unit;
  }
  dirty=true;
}

function pickVillager(e){
  let best=null,limit=Math.max(13,.96*innerHeight/span);
  for(const unit of allUnits()){
    const p=unit.position.clone();
    p.y+=unit.horseman?1.8:1;
    p.project(camera);
    const dy=Math.max(0,Math.abs(e.clientY-(1-p.y)*innerHeight/2)-(unit.horseman?.8*innerHeight/span:0));
    const distance=Math.hypot(e.clientX-(1+p.x)*innerWidth/2,dy);
    if(distance<limit){best=unit;limit=distance;}
  }
  return best;
}

function villageSlots(count,x=0,z=0){
  const slots=[];
  const radius=Math.ceil(Math.sqrt(count))+2;
  for(let a=-radius;a<=radius;a++)for(let b=-radius;b<=radius;b++)
    slots.push({x:x+a,z:z+b,d:a*a+b*b});
  return slots.sort((a,b)=>a.d-b.d);
}
function spacedFormationSlots(units,x=0,z=0){
  const candidates=villageSlots(units.length*4,x,z);
  const chosen=[];
  for(const unit of units){
    const gap=other=>unit.horseman||other.unit.horseman
      ?unit.horseman&&other.unit.horseman?1.6:1.3
      :1;
    const index=candidates.findIndex(slot=>chosen.every(other=>
      Math.hypot(slot.x-other.slot.x,slot.z-other.slot.z)>=gap(other)));
    const slot=candidates.splice(Math.max(0,index),1)[0];
    chosen.push({unit,slot});
  }
  return chosen.map(({slot})=>slot).concat(candidates);
}
function orderGroup(e){
  const units=selection.filter(u=>!u.job&&!u.work&&(!fallenPalace||u.soldier));
  if(!units.length)return;
  if(units.length===1)return orderMove(units[0],e);
  const x=Math.round(focus.x+(e.clientX-innerWidth/2)*span/innerHeight);
  const z=Math.round(focus.z+(e.clientY-innerHeight/2)*span/innerHeight/.8);
  const taken=new Set();
  const slots=spacedFormationSlots(units,x,z);
  const grids=new Map();
  const assigned=[];
  for(const unit of units){
    let path;
    for(const goal of slots){
      if(taken.has(goal.x+','+goal.z))continue;
      if(assigned.some(other=>Math.hypot(goal.x-other.x,goal.z-other.z)<
          (unit.horseman||other.unit.horseman?(unit.horseman&&other.unit.horseman?1.6:1.3):1)))continue;
      path=findRoute(unit,goal,null,null,null,grids);
      if(path)break;
    }
    if(!path)continue;
    taken.add(path[0].x+','+path[0].z);
    assigned.push({unit,x:path[0].x,z:path[0].z});
    assignRoute(unit,path);
    unit.unreachable=false;
  }
  if(assigned.length)showMovePing(camera,x,z);
}
function orderMove(unit,e){
  const x=Math.round(focus.x+(e.clientX-innerWidth/2)*span/innerHeight);
  const z=Math.round(focus.z+(e.clientY-innerHeight/2)*span/innerHeight/.8);
  routeTo(unit,{x,z});
  unit.unreachable=!unit.route.length;
  if(!unit.unreachable)showMovePing(camera,x,z);
}

// Search a one-unit grid. Ignore canopy overhangs, but avoid trunks and foundations.
function routeTo(unit,goal){
  const route=findRoute(unit,goal);
  assignRoute(unit,route||[]);
}
// Keep the current flank while a target is crowded. Repeated failed searches
// back off independently, so a blocked group does not retry on the same frame.
function commitCombatRoute(u,target,path,interval){
  const p=u.position,q=target.position||target;
  const prev=u.combatPlan;
  const same=prev&&prev.target===target&&(q.x-prev.tx)**2+(q.z-prev.tz)**2<1;
  const next=path?.at(-1);
  const dx=next?next.x-p.x:0,dz=next?next.z-p.z:0;
  const stalled=same&&(p.x-prev.x)**2+(p.z-prev.z)**2<1.5**2;
  const reverse=stalled&&prev.dx*dx+prev.dz*dz<-.1;
  const waiting=!next||(path.length===1&&dx*dx+dz*dz<.04);
  const retries=waiting||reverse?Math.min(4,(same?prev.retries:0)+1):0;
  // A reversal must survive one more search. Alternating proposals stay idle.
  const hold=waiting||reverse;
  u.combatPlan={target,x:p.x,z:p.z,tx:q.x,tz:q.z,dx,dz,retries};
  assignRoute(u,hold?[]:path,true);
  u.pursuing=target;
  u.repath=retries?Math.min(1.5,interval+.22*retries)+(u.id%9)*.013:interval;
  if(hold)u.desiredYaw=undefined;
}
function assignRoute(unit,route,combat=false){
  if(!combat)unit.combatPlan=null;
  unit.fortDelay=0;
  unit.route=route;
  dirty=true;
}
const villageWalkRadius=60;
function routeObstacles(radius,width,index,site,regrowing){
  const parent=new Int32Array(width*width).fill(-1);
  for(const s of stones){
    if(s.cleared)continue;
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)
      if(Math.hypot(i,j)<2.45)parent[index(s.x+i,s.z+j)]=-2;
  }
  for(const tree of trees){
    if((tree.cleared&&tree!==regrowing)||(site&&overlapsTree(tree,site)))continue;
    for(let x=Math.floor(tree.x);x<=Math.ceil(tree.x);x++)
      for(let z=Math.floor(tree.z);z<=Math.ceil(tree.z);z++)
        if(Math.abs(x)<=radius&&Math.abs(z)<=radius&&Math.hypot(x-tree.x,z-tree.z)<.92)
          parent[index(x,z)]=-2;
  }
  return parent;
}
function battleObstacles(unit){
  if(!unit.soldier||unit.position.y>0)return null;
  const enemies=siege?.active?(unit.invader?soldiers:siege.army):
    raid?.foes?.length?(unit.forestEnemy?soldiers:raid.foes):null;
  if(!enemies)return null;
  const allies=unit.invader?siege.army:unit.forestEnemy?raid.foes:soldiers;
  return enemies.filter(u=>u.hp!==0&&u.position.y===0).concat(
    allies.filter(u=>u!==unit&&u.hp!==0&&u.position.y===0&&!u.route.length&&(u.pursuing||u.breachSpot)));
}
function findRoute(unit,goal,site=null,accept=null,regrowing=null,grids=null,local=null){
  const radius=unit.raidVisitor?124:78,width=radius*2+1;
  const index=(x,z)=>(z+radius)*width+x+radius;
  // Share only within a single order or combat tick. Each search owns its visited cells.
  const key=radius+(site?':site':'')+(unit.planBreach?':breach':unit.forestEnemy||unit.invader?':enemy':'');
  let grid=grids?.get(key);
  if(!grid){
    grid={base:routeObstacles(radius,width,index,site,regrowing),open:grids&&new Int8Array(width*width)};
    grids?.set(key,grid);
  }
  const parent=grids?grid.base.slice():grid.base;
  // Dynamic occupancy is private to this search, never baked into shared terrain.
  const blockers=battleObstacles(unit.actor||unit);
  if(blockers)for(const {position:p} of blockers){
    for(let x=Math.ceil(p.x-1.25);x<=p.x+1.25;x++)
      for(let z=Math.ceil(p.z-1.25);z<=p.z+1.25;z++)
        if((x-p.x)**2+(z-p.z)**2<1.25**2)parent[index(x,z)]=-2;
  }
  const start=index(Math.round(unit.position.x),Math.round(unit.position.z));
  const cx=Math.round(unit.position.x),cz=Math.round(unit.position.z);
  let waiting=-1;
  const queue=[start];
  parent[start]=start;
  function open(x,z){
    if(Math.abs(x)>radius||Math.abs(z)>radius)return false;
    const i=index(x,z);
    if(parent[i]===-2)return false;
    if(grid.open?.[i])return grid.open[i]>0;
    const bridge=bridgePassage(x,z);
    if(bridge&&unit.wideCart&&villageBridges.some(b=>Math.abs(x-b.x)<=b.w+1&&Math.abs(z-b.z)<=2&&z!==b.z))return false;
    const clear=(bridge||((unit.raidVisitor||Math.max(Math.abs(x),Math.abs(z))<=villageWalkRadius)&&!touchesRiver(x,z,.45,.45)))&&(unit.planBreach||!wallBlocks(x,z,unit.forestEnemy||unit.invader))&&
      !placed.some(b=>!b.razed&&Math.abs(x-b.x)<(b.core??b.w)+.5&&Math.abs(z-b.z)<(b.core??b.d)+.5);
    if(grid.open)grid.open[i]=clear?1:-1;
    return clear;
  }
  if(goal&&!open(goal.x,goal.z))return;
  if(accept?.bounds){
    const {x,z,r}=accept.bounds;
    let found=false;
    for(let a=Math.ceil(x-r);a<=x+r&&!found;a++)
      for(let b=Math.ceil(z-r);b<=z+r;b++)
        if(open(a,b)&&accept(a,b)){found=true;break;}
    accept.noSlot=!found;
    if(!found){
      if(!local)return;
      accept=local.wait;
      local={radius:local.radius};
    }
  }
  let end=goal?index(goal.x,goal.z):-1;
  const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
  for(let head=0;head<queue.length&&(end<0||parent[end]<0);head++){
    const current=queue[head],x=current%width-radius,z=Math.floor(current/width)-radius;
    if(local?.wait&&waiting<0&&local.wait(x,z)&&open(x,z))waiting=current;
    if(!goal&&open(x,z)&&(accept?accept(x,z):
      Math.abs(x-site.x)<=(site.core??site.w)+1.5&&Math.abs(z-site.z)<=(site.core??site.d)+1.5)){
      end=current;
      break;
    }
    for(const [dx,dz] of dirs){
      if(local&&(Math.abs(x+dx-cx)>local.radius||Math.abs(z+dz-cz)>local.radius))continue;
      const next=index(x+dx,z+dz);
      if(parent[next]!==-1||!open(x+dx,z+dz))continue;
      if(current===start&&blockers){
        const p=unit.position;
        if(blockedBattleStep(unit,blockers,(p.x+x+dx)/2,(p.z+z+dz)/2))continue;
      }
      if(dx&&dz&&(!open(x+dx,z)||!open(x,z+dz)))continue;
      parent[next]=current;
      queue.push(next);
    }
  }
  if(end<0)end=waiting;
  if(end<0||parent[end]<0)return;
  const route=[];
  for(let n=end;n!==start;n=parent[n]){
    route.push({x:n%width-radius,z:Math.floor(n/width)-radius});
  }
  if(!route.length)route.push({x:end%width-radius,z:Math.floor(end/width)-radius});
  return route;
}

function blockedBattleStep(unit,blockers,x,z){
  const p=unit.position;
  return blockers.some(({position:q})=>{
    const next=(x-q.x)**2+(z-q.z)**2;
    return next<1.06**2&&next<(p.x-q.x)**2+(p.z-q.z)**2-1e-7;
  });
}
function turnUnit(unit,yaw,dt){
  const diff=yaw-unit.rotation.y;
  const angle=Math.atan2(Math.sin(diff),Math.cos(diff));
  const limit=(unit.horseman?6:9)*dt;
  unit.rotation.y+=T.MathUtils.clamp(angle*(1-Math.exp(-15*dt)),-limit,limit);
}
function advanceVillagers(dt,actors=allUnits()){
  let moving=false;
  for(const unit of actors){
    unit.speed=0;
    if(unit.fallSpeed!==undefined){
      unit.fallSpeed+=22*dt;
      unit.position.y=Math.max(0,unit.position.y-unit.fallSpeed*dt);
      if(!unit.position.y)delete unit.fallSpeed;
      continue;
    }
    if(unit.fortDelay>0){unit.fortDelay-=dt;continue;}
    if(!unit.route.length){
      unit.travelSpeed=0;
      if(unit.job){advanceBuild(unit,dt);moving=true;}
      else if(unit.work){advanceHarvest(unit,dt);moving=true;}
      continue;
    }
    moving=true;
    const startX=unit.position.x,startZ=unit.position.z;
    // Accelerate out of a standstill and slow down near the destination.
    const goal=unit.route[0];
    const remaining=Math.hypot(goal.x-startX,goal.z-startZ);
    unit.travelSpeed=unit.soldier
      ?Math.min(unit.horseman?mountedTroopSpeed:5,(unit.travelSpeed||0)+14*dt,Math.max(1,Math.sqrt(24*remaining)))
      :5;
    let budget=dt*unit.travelSpeed;
    const blockers=goal.y?null:battleObstacles(unit);
    unit.detourDelay=Math.max(0,(unit.detourDelay||0)-dt);
    while(budget>0&&unit.route.length){
      const target=unit.route.at(-1);
      const dx=target.x-unit.position.x,dz=target.z-unit.position.z;
      const dy=(target.y||0)-unit.position.y;
      const distance=Math.hypot(dx,dz,dy),step=Math.min(distance,budget);
      if(distance){
        if(blockers&&blockedBattleStep(unit,blockers,unit.position.x+step*dx/distance,unit.position.z+step*dz/distance)){
          if(!unit.detourDelay){
            unit.detourDelay=.24+(unit.id%7)*.018;
            // Combat AI chooses another open flank. Ground orders retain their destination.
            if(unit.pursuing){
              unit.repath=0;
              unit.desiredYaw=undefined;
            }
            else{
              const path=findRoute(unit,goal);
              if(path)assignRoute(unit,path);
            }
          }
          break;
        }

        unit.position.x+=dx*step/distance;
        unit.position.y+=dy*step/distance;
        unit.position.z+=dz*step/distance;
      }
      budget-=step;
      if(step===distance)unit.route.pop();
    }
    unit.speed=dt?Math.hypot(unit.position.x-startX,unit.position.z-startZ)/dt:0;
    if(unit.speed>.01){
      // Look ahead a few steps so crossing a grid corner doesn't flip the heading.
      const ahead=unit.route.at(-Math.min(3,unit.route.length))||unit.position;
      const dx=ahead.x-startX,dz=ahead.z-startZ;
      if(dx*dx+dz*dz>1e-6)unit.desiredYaw=Math.atan2(dx,dz);
    }

  }
  return moving;
}
for(const rig of [villagerAsset,soldierRig,forestEnemyRig,archerRig,abhayaAsset,horseAsset,mahanagaAsset,assaguththaAsset,cavalryAsset,horseArcherAsset,tissaAsset,sumittaAsset])for(const attr of Object.values(rig.geometries[0].data.attributes)){
  const raw=atob(attr.array),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  attr.array=new globalThis[attr.type](bytes.buffer);
}

function loadVillagerTexture(){
  const loader=new T.TextureLoader();
  const load=src=>loader.load(src,()=>{dirty=true;portraitView?.();});
  const map=load(villagerTextures.basecolor);
  map.colorSpace=T.SRGBColorSpace;
  const normalMap=load(villagerTextures.normal);
  // The supplied RM image packs roughness in green and metallic in blue.
  const rm=load(villagerTextures.rm);
  const material=new T.MeshStandardMaterial({
    map,normalMap,roughnessMap:rm,metalnessMap:rm,roughness:1,metalness:1
  });
  return material;
}
let knightMaterial,weapon,archerMaterial,bowModel,forestEnemyMaterial;
function attachVillager(unit,soldier=false){
  const model=new T.ObjectLoader().parse(unit.forestEnemy?forestEnemyRig:unit.archer?archerRig:soldier?soldierRig:villagerAsset);
  model.updateMatrixWorld(true);
  const mesh=model.getObjectByProperty('isSkinnedMesh',true);
  mesh.material.dispose();
  mesh.material=unit.forestEnemy?(forestEnemyMaterial??=importedMesh(forestEnemyAsset,true)):
    unit.archer?(archerMaterial??=importedMesh(archerAsset,true)):soldier?(knightMaterial??=importedMesh(swordsmanAsset,true)):villagerMaterial;
  mesh.frustumCulled=false;
  const wrapper=new T.Group();
  unit.bodyGroup=wrapper;
  wrapper.rotation.x=-Math.PI/2;
  wrapper.scale.setScalar(soldier?.0235:.022);
  wrapper.add(model);
  unit.add(wrapper);
  unit.hand=model.getObjectByName('hand_r');
  if(soldier){
    if(unit.archer){
      bowModel??=new T.Mesh(new T.BufferGeometryLoader().parse(bowGeometryData),new T.MeshStandardMaterial({color:0xb57432,roughness:.64}));
      const bow=bowModel.clone();
      // Local X runs along the limbs, +Z points from the grip to the string.
      bow.rotation.set(2.31,0,.44,'ZXY');
      const grip=new T.Vector3(0,0,-2.8).applyQuaternion(bow.quaternion);
      bow.position.set(.1,5.55,-1.75).sub(grip);
      const alignment=new T.Quaternion().fromArray(unit.forestEnemy?forestMotionData.bow:archerGrip);
      bow.applyQuaternion(alignment);
      bow.position.applyQuaternion(alignment);
      model.getObjectByName('hand_l').add(bow);
    }else{
    weapon??=importedMesh(swordAsset);
    const blade=weapon.clone();
    blade.scale.setScalar(1/.0235);
    // The FBX tip is at Y=0. Center the grip between the curled fingers.
    const axis=new T.Vector3(1,.12,.24).normalize();
    blade.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),axis);
    blade.position.set(-.85,4.6,1.8).addScaledVector(axis,.875/.0235);
    const alignment=new T.Quaternion().fromArray(unit.forestEnemy?forestMotionData.sword:soldierGrip);
    blade.applyQuaternion(alignment);
    blade.position.applyQuaternion(alignment);
    unit.hand.add(blade);
    }
  }
  unit.mixer=new T.AnimationMixer(model);
}

let portraitView;
function showPortrait(military=!!selected?.soldier){
  if(!portraitView){
    const canvas=document.querySelector('#portrait');
    const view=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
    const stage=new T.Scene();
    const camera=new T.PerspectiveCamera(27,220/240,.01,10);
    camera.position.set(.42,1.81,1.95);
    camera.lookAt(0,1.76,0);
    const bust=new T.Group();
    attachVillager(bust);
    const soldierPortrait=new T.Group();
    attachVillager(soldierPortrait,true);
    const archerPortrait=new T.Group();
    archerPortrait.archer=true;
    attachVillager(archerPortrait,true);
    bust.add(soldierPortrait,archerPortrait);
    const light=new T.DirectionalLight(0xffe2bb,2.5);
    light.position.set(-2,3,4);
    stage.add(bust,light,new T.HemisphereLight(0xfffaff,0xe8d1b8,1.8));
    // Keep both military portraits in the models' neutral rest pose.
    const militaryCamera=camera.clone();
    militaryCamera.position.set(.42,1.94,2.15);
    militaryCamera.lookAt(0,1.89,0);
    let cavalryPortrait,mountedArcherPortrait;
    // Keep the nearer horse's head from dominating the rider's close-up.
    const cavalryCamera=new T.OrthographicCamera(-.66,.66,.72,-.72,.1,15);
    cavalryCamera.position.set(2.55,3.93,6.1);
    cavalryCamera.lookAt(0,2.70,.34);
    portraitView=(military=!!selected?.soldier)=>{
      const kind=selectedBuilding?.kind;
      const mounted=kind===stableKind||selected?.horseman;
      const portraits=document.querySelectorAll('#expeditionParty:not([hidden]) .partyPortrait');
      if((mounted||portraits.length)&&!cavalryPortrait){
        const manager=new T.LoadingManager();
        manager.onLoad=()=>portraitView();
        cavalryPortrait=createHorseman(manager);
        mountedArcherPortrait=createMountedRider('horseArcher',manager);
        stage.add(cavalryPortrait,mountedArcherPortrait);
      }
      if(portraits.length){
        // Use the training cameras and restore the current selection below.
        const actors=[soldierPortrait,archerPortrait,cavalryPortrait,mountedArcherPortrait];
        bust.children[0].visible=false;
        portraits.forEach((dest,i)=>{
          bust.visible=i<2;
          actors.forEach((actor,j)=>actor.visible=j===i);
          view.render(stage,i<2?militaryCamera:cavalryCamera);
          const ctx=dest.getContext('2d');
          ctx.clearRect(0,0,dest.width,dest.height);
          ctx.drawImage(canvas,0,0,dest.width,dest.height);
        });
      }
      bust.visible=!mounted;
      if(cavalryPortrait){
        cavalryPortrait.visible=!!mounted&&!selected?.archer;
        mountedArcherPortrait.visible=!!mounted&&!!selected?.archer;
      }
      if(mounted){
        view.render(stage,cavalryCamera);
        if(kind===stableKind){
          const dest=document.getElementById('horsemanTrainingPortrait'),ctx=dest.getContext('2d');
          ctx.clearRect(0,0,dest.width,dest.height);
          ctx.drawImage(canvas,0,0,dest.width,dest.height);
          cavalryPortrait.visible=false;
          mountedArcherPortrait.visible=true;
          view.render(stage,cavalryCamera);
          const archerCanvas=document.getElementById('horseArcherPortrait');
          archerCanvas.getContext('2d').clearRect(0,0,88,96);
          archerCanvas.getContext('2d').drawImage(canvas,0,0,88,96);
        }
        return;
      }
      if(kind===barrackKind||kind===palaceKind){
        const portraits=kind===palaceKind
          ? [['villagerHiringPortrait',bust.children[0]]]
          : [['swordsmanTrainingPortrait',soldierPortrait],['archerTrainingPortrait',archerPortrait]];
        for(const [id,actor] of portraits){
          bust.children[0].visible=actor===bust.children[0];
          soldierPortrait.visible=actor===soldierPortrait;
          archerPortrait.visible=actor===archerPortrait;
          view.render(stage,kind===palaceKind?camera:militaryCamera);
          const dest=document.getElementById(id),ctx=dest.getContext('2d');
          ctx.clearRect(0,0,dest.width,dest.height);
          ctx.drawImage(canvas,0,0,dest.width,dest.height);
        }
      }
      bust.children[0].visible=!military;
      soldierPortrait.visible=military&&!selected?.archer;
      archerPortrait.visible=military&&!!selected?.archer;
      view.render(stage,military?militaryCamera:camera);
    };
  }
  portraitView(military);
}

const killUnitButton=document.querySelector('#killUnit');
function removalBlock(unit){
  if(unit.soldier)return '';
  if(villagers.length<=1)return 'Keep at least one villager';
  if(unit.job)return 'Wait for construction to finish';
  if(unit.work?.carrying)return 'Wait for delivery to finish';
  if(villagers[palaceRepair?.index]===unit)return 'Wait for palace repairs to finish';
  return '';
}
killUnitButton.onclick=()=>{
  const unit=selected;
  if(scouting||!unit||selection.length!==1||removalBlock(unit))return;
  const roster=unit.soldier?soldiers:villagers;
  const index=roster.indexOf(unit);
  if(index<0||!window.confirm('Permanently kill '+document.querySelector('#unitName').textContent+'? This cannot be undone.'))return;
  choose(null);
  selectVillager(null);
  if(unit.work)releaseWorker(unit);
  if(!unit.soldier&&palaceRepair&&index<palaceRepair.index)palaceRepair.index--;
  unit.hp=0;
  if(unit.soldier)fallTroop(unit,u=>{
    scene.remove(u);
    if(u.horseman)u.bodyGroup.dispose();
    else u.traverse(m=>m.skeleton?.dispose());
  });
  else scene.remove(unit);
  roster.splice(index,1);
  renderer.shadowMap.needsUpdate=dirty=true;
  updateStock();
  saveGame();
};

function updatePanel(){
  const reason=removalBlock(selected);
  killUnitButton.hidden=scouting||!(selected.soldier?soldiers:villagers).includes(selected);
  killUnitButton.disabled=!!reason;
  killUnitButton.title=reason||'Kill selected unit';
  const {job,route,built}=selected;
  const percent=job?Math.floor(job.elapsed/job.duration*100):0;
  const status=job?.planting?'Planting paddy '+job.planting+'/4':job?(route.length?'Going to site':'Building '+job.name+' '+percent+'%'):route.length?'Moving':'Idle';
  document.querySelector('#unitName').textContent=selected.soldier?(selected.horseman?(selected.archer?'Horse Archer ':'Horseman '):selected.archer?'Archer ':'Swordsman ')+(soldiers.indexOf(selected)+1):'Villager '+(villagers.indexOf(selected)+1);
  document.querySelector('#unitSpeed').textContent=selected.horseman?mountedTroopSpeed+' units/s':'5 units/s';
  document.querySelector('#activity').textContent=selected.work?.state||status;
  if(fallenPalace&&!selected.soldier)document.querySelector('#activity').textContent=
    villagers[palaceRepair?.index]===selected?repairStatus():'Work suspended';
  document.querySelector('#built').textContent=built;
  const progress=document.querySelector('#progress');
  progress.hidden=!job;
  progress.value=job?.planting?(job.planting-1)*25+percent/4:percent;
}

function advanceBuild(unit,dt){
  if(unit.job.fortQueue)return advanceFortBuild(unit,unit.job,dt);
  const job=unit.job;
  if(job.planting){
    if(!plantPaddy(unit,job,dt))return;
  }else{
  job.elapsed+=dt;
  unit.desiredYaw=Math.atan2(job.site.x-unit.position.x,job.site.z-unit.position.z);
  job.model.scale.y=.06+.94*Math.min(1,job.elapsed/job.duration);
  job.site.health=Math.max(1,Math.floor(maxHealth[job.site.kind]*Math.min(1,job.elapsed/job.duration)));
  if(job.elapsed<job.duration)return;
  if(job.site.resource==='Food'){
    beginPlanting(unit,job);
    return;
  }
  }
  unit.built++;
  job.site.builder=null;
  unit.job=null;
  if(job.site.kind===marketKind&&['market','tradeOrder'].includes(granaryTutorial)){
    updateMarketQuest();
    saveGame();
  }
  if(job.site.kind===2)finishTowerQuest();
  if(job.site.kind===0)updateHouseQuest();
  if(job.site.kind===barrackKind&&['barrack','train','oneTrained'].includes(granaryTutorial)){
    updateArmyQuest();
    saveGame();
  }
  if(job.site.kind===tutorialWorkplace())finishGranaryTutorial();
  renderer.shadowMap.needsUpdate=true;
  updateStock();
  dirty=true;
}

function importedMesh(asset,materialOnly=false){
  const group=new T.Group();
  const loader=new T.TextureLoader();
  const load=src=>loader.load(src,()=>{dirty=true;if(materialOnly)portraitView?.();});
  const map=load(asset.color);
  map.colorSpace=T.SRGBColorSpace;
  const normalMap=load(asset.normal);
  const roughnessMap=load(asset.rough||asset.rm);
  const metalnessMap=asset.metal?load(asset.metal):roughnessMap;
  const material=new T.MeshStandardMaterial({map,normalMap,roughnessMap,metalnessMap,roughness:1,metalness:1,side:T.DoubleSide});
  if(materialOnly)return material;
  for(const attrs of asset.meshes){
    const geometry=new T.BufferGeometry();
    for(const [name,data] of Object.entries(attrs)){
      const raw=atob(data),bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(bytes.buffer),name==='uv'?2:3));
    }
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=true;
    group.add(mesh);
  }
  return group;
}
function spawnSoldier(x,z,role={}){
  const mounted=role.horseman===true;
  return spawnVillager(x,z,true,role.archer===true,false,mounted);
}
function spawnForestEnemy(x,z,ranger=false){
  const enemy=spawnVillager(x,z,true,ranger,true);
  animateUnit(enemy,0);
  return enemy;
}

const archerMotions=Object.fromEntries(Object.entries(archerMotionData).map(([k,v])=>[k,THREE.AnimationClip.parse(v)]));
const motions=Object.fromEntries(Object.entries(motionData).map(([name,data])=>[name,THREE.AnimationClip.parse(data)]));
const forestClips={};
function forestMotions(unit){
  const role=unit.archer?'ranger':'knight';
  if(forestClips[role])return forestClips[role];
  const model=unit.mixer.getRoot();
  const floats=data=>new Float32Array(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
  const clips={};
  for(const [name,data] of Object.entries(forestMotionData[role])){
    const tracks=data.tracks.filter(t=>model.getObjectByName(t.name.split('.')[0])).map(t=>
      ({...t,times:floats(t.times),values:floats(t.values)}));
    clips[name]=T.AnimationClip.parse({...data,tracks});
  }
  return forestClips[role]=clips;
}
function reviveTroop(unit){
  if(!unit.deathPlayback)return;
  unit.deathPlayback.reset();
  unit.deathPlayback=null;
  unit.motion=unit.action=null;
  unit.visible=true;
}
function fallTroop(unit,finish){
  if(unit.deathPlayback)return;
  unit.attack=null;
  unit.ring.visible=false;
  if(unit.route)unit.route.length=0;
  const mounted=unit.horseman?unit.bodyGroup:unit;
  let playback;
  if(mounted.beginDeath)playback=mounted.beginDeath();
  else{
    const clip=(unit.archer?archerMotions:motions).die;
    unit.mixer.stopAllAction();
    const action=unit.mixer.clipAction(clip).reset().setLoop(T.LoopOnce,1);
    action.clampWhenFinished=true;
    action.play();
    playback={
      update(dt){unit.mixer.update(dt);return action.time>=clip.duration;},
      reset(){action.stop();}
    };
  }
  unit.deathPlayback=playback;
  let last=performance.now();
  function tick(now){
    if(unit.deathPlayback!==playback||!unit.parent)return;
    const done=playback.update(Math.max(0,now-last)/1000);
    last=now;
    dirty=true;
    if(done){
      unit.visible=false;
      finish?.(unit);
    }else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
function fallForestEnemy(unit,finish){
  if(unit.motion==='die')return;
  unit.mixer.stopAllAction();
  unit.motion='die';
  unit.ring.visible=false;
  const clip=forestMotions(unit).die;
  unit.action=unit.mixer.clipAction(clip).reset().setLoop(T.LoopOnce,1);
  unit.action.clampWhenFinished=true;
  unit.action.play();
  let last=performance.now();
  function tick(now){
    if(unit.motion!=='die')return;
    unit.mixer.update(Math.max(0,now-last)/1000);
    last=now;
    dirty=true;
    if(unit.action.time>=clip.duration)finish(unit);
    else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
document.querySelector('#practice').onclick=()=>{
  if(selected?.soldier&&!selected.route.length&&!selected.attack){
    selected.attack='attack1';
  }
};
// Sample actual travel so shortened battle ticks, formation pace and stairs
// change the stride without changing movement or combat timing.
function strideSpeed(unit,dt){
  const p=unit.position;
  const distance=unit.lastStridePoint?.distanceTo(p);
  if(!unit.lastStridePoint)unit.lastStridePoint=p.clone();
  else unit.lastStridePoint.copy(p);
  const pace=unit.shopper?unit.pace:unit.speed;
  const measured=dt>0&&distance!==undefined?distance/dt:pace;
  const speed=measured<=10?measured:pace;
  const target=unit.route.length?speed||0:0;
  unit.gaitSpeed=target?T.MathUtils.damp(unit.gaitSpeed??target,target,18,dt):0;
  return unit.gaitSpeed;
}
function animateUnit(unit,dt){
  if(unit.deathPlayback)return;
  if(Number.isFinite(unit.desiredYaw))turnUnit(unit,unit.desiredYaw,dt);
  const speed=strideSpeed(unit,dt);
  if(unit.horseman){
    if(unit.route.length&&unit.attack){
      unit.bodyGroup.cancelSwing();
      unit.attack=null;
    }else if(unit.attack==='attack1'){
      unit.bodyGroup.swing();
      unit.attack='swing';
      unit.swingTime=.82;
    }else if(unit.attack==='swing'&&(unit.swingTime-=dt)<=0)unit.attack=null;
    unit.bodyGroup.animate(dt,speed);
    return;
  }
  const clips=unit.forestEnemy?forestMotions(unit):unit.archer?archerMotions:motions;
  const work=unit.work;
  let name=unit.soldier?'idle':null;
  if(!unit.soldier&&typeof fallenPalace!=='undefined'&&fallenPalace){
    if(villagers[palaceRepair?.index]===unit)name=palaceRepair.route.length?(speed>3?'jog':'walk'):'saw';
  }else if(unit.route.length){
    unit.attack=null;
    const fast=unit.motion==='run'||unit.motion==='jog'||unit.motion==='sprint';
    const jog=speed>(fast?2.8:3.15);
    name=unit.soldier?(jog?'run':'march'):(jog?'jog':'walk');
    if(unit.forestEnemy&&!unit.archer&&speed>=(unit.motion==='sprint'?4.5:4.8))name='sprint';
  }else if(unit.attack)name=unit.attack;
  else if(unit.job)name=unit.job.planting?'harvest':'saw';
  else if(work&&(work.state==='Harvesting rice'||work.state==='Planting rice'||work.state==='Filling bucket'||work.state==='Watering rice'))name='harvest';
  else if(work?.state==='Chopping'||work?.state==='Mining')name='chop';
  if(unit.motion!==name){
    if(!name){
      unit.action?.fadeOut(.14);
      unit.action=null;
      unit.motion=null;
      unit.mixer.update(dt);
      return;
    }
    const next=unit.mixer.clipAction(clips[name]);
    unit.action?.fadeOut(.14);
    next.reset().fadeIn(.14).play();
    if(unit.attack){
      next.setLoop(T.LoopOnce,1);
      next.clampWhenFinished=true;
    }
    unit.motion=name;
    unit.action=next;
  }
  if(unit.action&&unit.route.length&&!unit.attack){
    const base=unit.shopper?1.2:name==='walk'||name==='march'?1.95:
      name==='jog'?3.55:name==='sprint'?4.05:unit.forestEnemy&&!unit.archer?3.15:3.85;
    unit.action.timeScale=T.MathUtils.clamp(speed/base,0,1.65);
  }
  unit.mixer.update(dt);
  if(unit.attack&&unit.action.time>=clips[name].duration)
    unit.attack=name==='attack1'?'attack2':null;
}

