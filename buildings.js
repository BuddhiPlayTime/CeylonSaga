let selectedBuilding=null,outline=null;
const maxHealth=[500,700,1000,600,800];
let buildingRenderer;
function drawBuildingPortrait(site,retries=10){
  if(selectedBuilding!==site)return;
  const model=models[site.kind].clone();
  model.visible=true;
  model.position.set(0,0,0);
  model.rotation.set(0,0,0);
  const canvas=document.querySelector('#buildingPortrait');
  buildingRenderer??=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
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
  if(waiting&&retries)setTimeout(()=>drawBuildingPortrait(site,retries-1),300);
}
const buildingPanel=document.querySelector('#buildingPanel');
const crew=document.querySelector('#crew');
document.querySelector('#closeBuilding').onclick=()=>selectBuilding(null);

function pickBuilding(e){
  const ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera);
  const hit=ray.intersectObjects(placed.map(site=>site.model),true)[0];
  if(hit)return placed.find(site=>site.model===hit.object.parent);
  const point=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
  return placed.find(b=>Math.abs(point.x-b.x)<=b.w&&Math.abs(point.z-b.z)<=b.d);
}

function selectBuilding(site){
  selectedBuilding=site;
  buildingPanel.hidden=!site;
  dirty=true;
  if(outline)outline.visible=false;
  if(!site)return;
  drawBuildingPortrait(site);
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
  const number=placed.filter(b=>b.kind===site.kind).indexOf(site)+1;
  document.querySelector('#buildingName').textContent=site.name+' '+number;
  crew.replaceChildren();
  if(site.resource){
    for(const unit of villagers){
      const row=document.createElement('div');
      row.innerHTML='<span>Villager '+(villagers.indexOf(unit)+1)+'<small></small></span><button></button>';
      row.querySelector('button').onclick=()=>{
        if(unit.work?.camp===site)releaseWorker(unit);
        else assignWorker(unit,site);
        updateBuildingPanel();
      };
      crew.append(row);
    }
  }
  updateBuildingPanel();
}

function free(unit){
  return !unit.job&&!unit.work&&!unit.route.length;
}
function updateBuildingPanel(){
  const site=selectedBuilding;
  const info=document.querySelector('#buildingInfo');
  const job=site.builder?.job;
  const bar=document.querySelector('#buildingHealth');
  bar.max=maxHealth[site.kind];
  bar.value=site.health;
  document.querySelector('#buildingHP').textContent=site.health+' / '+bar.max;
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
    info.textContent=['Village residence','Grain storage','Lookout post'][site.kind]+' · Construction complete';
    return;
  }
  const count=villagers.filter(v=>v.work?.camp===site).length;
  info.textContent=count+' assigned · '+site.delivered+' '+site.resource.toLowerCase()+' delivered';
  if(site.fields)info.textContent+=' · '+site.fields.filter(f=>f.growth>=1).length+'/4 ripe';
  villagers.forEach((unit,i)=>{
    const row=crew.children[i],button=row.querySelector('button');
    const assigned=unit.work?.camp===site;
    const status=assigned?unit.work.state:unit.work?'Assigned elsewhere':unit.job?'Construction':unit.route.length?'Moving':'Available';
    const label=row.querySelector('small');
    if(label.textContent!==status)label.textContent=status;
    const action=assigned?'Release':'Assign';
    if(button.textContent!==action)button.textContent=action;
    button.disabled=assigned?!!unit.work.carrying:!free(unit);
    button.title=assigned&&unit.work.carrying?'Finish delivery first':'';
  });
}

function assignWorker(unit,camp){
  if(!free(unit)||camp.builder||!camp.resource)return;
  unit.unreachable=false;
  unit.work={camp,state:'Going to '+camp.name,timer:0};
  const route=findRoute(unit,null,camp);
  if(route)assignRoute(unit,route);
  else unit.work.state='Workplace unreachable';
  dirty=true;
}
function releaseWorker(unit){
  const work=unit.work;
  if(!work||work.carrying)return;
  if(work.node)work.node.worker=null;
  if(unit.axe)unit.axe.visible=false;
  unit.pose(0);
  unit.work=null;
  assignRoute(unit,[]);
}

function seekResource(unit){
  const work=unit.work;
  const targets=new Map();
  const mining=work.camp.resource==='Stone';
  const reach=mining?3:1;
  for(const node of mining?stones:trees){
    if(node.cleared||node.worker)continue;
    const tx=Math.round(node.x),tz=Math.round(node.z);
    for(let x=tx-reach;x<=tx+reach;x++)for(let z=tz-reach;z<=tz+reach;z++){
      if(Math.hypot(x-node.x,z-node.z)<=(mining?3.25:1.65))targets.set(x+','+z,node);
    }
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
  assignRoute(unit,route);
}

function advanceHarvest(unit,dt){
  const work=unit.work;
  if(work.state==='Workplace unreachable')return;
  if(work.carrying){
    supplies[work.camp.resource]+=10;
    work.camp.delivered+=10;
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
    unit.pose(0);
    work.timer=0;
  }
  if(!work.node){
    work.timer-=dt;
    if(work.timer<=0)seekResource(unit);
    return;
  }
  const node=work.node;
  unit.rotation.y=Math.atan2(node.x-unit.position.x,node.z-unit.position.z);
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
    unit.add(unit.axe);
  }
  unit.axe.children[1].scale.set(1,mining?.5:1,mining?2.2:1);
  unit.axe.visible=true;
  const swing=Math.sin(work.timer*8);
  unit.axe.rotation.x=.98+.91*swing;
  unit.pose(.58*swing);
  if(work.timer<3)return;
  unit.axe.visible=false;
  unit.pose(0);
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
    }
  }else forest.fell(node);
  renderer.shadowMap.needsUpdate=true;
  node.worker=null;
  work.node=null;
  work.timer=0;
  work.carrying=true;
  work.state='Delivering 10 '+work.camp.resource.toLowerCase();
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
