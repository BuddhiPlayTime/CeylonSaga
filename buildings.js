requireGameOrigin();
let selectedBuilding=null,outline=null,attackRangeMarker=null;
const maxHealth=[500,700,1000,600,800,2500,1200,900,1200,1100];
let buildingRenderer;
function drawBuildingPortrait(site,retries=10,thumbnail=null,customModel=null){
  if(!thumbnail&&selectedBuilding!==site)return;
  const model=(customModel||buildingModel(site.kind,site.level)).clone();
  model.visible=true;
  model.position.set(0,0,0);
  model.rotation.set(0,0,0);
  const canvas=thumbnail||document.querySelector('#buildingPortrait');
  buildingRenderer??=new T.WebGLRenderer({alpha:true,antialias:true});
  buildingRenderer.setSize(canvas.width,canvas.height,false);
  const stage=new T.Scene();
  const sun=new T.DirectionalLight(0xffe5bb,2.6);
  sun.position.set(-4,7,5);
  stage.add(model,sun,new T.HemisphereLight(0xfffaff,0xe5c697,1.65));
  const center=new T.Box3().setFromObject(model).getCenter(new T.Vector3());
  const view=new T.OrthographicCamera(-1,1,1,-1,.1,80);
  view.position.copy(center).add(new T.Vector3(10,9,22));
  view.lookAt(center);
  view.updateMatrixWorld();
  const bounds=new T.Box3();
  let waiting=false;
  model.traverse(m=>{
    if(!m.isMesh)return;
    if(m.material.map&&!m.material.map.image)waiting=true;
    const matrix=new T.Matrix4().multiplyMatrices(view.matrixWorldInverse,m.matrixWorld);
    const points=m.geometry.attributes.position,p=new T.Vector3();
    for(let i=0;i<points.count;i++)bounds.expandByPoint(p.fromBufferAttribute(points,i).applyMatrix4(matrix));
  });
  const size=bounds.getSize(new T.Vector3()),mid=bounds.getCenter(new T.Vector3());
  const ratio=canvas.width/canvas.height,h=Math.max(size.x/ratio,size.y)*.56;
  Object.assign(view,{left:mid.x-h*ratio,right:mid.x+h*ratio,top:mid.y+h,bottom:mid.y-h});
  view.updateProjectionMatrix();
  buildingRenderer.render(stage,view);
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(buildingRenderer.domElement,0,0);
  if(waiting&&retries)setTimeout(()=>drawBuildingPortrait(site,retries-1,thumbnail,customModel),300);
}
function showBuildPortraits(){
  showFortPortraits();
  for(const button of buttons){
    if(button.querySelector('canvas'))continue;
    const portrait=document.createElement('canvas');
    portrait.width=176;
    portrait.height=112;
    portrait.setAttribute('aria-hidden','true');
    button.prepend(portrait);
    drawBuildingPortrait({kind:Number(button.dataset.kind)},10,portrait);
  }
}
const buildingPanel=document.querySelector('#buildingPanel');
const crew=document.querySelector('#crew');
document.querySelector('#closeBuilding').onclick=()=>selectBuilding(null);

function pickBuilding(e){
  const ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera);
  const hit=ray.intersectObjects(placed.map(site=>site.model),true)[0];
  if(hit){
    let part=hit.object;
    while(part){
      const site=placed.find(site=>site.model===part);
      if(site)return site;
      part=part.parent;
    }
  }
  const point=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
  return placed.find(b=>Math.abs(point.x-b.x)<=b.w&&Math.abs(point.z-b.z)<=b.d);
}

function selectBuilding(site){
  if(relocating)choose(null);
  selectedBuilding=site;
  document.querySelector('#demolish').hidden=!site||site.kind===palaceKind;
  marketPanel.hidden=true;
  trainingMessage='';
  armyCommands.hidden=true;
  armyStatus.textContent='';
  palaceCommands.hidden=site?.kind!==palaceKind;
  hireStatus.textContent='';
  buildingPanel.hidden=!site;
  dirty=true;
  if(outline)outline.visible=false;
  if(attackRangeMarker)attackRangeMarker.visible=false;
  if(!site)return;
  drawBuildingPortrait(site);
  if([stableKind,barrackKind,palaceKind].includes(site.kind))showPortrait(site.kind!==palaceKind);
  if(!outline){
    outline=new T.Group();
    const gold=new T.MeshBasicMaterial({color:0xffdc72});
    for(const side of [-1,1]){
      for(const edge of [0,1]){
        const strip=new T.Mesh(new T.BoxGeometry(edge ? .025 : 2,.035,edge ? 2 : .025),gold);
        strip.position.set(edge?side:0,.12,edge?0:side);
        outline.add(strip);
      }
    }
    scene.add(outline);
  }
  outline.visible=true;
  outline.position.set(site.x,0,site.z);
  outline.scale.set(site.w+.18,1,site.d+.18);
  if((site.kind===2||site.kind===ballistaKind)&&!site.builder){
    const radius=site.kind===ballistaKind?ballistaMaximumRange:site.level===2?18:14;
    if(!attackRangeMarker){
      attackRangeMarker=new T.Group();
      scene.add(attackRangeMarker);
    }
    for(const part of attackRangeMarker.children)part.geometry.dispose();
    attackRangeMarker.clear();
    const inner=site.kind===ballistaKind?ballistaMinimumRange/radius:0;
    const fill=new T.Mesh(new T.RingGeometry(inner,1,96),new T.MeshBasicMaterial({color:0xffd276,transparent:true,opacity:.09,depthWrite:false,side:T.DoubleSide}));
    const border=new T.Mesh(new T.RingGeometry(.992,1,96),new T.MeshBasicMaterial({color:0xffd276,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}));
    fill.rotation.x=border.rotation.x=-Math.PI/2;
    border.position.y=.012;
    attackRangeMarker.add(fill,border);
    if(inner){
      const nearBorder=new T.Mesh(new T.RingGeometry(inner,inner+.008,96),border.material);
      nearBorder.rotation.x=-Math.PI/2;
      nearBorder.position.y=.012;
      attackRangeMarker.add(nearBorder);
    }
    attackRangeMarker.position.set(site.x,.13,site.z);
    attackRangeMarker.scale.set(radius,1,radius);
    attackRangeMarker.visible=true;
  }
  document.querySelector('#buildingName').textContent=site.name+' · Lv. '+site.level;
  crew.replaceChildren();
  updateBuildingPanel();
}

const dustBursts=[];
const dustGeometry=new THREE.IcosahedronGeometry(1,0);
function demolitionDust(site){
  const group=new T.Group();
  group.position.set(site.x,0,site.z);
  const material=new T.MeshLambertMaterial({color:0xd9b589,transparent:true,depthWrite:false,flatShading:true});
  for(let i=0;i<18;i++){
    const angle=(i+Math.random())*Math.PI/9;
    const puff=new T.Mesh(dustGeometry,material);
    puff.position.set(Math.cos(angle)*site.w*.7,.3,Math.sin(angle)*site.d*.7);
    puff.userData.velocity=new T.Vector3(Math.cos(angle)*2,1+Math.random()*2,Math.sin(angle)*2);
    puff.rotation.set(Math.random()*3,angle,0);
    puff.scale.setScalar(.55+Math.random()*.55);
    group.add(puff);
  }
  scene.add(group);
  dustBursts.push({group,material,age:0});
}
function advanceDemolitionDust(dt){
  for(let i=dustBursts.length-1;i>=0;i--){
    const burst=dustBursts[i];
    burst.age+=dt;
    if(burst.age>=1.4){
      scene.remove(burst.group);
      burst.material.dispose();
      dustBursts.splice(i,1);
      continue;
    }
    burst.material.opacity=.85*(1-burst.age/1.4);
    for(const puff of burst.group.children){
      puff.position.addScaledVector(puff.userData.velocity,dt);
      puff.scale.addScalar(dt*.8);
    }
  }
}
document.querySelector('#demolish').onclick=()=>{
  const site=selectedBuilding;
  if(scouting||!site||site.kind===palaceKind||!placed.includes(site))return;
  const refund=Object.entries(buildings[site.kind].cost).map(([resource,cost])=>[resource,Math.floor(cost*.8)]);
  const amounts=refund.map(([resource,n])=>n+' '+resource).join(', ');
  if(!window.confirm('Demolish '+site.name+' and recover '+amounts+'?'))return;
  selectBuilding(null);
  for(const unit of villagers){
    if(unit.work?.camp===site){
      if(unit.work.carrying)depositHarvest(site);
      unit.work.carrying=false;
      if(unit.cargo)unit.cargo.visible=false;
      releaseWorker(unit);
    }
    if(unit.job?.site===site){
      unit.job=null;
      assignRoute(unit,[]);
    }
  }
  scene.remove(site.model);
  for(const field of site.fields||[]){
    const bed=field.crop.parent;
    scene.remove(bed);
    bed.traverse(m=>{if(m.isInstancedMesh){m.dispose();m.material.dispose();}});
  }
  placed.splice(placed.indexOf(site),1);
  paintFoundation(null);
  for(const remaining of placed)paintFoundation(remaining);
  for(const [resource,n] of refund)supplies[resource]+=n;
  demolitionDust(site);
  if(site.kind===marketKind)updateMarketQuest();
  if(site.kind===barrackKind)updateArmyQuest();
  if(site.kind===tutorialWorkplace())finishGranaryTutorial();
  updateStock();
  renderer.shadowMap.needsUpdate=true;
  dirty=true;
  saveGame();
};

function free(unit){
  return !unit.job&&!unit.work&&!unit.route.length;
}
const upgradeSite=document.querySelector('#upgradeSite');
const levelBenefits=['8 population','15 Food per delivery','18 m range · 20 damage','15 Wood per delivery','15 Stone per delivery','','Unlock archers','50% more gold on new orders','Unlock horse archers'];
function buildingHealth(site){return Math.round(maxHealth[site.kind]*(site.kind!==palaceKind&&site.level===2?1.5:1));}
function renderUpgrade(button,kind,price,locked){
  const entries=Object.entries(price);
  const state=kind+'-'+locked+'-'+entries.map(([k,n])=>Number(supplies[k]<n)).join('');
  if(button.dataset.state===state)return;
  button.dataset.state=state;
  const benefit=kind===palaceKind?'4 houses and 2 of each production building and watchtower. Barrack and Marketplace stay at 1.':'+50% maximum health'+(levelBenefits[kind]?' · '+levelBenefits[kind]:'');
  const cost=entries.map(([k,n])=>n+' '+k).join(' · ');
  button.title=benefit+' — '+cost;
  button.setAttribute('aria-label',(locked?'Requires Palace level 2':'Upgrade to level 2')+'. '+button.title);
  const badge=locked?'<path d="M12 19v-5a8 8 0 0 1 16 0v5" fill="none" stroke="currentColor" stroke-width="4"/><rect x="8" y="18" width="24" height="17" rx="3"/><path d="M20 24v5" stroke="#263222" stroke-width="4"/>':'<path d="M5 17 20 4l15 13v7L20 12 5 24Z"/><path d="M5 29 20 16l15 13v7L20 24 5 36Z" fill="#d59838"/>';
  const icons=entries.map(([k,n])=>'<span class="'+(supplies[k]<n?'short':'')+'"><svg aria-hidden="true" viewBox="0 0 40 40" stroke="#251e16" stroke-width="1.4" stroke-linejoin="round">'+resourceIcons[k]+'</svg>'+n+'</span>').join('');
  button.innerHTML='<svg class="upgradeBadge" viewBox="0 0 40 40" fill="currentColor" aria-hidden="true">'+badge+'</svg><span class="upgradeLabel">'+(locked?'Requires Palace':'Upgrade')+' <b>Lv. 2</b></span><span class="upgradePrice">'+icons+'</span>';
}
function canImprove(site){
  return site&&site.kind!==palaceKind&&site.level<(buildings[site.kind].maxLevel??2)&&!scouting&&!relocating&&!site.builder&&site.level===1&&
    placed.some(b=>b.kind===palaceKind&&b.level>=2)&&affordable(site.kind);
}
upgradeSite.onclick=()=>{
  const site=selectedBuilding;
  if(!canImprove(site))return;
  for(const [resource,amount] of Object.entries(costs[site.kind]))supplies[resource]-=amount;
  site.level=2;
  earnXP('upgrade');
  const upgraded=buildingModel(site.kind,site.level);
  if(upgraded!==models[site.kind]){
    site.model.clear().add(upgraded.children[0].clone());
    dirty=true;
  }
  site.health+=buildingHealth(site)-maxHealth[site.kind];
  updateStock();
  selectBuilding(site);
  saveGame();
};
function updateBuildingPanel(){
  const site=selectedBuilding;
  if(relocating)return;
  const info=document.querySelector('#buildingInfo');
  const job=site.builder?.job;
  const bar=document.querySelector('#buildingHealth');
  bar.max=buildingHealth(site);
  upgradePalace.hidden=site.kind!==palaceKind||!!job||site.level>=2;
  upgradeSite.hidden=site.kind===palaceKind||!!job||site.level!==1||site.level>=(buildings[site.kind].maxLevel??2);
  if(!upgradeSite.hidden){
    const locked=!placed.some(b=>b.kind===palaceKind&&b.level>=2);
    renderUpgrade(upgradeSite,site.kind,costs[site.kind],locked);
    upgradeSite.disabled=!canImprove(site);
  }
  bar.value=site.health;
  document.querySelector('#buildingHP').textContent=site.health+' / '+bar.max;
  repairButton.hidden=!fallenPalace||site!==fallenPalace;
  if(fallenPalace){
    info.textContent=site===fallenPalace?repairStatus():'Paused until the Royal Palace is repaired';
    repairButton.disabled=!!palaceRepair;
    return;
  }
  crew.hidden=!!job;
  if(job){
    if(job.planting){
      info.textContent='Villager '+(villagers.indexOf(site.builder)+1)+' · Planting paddy '+job.planting+' of 4';
      return;
    }
    info.textContent='Villager '+(villagers.indexOf(site.builder)+1)+' · '+(site.builder.route.length?'Going to site':'Building '+Math.floor(100*job.elapsed/job.duration)+'%');
    return;
  }
  if(!site.resource){
    if(site.kind===marketKind){showMarket(site,info);return;}
    if(site.kind===barrackKind||site.kind===stableKind){
      const stable=site.kind===stableKind;
      armyCommands.hidden=false;
      info.textContent='Army · '+soldiers.length+' trained';
      const reason=trainingBlock(stable?'Horseman':'Swordsman');
      trainHorseman.hidden=!stable;
      trainHorseman.disabled=!!reason;
      trainHorseArcher.hidden=!stable||site.level<2;
      trainHorseArcher.disabled=!!trainingBlock('Horse Archer');
      trainSword.hidden=stable;
      trainSword.disabled=!!reason;
      trainArcher.hidden=stable||site.level<2;
      trainArcher.disabled=!!trainingBlock('Archer');
      armyStatus.textContent=reason||trainingMessage;
      return;
    }
    if(site.kind===palaceKind){
      palaceCommands.hidden=false;
      palaceMax.hidden=site.level<2;
      if(!upgradePalace.hidden)renderUpgrade(upgradePalace,site.kind,palaceUpgradeCost,false);
      upgradePalace.disabled=!canUpgradePalace(site);
      hireButton.disabled=!canHire()||population()>=populationLimit();
      if(population()>=populationLimit())hireStatus.textContent='Population limit reached · Build a house';
      else if(!canHire())hireStatus.textContent='Not enough food or gold';
      else if(hireStatus.textContent.startsWith('Population limit')||hireStatus.textContent==='Not enough food or gold')hireStatus.textContent='';
      info.textContent='Village headquarters · '+villagers.length+' villagers';
      return;
    }
    if(site.kind===ballistaKind){
      info.textContent='15–23 m range · '+(site.level===2?12:8)+' damage · 0.45 s per bolt';
      return;
    }
    info.textContent=['Village residence','Grain storage','Lookout post'][site.kind]+' · Construction complete';
    return;
  }
  const count=villagers.filter(v=>v.work?.camp===site).length;
  info.textContent=count+'/2 workers assigned · '+site.delivered+' '+site.resource.toLowerCase()+' delivered';
  if(site.fields)info.textContent+=' · '+site.fields.filter(f=>f.growth>=1).length+'/4 ripe · '+site.fields.filter(f=>f.crop.visible&&!f.watered).length+' dry';
  const assigned=villagers.filter(v=>v.work?.camp===site);
  const available=villagers.filter(free);
  while(crew.children.length<2){
    const row=document.createElement('div');
    row.innerHTML='<span></span><button></button>';
    crew.append(row);
  }
  for(let i=0;i<2;i++){
    const row=crew.children[i],button=row.querySelector('button');
    const unit=assigned[i];
    button.classList.toggle('tutorialAssign',site.kind===tutorialWorkplace()&&!unit);
    if(unit){
      row.querySelector('span').innerHTML='Villager '+(villagers.indexOf(unit)+1)+'<small></small>';
      row.querySelector('small').textContent=unit.work.state;
      button.textContent='Release';
      button.disabled=!!unit.work.carrying;
      button.title=unit.work.carrying?'Finish delivery first':'';
      button.onclick=()=>{releaseWorker(unit);updateBuildingPanel();};
    }else{
      row.querySelector('span').textContent='Worker slot '+(i+1)+' · Empty';
      button.textContent='Assign';
      button.disabled=!available.length;
      button.title=available.length?'Assign next available villager':'No free villagers';
      button.onclick=()=>{if(available[0])assignWorker(available[0],site);updateBuildingPanel();};
    }
  }
}

function assignWorker(unit,camp){
  if(!free(unit)||camp.builder||!camp.resource||villagers.filter(v=>v.work?.camp===camp).length>=2)return;
  unit.unreachable=false;
  unit.work={camp,state:'Going to '+camp.name,timer:0};
  const route=findRoute(unit,null,camp);
  if(route)assignRoute(unit,route);
  else unit.work.state='Workplace unreachable';
  if(route&&camp.kind===tutorialWorkplace())finishGranaryTutorial();
  dirty=true;
}
function releaseWorker(unit){
  const work=unit.work;
  if(!work||work.carrying)return;
  if(work.node)work.node.worker=null;
  if(unit.bucket)unit.bucket.visible=false;
  if(unit.axe)unit.axe.visible=false;
  unit.work=null;
  assignRoute(unit,[]);
}

function harvestSpots(node,mining,visit){
  const reach=mining?3:1;
  const tx=Math.round(node.x),tz=Math.round(node.z);
  for(let x=tx-reach;x<=tx+reach;x++)for(let z=tz-reach;z<=tz+reach;z++){
    if(Math.hypot(x-node.x,z-node.z)<=(mining?3.25:1.65)&&visit(x,z))return true;
  }
  return false;
}

function seekResource(unit){
  const work=unit.work;
  if(supplies.Food<1){
    work.state='Waiting for food';
    work.timer=0;
    return;
  }
  const targets=new Map();
  const mining=work.camp.resource==='Stone';
  for(const node of mining?stones:trees){
    if(node.cleared||node.worker)continue;
    harvestSpots(node,mining,(x,z)=>{targets.set(x+','+z,node);});
  }
  const route=findRoute(unit,null,null,(x,z)=>targets.has(x+','+z));
  if(!route){
    work.state=mining?'No reachable stone':'No reachable trees';
    work.timer=3;
    return;
  }
  const goal=route[0];
  work.node=targets.get(goal.x+','+goal.z);
  work.node.worker=unit;
  work.state=mining?'Walking to deposit':'Walking to tree';
  work.timer=0;
  // A reserved node marks a paid trip, including after a save and reload.
  supplies.Food--;
  assignRoute(unit,route);
  updateStock();
}

function depositHarvest(camp){
  const amount=camp.level===2?10:5;
  supplies[camp.resource]+=amount;
  camp.delivered+=amount;
  if(camp.resource==='Food')supplies.Food-=2;
}

function advanceHarvest(unit,dt){
  const work=unit.work;
  if(work.state==='Workplace unreachable')return;
  if(work.carrying){
    depositHarvest(work.camp);
    unit.cargo.visible=false;
    work.carrying=false;
    updateStock();
  }
  if(work.camp.fields){
    harvestRice(unit,dt);
    return;
  }
  if(work.node?.cleared){
    if(unit.axe)unit.axe.visible=false;
    work.node.worker=null;
    work.node=null;
    work.timer=0;
  }
  if(!work.node){
    work.timer-=dt;
    if(work.timer<=0)seekResource(unit);
    return;
  }
  const node=work.node;
  unit.desiredYaw=Math.atan2(node.x-unit.position.x,node.z-unit.position.z);
  const mining=work.camp.resource==='Stone';
  work.state=mining?'Mining':'Chopping';
  work.timer+=dt;
  if(!unit.axe){
    unit.axe=new T.Group();
    const handle=new T.Mesh(new T.CylinderGeometry(.045,.055,.94,7),new T.MeshLambertMaterial({color:0x88421b}));
    handle.position.y=.36;
    const head=new T.Mesh(new T.BoxGeometry(.13,.28,.42),new T.MeshLambertMaterial({color:0xc1d2d7}));
    head.position.set(0,.76,.12);
    unit.axe.add(handle,head);
    unit.axe.position.set(-.4,1.15,.26);
    unit.axe.position.set(0,0,0);
    unit.axe.scale.setScalar(1/.022);
    unit.axe.rotation.x=Math.PI/2;
    unit.hand.add(unit.axe);
  }
  unit.axe.children[1].scale.set(1,mining?.5:1,mining?2.2:1);
  unit.axe.visible=true;
  if(work.timer<10)return;
  unit.axe.visible=false;
  const route=findRoute(unit,null,work.camp);
  if(!route){
    work.state='Workplace unreachable';
    node.worker=null;
    work.node=null;
    return;
  }
  if(mining){
    node.loads--;
    node.model.scale.setScalar(.55+.45*node.loads/6);
    if(!node.loads){
      scene.remove(node.model);
      node.cleared=true;
      queueRespawn('stone',stones.indexOf(node));
    }
  }else{
    forest.fell(node);
    queueRespawn('tree',trees.indexOf(node));
  }
  renderer.shadowMap.needsUpdate=true;
  node.worker=null;
  work.node=null;
  work.timer=0;
  work.carrying=true;
  work.state='Delivering 5 '+work.camp.resource.toLowerCase();
  showLoad(unit,mining);
  assignRoute(unit,route);
}
function showLoad(unit,mining){
  if(mining&&!unit.stoneLoad){
    unit.stoneLoad=new T.Group();
    for(let j=0;j<3;j++){
      const rock=new T.Mesh(new T.DodecahedronGeometry(.28),new T.MeshLambertMaterial({color:0xaab5c5}));
      rock.position.set((j-1)*.34,j===1?1.5:1.17,-.45);
      unit.stoneLoad.add(rock);
    }
    unit.add(unit.stoneLoad);
  }
  if(!mining&&!unit.logs){
    unit.logs=new T.Group();
    for(let i=0;i<3;i++){
      const log=new T.Mesh(new T.CylinderGeometry(.14,.14,1.4,8),new T.MeshLambertMaterial({color:0xb67136}));
      log.rotation.z=Math.PI/2;
      log.position.set(0,1.1+i*.17,-.42);
      unit.logs.add(log);
    }
    unit.add(unit.logs);
  }
  unit.cargo=mining?unit.stoneLoad:unit.logs;
  unit.cargo.visible=true;
}

const palaceCommands=document.querySelector('#palaceCommands');
const hireButton=document.querySelector('#hireVillager');
const hireStatus=document.querySelector('#hireStatus');
const palaceUpgradeCost={Wood:150,Stone:100,Gold:25};
const upgradePalace=document.querySelector('#upgradePalace');
const palaceMax=document.querySelector('#palaceMax');

function canUpgradePalace(site){
  return site?.kind===palaceKind&&site.level===1&&!scouting&&!relocating&&!site.builder&&
    Object.entries(palaceUpgradeCost).every(([resource,cost])=>supplies[resource]>=cost);
}
upgradePalace.onclick=()=>{
  const site=selectedBuilding;
  if(!canUpgradePalace(site))return;
  for(const [resource,cost] of Object.entries(palaceUpgradeCost))supplies[resource]-=cost;
  site.level=2;
  earnXP('palace');
  document.querySelector('#buildingName').textContent=site.name+' · Lv. '+site.level;
  updateStock();
  updateBuildingPanel();
  finishPalaceQuest();
  saveGame();
};
const hireCost={Food:20,Gold:5};
document.querySelector('#hireCost').textContent=hireCost.Food+' Food · '+hireCost.Gold+' Gold';
function canHire(){
  return supplies.Food>=hireCost.Food&&supplies.Gold>=hireCost.Gold;
}
function hireSpot(site){
  // Try the entrance first, then the other sides in the palace's local coordinates.
  const sin=Math.round(Math.sin(site.model.rotation.y)),cos=Math.round(Math.cos(site.model.rotation.y));
  const [width,depth]=buildings[site.kind].size;
  for(const gap of [2,3,4]){
    for(const side of [0,1,3,2]){
      const half=(side%2?depth:width)/2;
      const out=(side%2?width:depth)/2+gap;
      for(let i=0;i<=half*2;i++){
        const offset=Math.ceil(i/2)*(i%2?1:-1);
        const u=[offset,out,offset,-out][side],v=[out,offset,-out,offset][side];
        const x=site.x+u*cos+v*sin,z=site.z+v*cos-u*sin;
        if(blocked(x,z,.85,.85)||trees.some(t=>overlapsTree(t,{x,z,w:.6,d:.6})))continue;
        return {x,z};
      }
    }
  }
}
hireButton.onclick=()=>{
  const site=selectedBuilding;
  if(site?.kind!==palaceKind||relocating||!canHire()||population()>=populationLimit())return;
  const spot=hireSpot(site);
  if(!spot){
    hireStatus.textContent='Clear space around the palace';
    return;
  }
  const unit=spawnVillager(spot.x,spot.z);
  unit.rotation.y=site.model.rotation.y;
  villagers.push(unit);
  earnXP('villager');
  supplies.Food-=hireCost.Food;
  supplies.Gold-=hireCost.Gold;
  updateHireQuest();
  hireStatus.textContent='Villager '+villagers.length+' is ready';
  updateStock();
  updateBuildingPanel();
  renderer.shadowMap.needsUpdate=true;
  dirty=true;
  saveGame();
};

const armyCommands=document.querySelector('#armyCommands');
const armyStatus=document.querySelector('#armyStatus');
const trainArcher=document.querySelector('#trainArcher');
const trainSword=document.querySelector('#trainSword');
const trainHorseman=document.querySelector('#trainHorseman');
const trainHorseArcher=document.querySelector('#trainHorseArcher');
trainHorseArcher.onclick=()=>trainUnit('Horse Archer');
const trainingCosts={'Horse Archer':[60,30],Swordsman:[25,10],Archer:[30,15],Horseman:[50,25]};
let trainingMessage='';
function trainingBlock(role){
  const [food,gold]=trainingCosts[role];
  if(population()>=populationLimit())return 'Population limit reached · Build a house';
  if(supplies.Food<food||supplies.Gold<gold)return 'Not enough food or gold';
  return '';
}
trainSword.onclick=()=>trainUnit('Swordsman');
trainArcher.onclick=()=>trainUnit('Archer');
trainHorseman.onclick=()=>trainUnit('Horseman');
function trainUnit(role){
  const site=selectedBuilding;
  const mounted=role==='Horseman'||role==='Horse Archer',archer=role==='Archer'||role==='Horse Archer';
  if(site?.kind!==(mounted?stableKind:barrackKind)||site.builder||scouting||fallenPalace||relocating||(archer&&site.level<2)||trainingBlock(role))return;
  const spot=hireSpot(site);
  if(!spot){
    trainingMessage='Clear space around the '+site.name;
  }else{
    const unit=spawnSoldier(spot.x,spot.z,{archer,horseman:mounted});
    unit.rotation.y=site.model.rotation.y;
    soldiers.push(unit);
    earnXP('soldier');
    const [food,gold]=trainingCosts[role];
    supplies.Food-=food;
    supplies.Gold-=gold;
    updateArmyQuest();
    trainingMessage=role+' '+soldiers.length+' is ready';
    updateStock();
    renderer.shadowMap.needsUpdate=true;
    dirty=true;
    saveGame();
  }
  updateBuildingPanel();
};

