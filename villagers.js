function spawnVillager(x,z){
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
  attachVillager(unit);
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
  unit.ring=ring(.94,0x9eff59);
  unit.ring.position.y=.06;
  unit.add(unit.ring);
  unit.marker=ring(.6,0xffde71);
  scene.add(unit,unit.marker);
  return unit;
}

function selectVillager(unit){
  selectBuilding(null);
  selected=unit;
  document.querySelector('#build').hidden=!unit;
  if(unit){
    showPortrait();
    updatePanel();
  }
  updateStock();
  for(const v of villagers){
    v.ring.visible=v===unit;
    v.marker.visible=v===unit&&v.route.length>0;
  }
  dirty=true;
}

function pickVillager(e){
  let best=null,limit=Math.max(13,.96*innerHeight/span);
  for(const unit of villagers){
    const p=unit.position.clone();
    p.y=1;
    p.project(camera);
    const distance=Math.hypot(e.clientX-(1+p.x)*innerWidth/2,e.clientY-(1-p.y)*innerHeight/2);
    if(distance<limit){best=unit;limit=distance;}
  }
  return best;
}

function orderMove(unit,e){
  const x=Math.round(focus.x+(e.clientX-innerWidth/2)*span/innerHeight);
  const z=Math.round(focus.z+(e.clientY-innerHeight/2)*span/innerHeight/.8);
  routeTo(unit,{x,z});
  unit.unreachable=!unit.route.length;
}

// Search a one-unit grid. Ignore canopy overhangs, but avoid trunks and foundations.
function routeTo(unit,goal){
  const route=findRoute(unit,goal);
  assignRoute(unit,route||[]);
}
function assignRoute(unit,route){
  unit.route=route;
  unit.marker.visible=unit===selected&&route.length>0;
  if(route.length)unit.marker.position.set(route[0].x,.07,route[0].z);
  dirty=true;
}
function findRoute(unit,goal,site=null,accept=null){
  const radius=60,width=radius*2+1;
  const index=(x,z)=>(z+radius)*width+x+radius;
  const parent=new Int32Array(width*width).fill(-1);
  for(const s of stones){
    if(s.cleared)continue;
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)
      if(Math.hypot(i,j)<2.45)parent[index(s.x+i,s.z+j)]=-2;
  }
  for(const tree of trees){
    if(tree.cleared||(site&&overlapsTree(tree,site)))continue;
    for(let x=Math.floor(tree.x);x<=Math.ceil(tree.x);x++)
      for(let z=Math.floor(tree.z);z<=Math.ceil(tree.z);z++)
        if(Math.abs(x)<=radius&&Math.abs(z)<=radius&&Math.hypot(x-tree.x,z-tree.z)<.92)
          parent[index(x,z)]=-2;
  }
  const start=index(Math.round(unit.position.x),Math.round(unit.position.z));
  const queue=[start];
  parent[start]=start;
  const open=(x,z)=>Math.abs(x)<=radius&&Math.abs(z)<=radius&&
    parent[index(x,z)]!==-2&&!touchesRiver(x,z,.45,.45)&&
    !placed.some(b=>Math.abs(x-b.x)<(b.core??b.w)+.5&&Math.abs(z-b.z)<(b.core??b.d)+.5);
  if(goal&&!open(goal.x,goal.z))return;
  let end=goal?index(goal.x,goal.z):-1;
  const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
  for(let head=0;head<queue.length&&(end<0||parent[end]<0);head++){
    const current=queue[head],x=current%width-radius,z=Math.floor(current/width)-radius;
    if(!goal&&open(x,z)&&(accept?accept(x,z):
      Math.abs(x-site.x)<=(site.core??site.w)+1.5&&Math.abs(z-site.z)<=(site.core??site.d)+1.5)){
      end=current;
      break;
    }
    for(const [dx,dz] of dirs){
      const next=index(x+dx,z+dz);
      if(parent[next]!==-1||!open(x+dx,z+dz))continue;
      if(dx&&dz&&(!open(x+dx,z)||!open(x,z+dz)))continue;
      parent[next]=current;
      queue.push(next);
    }
  }
  if(end<0||parent[end]<0)return;
  const route=[];
  for(let n=end;n!==start;n=parent[n]){
    route.push({x:n%width-radius,z:Math.floor(n/width)-radius});
  }
  if(!route.length)route.push({x:end%width-radius,z:Math.floor(end/width)-radius});
  return route;
}

function advanceVillagers(dt){
  let moving=false;
  for(const unit of villagers){
    if(!unit.route.length){
      if(unit.job){advanceBuild(unit,dt);moving=true;}
      else if(unit.work){advanceHarvest(unit,dt);moving=true;}
      continue;
    }
    moving=true;
    const target=unit.route.at(-1);
    const dx=target.x-unit.position.x,dz=target.z-unit.position.z;
    const distance=Math.hypot(dx,dz),step=Math.min(distance,dt*5);
    if(distance){
      unit.rotation.y=Math.atan2(dx,dz);
      unit.position.x+=dx*step/distance;
      unit.position.z+=dz*step/distance;
    }
    if(step===distance)unit.route.pop();
    if(!unit.route.length)unit.marker.visible=false;
    unit.phase+=step*3;
    const stride=unit.route.length?Math.sin(unit.phase)*.43:0;
    unit.pose(stride);
  }
  return moving;
}
for(const attr of Object.values(villagerAsset.geometries[0].data.attributes)){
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
  for(const unit of villagers){
    const mesh=unit.getObjectByProperty('isSkinnedMesh',true);
    mesh.material.dispose();
    mesh.material=material;
  }
}
function attachVillager(unit){
  const model=new T.ObjectLoader().parse(villagerAsset);
  model.updateMatrixWorld(true);
  const mesh=model.getObjectByProperty('isSkinnedMesh',true);
  mesh.frustumCulled=false;
  const wrapper=new T.Group();
  wrapper.rotation.x=-Math.PI/2;
  wrapper.scale.setScalar(.022);
  wrapper.add(model);
  unit.add(wrapper);
  const joints=[];
  for(const side of ['l','r']){
    for(const name of ['thigh','calf','upperarm']){
      const bone=model.getObjectByName(name+'_'+side);
      const axis=new T.Vector3(1,0,0).applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
      joints.push({bone,axis,rest:bone.quaternion.clone(),name,sign:side==='l'?1:-1});
    }
  }
  unit.pose=stride=>{
    for(const {bone,axis,rest,name,sign} of joints){
      const swing=sign*stride;
      const angle=name==='calf'?Math.max(0,swing)*1.3:name==='upperarm'?-swing*.8:swing;
      bone.quaternion.setFromAxisAngle(axis,angle).multiply(rest);
    }
  };
}

let portraitView;
function showPortrait(){
  if(!portraitView){
    const canvas=document.querySelector('#portrait');
    const view=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
    const stage=new T.Scene();
    const camera=new T.PerspectiveCamera(27,220/240,.01,10);
    camera.position.set(.42,1.81,1.95);
    camera.lookAt(0,1.76,0);
    const bust=new T.Group();
    attachVillager(bust);
    const mesh=bust.getObjectByProperty('isSkinnedMesh',true);
    mesh.material.dispose();
    mesh.material=selected.getObjectByProperty('isSkinnedMesh',true).material;
    const light=new T.DirectionalLight(0xffe2bb,2.5);
    light.position.set(-2,3,4);
    stage.add(bust,light,new T.HemisphereLight(0xfffaff,0xe8d1b8,1.8));
    portraitView=()=>view.render(stage,camera);
  }
  portraitView();
}

function updatePanel(){
  const {job,route,built}=selected;
  const percent=job?Math.floor(job.elapsed/job.duration*100):0;
  const status=job?.planting?'Planting paddy '+job.planting+'/4':job?(route.length?'Going to site':'Building '+job.name+' '+percent+'%'):route.length?'Moving':'Idle';
  document.querySelector('#unitName').textContent='Villager '+(villagers.indexOf(selected)+1);
  document.querySelector('#activity').textContent=selected.work?.state||status;
  document.querySelector('#built').textContent=built;
  const progress=document.querySelector('#progress');
  progress.hidden=!job;
  progress.value=job?.planting?(job.planting-1)*25+percent/4:percent;
}

function advanceBuild(unit,dt){
  const job=unit.job;
  if(job.planting){
    if(!plantPaddy(unit,job,dt))return;
  }else{
  job.elapsed+=dt;
  unit.rotation.y=Math.atan2(job.site.x-unit.position.x,job.site.z-unit.position.z);
  unit.pose(.35*Math.sin(job.elapsed*9));
  job.model.scale.y=.06+.94*Math.min(1,job.elapsed/job.duration);
  job.site.health=Math.max(1,Math.floor(maxHealth[job.site.kind]*Math.min(1,job.elapsed/job.duration)));
  if(job.elapsed<job.duration)return;
  if(job.site.resource==='Food'){
    beginPlanting(unit,job);
    return;
  }
  }
  unit.pose(0);
  unit.built++;
  job.site.builder=null;
  unit.job=null;
  renderer.shadowMap.needsUpdate=true;
  updateStock();
  dirty=true;
}
