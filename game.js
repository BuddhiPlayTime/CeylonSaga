const T = THREE, canvas = document.querySelector('#game');
const renderer = new T.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,.1,400);
scene.background = new T.Color(0x85caca);
scene.fog=new T.Fog(0xa9c4c3,153,196);
scene.add(new T.HemisphereLight(0xb7dcff,0x9c7966,1.45));
const sun = new T.DirectionalLight(0xffda9a,3.25);
sun.position.set(-74,74,46);
const rim=new T.DirectionalLight(0x91deff,.85);
rim.position.set(22,12,-50);
scene.add(rim);
sun.castShadow = true;
Object.assign(sun.shadow.camera,{left:-85,right:85,top:85,bottom:-85,far:230});
sun.shadow.mapSize.set(4096,4096);
sun.shadow.normalBias=.035;
scene.add(sun);

const batches=new Map(), temp=new T.Object3D();
const cube=new T.BoxGeometry();
const round=new T.CylinderGeometry(1,1,1,32), pole=new T.CylinderGeometry(.8,1,1,7);
const roof=new T.CylinderGeometry(.23,1,1,4,1,false,Math.PI/4);
function add(shape,color,x,y,z,w,h,d,angle=0,tilt=0){
  temp.position.set(x,y,z);
  temp.rotation.set(0,angle,tilt,'YXZ');
  temp.scale.set(w,h,d);
  temp.updateMatrix();
  if(!batches.has(shape)) batches.set(shape,[]);
  batches.get(shape).push([temp.matrix.clone(),new T.Color(color)]);
}
function createHouse(){
  const geometry=new T.BufferGeometry();
  for(const [name,data] of Object.entries(houseAsset.attrs)){
    const raw=atob(data),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(bytes.buffer),name==='uv'?2:3));
  }
  const loader=new T.TextureLoader();
  const load=src=>loader.load(src,()=>{dirty=true;});
  const map=load(houseAsset.color);
  map.colorSpace=T.SRGBColorSpace;
  const rm=load(houseAsset.rm);
  const material=new T.MeshStandardMaterial({
    map,normalMap:load(houseAsset.normal),roughnessMap:rm,metalnessMap:rm,metalness:1
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.name='House_Lvl1';
  mesh.scale.setScalar(.6);
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}
let seed=218;
function random(){ seed=seed*16807%2147483647; return seed/2147483647; }
const leaf=new T.IcosahedronGeometry(1,0);
const trees=[];
function tree(x,z,slender){
  const variant=slender?Math.floor(random()*3):3+Math.floor(random()*10);
  const height=(slender?6.2:4.7)+random()*2.3;
  trees.push({x,z,r:slender?1:2.2,variant,height,angle:random()*Math.PI*2});
}
const paintFoundation=createTerrain(scene);
for(const [x,z] of [[-13,-1],[-5,-8],[6,-14],[16,-3],[17,2],[10,11],[-10,10],[-15,16],[-21,1],[21,-19],[22,4],[-3,16],[-18,-10]]) tree(x,z,true);
for(let i=0;i<1750;i++){
  const x=random()*160-80,z=random()*160-80;
  // Preserve an open meadow east of the crossroads for construction.
  if(Math.hypot(x-31,z+7)<13)continue;
  // Leave the southwestern meadow open for building.
  if(x>-55&&x<-15&&z>13&&z<42 || touchesRiver(x,z,2.8,0)) continue;
  if(Math.hypot(x,z)>26 && Math.abs(x+z*.6)>5 && Math.abs(z-x*.48-3)>4) tree(x,z,random()<.19);
}
const stones=[];
for(const [x,z] of [[-16,-12],[17,-12],[14,14],[-24,23],[32,-6],[37,25],[-39,-27],[8,-37],[-8,39],[43,-35],[-44,9],[28,43]]){
  const model=new T.Group();
  for(let j=0;j<10;j++){
    const a=j*2.4, r=j===0?0:j<5?1.02:1.66;
    const rock=new T.Mesh(new T.DodecahedronGeometry(1),
      new T.MeshStandardMaterial({color:[0x909aaa,0x66707e,0xb8bcc2,0x79879a][j%4],flatShading:true}));
    const size=j===0?1.24:j<5?.85:.44;
    rock.scale.set(size,size*(1.1+.5*Math.cos(a)),size*.9);
    rock.rotation.set(.17*j,a,.19*j);
    rock.position.set(r*Math.cos(a),size*.44,r*Math.sin(a));
    rock.castShadow=rock.receiveShadow=true;
    model.add(rock);
  }
  model.position.set(x,0,z);
  scene.add(model);
  stones.push({x,z,model,loads:6});
}
for(let i=trees.length-1;i>=0;i--){
  if(stones.some(s=>Math.hypot(s.x-trees[i].x,s.z-trees[i].z)<4.6))trees.splice(i,1);
}
const forest=plantForest(scene,trees);
createRivers(scene);
flush(scene);
function flush(target){
for(const [geometry,items] of batches){
  const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({flatShading:true}),items.length);
  items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
  mesh.castShadow=mesh.receiveShadow=true;
  target.add(mesh);
}
batches.clear();
}

renderer.shadowMap.autoUpdate=false;
renderer.shadowMap.needsUpdate=true;

const focus=new T.Vector3(), keys=new Set();
let span=40,drag=null,previous=performance.now(),dirty=true;
function resize(){
  renderer.setSize(innerWidth,innerHeight,false);
  dirty=true;
}
function move(dx,dz){
  focus.x=T.MathUtils.clamp(focus.x+dx,-47,47);
  focus.z=T.MathUtils.clamp(focus.z+dz,-47,47);
  dirty=true;
}
function frame(now){
  const dt=Math.min(.05,(now-previous)/1000);
  previous=now;
  const x=keys.has('KeyD')-keys.has('KeyA'),z=keys.has('KeyS')-keys.has('KeyW');
  if(x||z){
    const step=dt*span*.52/Math.hypot(x,z);
    move(x*step,z*step);
  }
  const growing=growPaddies(dt);
  const walking=advanceVillagers(dt);
  if(dirty||walking||growing){
    if(selected)updatePanel();
    if(selectedBuilding)updateBuildingPanel();
    if(dirty){
    forest.update(span,focus,innerWidth/innerHeight);
    preview();
    }
    const half=span/2;
    camera.top=half;
    camera.bottom=-half;
    camera.right=half*innerWidth/innerHeight;
    camera.left=-camera.right;
    camera.updateProjectionMatrix();
    camera.position.copy(focus).add(new T.Vector3(0,120,90));
    camera.lookAt(focus);
    renderer.render(scene,camera);
    dirty=false;
  }
  requestAnimationFrame(frame);
}
addEventListener('keydown',e=>keys.add(e.code));
addEventListener('keyup',e=>keys.delete(e.code));
function release(){drag=null;canvas.classList.remove('dragging');}
addEventListener('blur',()=>{keys.clear();release();});
canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  drag={start:e,last:e,moved:false};
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('dragging');
};
canvas.onpointermove=e=>{
  pointer=e;
  dirty=kind!==null||dirty;
  if(drag?.last.pointerId!==e.pointerId)return;
  if(!drag.moved && Math.hypot(e.clientX-drag.start.clientX,e.clientY-drag.start.clientY)<5)return;
  drag.moved=true;
  const scale=span/innerHeight;
  move((drag.last.clientX-e.clientX)*scale,(drag.last.clientY-e.clientY)*scale/.8);
  drag.last=e;
};
canvas.onlostpointercapture=release;
canvas.onwheel=e=>{
  e.preventDefault();
  span=T.MathUtils.clamp(span*Math.exp(e.deltaY*.001),15,68);
  dirty=true;
};
addEventListener('resize',resize);
resize();
requestAnimationFrame(frame);

// Building models share geometry and materials between placements.
const buildings=[
  {name:'House',size:[8.4,8],duration:5,cost:{Wood:30,Stone:10}},
  {name:'Granary',size:[14,14],resource:'Food',duration:6,cost:{Wood:40,Stone:15,Food:10}},
  {name:'Watchtower',size:[4.6,4.6],duration:8,cost:{Wood:35,Stone:25,Coal:5,Gold:10}},
  {name:'Lumber Camp',size:[8,6],duration:6,cost:{Wood:25,Stone:5},resource:'Wood'},
  {name:'Stone Quarry',size:[8,7],duration:7,cost:{Wood:35,Gold:5},resource:'Stone'}
];
const models=buildings.map(()=>new T.Group());
models[0].add(createHouse());
models[1].add(createGranary());
flush(models[1]);
for(const x of [-1.4,1.4]) for(const z of [-1.4,1.4]){
  add(cube,0x72432a,x,4,z,.32,8,.32);
}
for(const y of [1,3,5.5,6.5]) for(const s of [-1,1]){
  add(cube,0xad7039,0,y,s*1.4,3,.19,.2);
  add(cube,0xad7039,s*1.4,y,0,.2,.19,3);
}
add(cube,0x945031,0,5.2,0,3.9,.4,3.9);
for(let i=0;i<4;i++){
  const a=i*Math.PI/2;
  for(const sign of [-1,1])add(cube,0x865032,1.4*Math.sin(a),2.67,1.4*Math.cos(a),5.48,.22,.17,a,sign*.99);
  add(cube,0x194661,1.84*Math.sin(a),5.98,1.84*Math.cos(a),3.86,1.07,.17,a);
  add(cube,0xf3b24b,1.84*Math.sin(a),6.51,1.84*Math.cos(a),4,.14,.23,a);
}
add(cube,0x293e47,0,7.79,0,4.52,.25,4.52);
add(roof,0x236078,0,8.7,0,3.2,1.8,3.2);
add(cube,0xe9aa44,0,9.63,0,1.15,.19,1.15);
add(pole,0x4c3431,0,10.58,0,.08,2,.08);
add(cube,0xbe4126,.89,10.96,0,1.78,.95,.09);
add(cube,0xffc856,.55,10.96,0,.22,.97,.1);
flush(models[2]);

models[3].add(createLumberCamp());

// Mason's yard with a timber lifting frame and suspended stone block.
add(cube,0x797365,0,.12,0,7.7,.26,6.7);
for(const x of [-2.9,1.2]){
  for(const side of [-1,1]){
    add(cube,0x885332,x,2.4,side*1.18,.36,5.4,.36,Math.PI/2,-side*.46);
    add(cube,0x505762,x,.54,side*2.14,.75,.78,.85);
  }
}
add(cube,0x693e26,-.65,4.94,0,6.4,.48,.54);
add(round,0xe1a43c,-.82,4.78,0,.54,.72,.54,0,Math.PI/2);
for(const x of [-1.44,-.2])add(pole,0xc69a55,x,3.12,0,.057,3.5,.057);
add(cube,0xb8bec5,-.82,1.71,0,1.94,1.12,1.4);
for(let j=0;j<3;j++)for(let k=0;k<4-j;k++){
  add(cube,(k+j)%2?0x758397:0xa1abb7,2.79,.65+j*.8,-2.2+k*1.49+j*.74,1.62,.76,1.42);
}
flush(models[4]);

const placed=[];
const villagers=[spawnVillager(-3,2),spawnVillager(0,3),spawnVillager(3,2)];
loadVillagerTexture();
let selected=null;
const buttons=[...document.querySelectorAll('[data-kind]')];
const supplies={Wood:150,Stone:100,Food:80,Coal:40,Gold:30};
const costs=buildings.map(b=>b.cost);
const stock=document.querySelector('#stock');
const counters={};
for(const name of Object.keys(supplies)){
  const item=document.createElement('div');
  item.className='resource';
  item.innerHTML=name+'<strong></strong>';
  counters[name]=item.querySelector('strong');
  stock.append(item);
}
const labels=buttons.map(button=>{
  const label=document.createElement('span');
  label.className='cost';
  button.append(label);
  return label;
});
function affordable(i){
  return Object.entries(costs[i]).every(([name,amount])=>supplies[name]>=amount);
}
function updateStock(){
  for(const name in supplies)counters[name].textContent=supplies[name];
  buttons.forEach((button,i)=>{
    button.disabled=!selected||!!selected.job||!!selected.work||!affordable(i);
    labels[i].innerHTML=Object.entries(costs[i]).map(([name,amount])=>{
      const label=amount+' '+name;
      return supplies[name]<amount?'<span class="short">'+label+'</span>':label;
    }).join(' · ');
  });
}
updateStock();
const hint=document.querySelector('#hint'),cancel=document.querySelector('#cancel');
const pad=new T.Mesh(cube,new T.MeshBasicMaterial({transparent:true,opacity:.66}));
scene.add(pad);
let kind=null,pointer=null,turn=0;
function choose(next){
  if(next!==null&&(!selected||selected.job||selected.work))return;
  if(kind!==null)scene.remove(models[kind]);
  kind=next;
  turn=0;
  if(kind!==null)scene.add(models[kind]);
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===kind));
  cancel.hidden=kind===null;
  canvas.classList.toggle('building',kind!==null);
  dirty=true;
}
function blocked(x,z,w,d){
  if(stones.some(s=>!s.cleared&&Math.abs(s.x-x)<w+2.2&&Math.abs(s.z-z)<d+2.2))return true;
  if(villagers.some(({position:p})=>Math.abs(p.x-x)<w+.45&&Math.abs(p.z-z)<d+.45))return true;
  if(Math.abs(x)+w>60||Math.abs(z)+d>60)return true;
  if(touchesRiver(x,z,w,d))return true;
  return placed.some(b=>Math.abs(x-b.x)<w+b.w&&Math.abs(z-b.z)<d+b.d);
}
function preview(){
  pad.visible=false;
  if(kind===null){
    hint.textContent=selected?.job?'Assigned to '+selected.job.name+' · Select another villager':'Right-click to move · Choose a building';
    if(selected?.unreachable)hint.textContent='No clear route · Right-click open ground';
    if(selected?.work)hint.textContent='Assigned to '+selected.work.camp.name+' · Select the building to manage workers';
    return;
  }
  const model=models[kind];
  model.visible=!!pointer;
  if(!pointer){
    hint.textContent='Point at the map · R rotates · Esc cancels';
    return;
  }
  const x=Math.round(focus.x+(pointer.clientX-innerWidth/2)*span/innerHeight);
  const z=Math.round(focus.z+(pointer.clientY-innerHeight/2)*span/innerHeight/.8);
  const {size}=buildings[kind];
  const w=size[turn%2]/2,d=size[1-turn%2]/2;
  const invalid=blocked(x,z,w,d);
  model.position.set(x,.08,z);
  model.rotation.y=turn*Math.PI/2;
  pad.visible=true;
  pad.scale.set(w*2+.7,.05,d*2+.7);
  pad.position.set(x,.22,z);
  pad.material.color.setHex(invalid?0xff3020:0x32ff87);
  const site={x,z,w,d,core:kind===1?3:null};
  const clearing=!invalid&&trees.some(tree=>overlapsTree(tree,site));
  hint.textContent=(invalid?'Blocked · Find clear ground':clearing?'Click to clear trees and build':'Click to place')+' · R rotates · Esc cancels';
  if(kind===1&&!invalid)hint.textContent='Granary + 4 rice paddies · Clears vegetation · R rotates · Esc cancels';
  if(!invalid)return site;
}
buttons.forEach((b,i)=>b.onclick=()=>choose(kind===i?null:i));
cancel.onclick=()=>choose(null);
canvas.onpointerleave=()=>{pointer=null;dirty=true;};
canvas.oncontextmenu=e=>{
  e.preventDefault();
  if(kind!==null)choose(null);
  else if(selected&&!selected.job&&!selected.work)orderMove(selected,e);
};
addEventListener('keydown',e=>{
  if(e.code==='Escape'){if(kind===null)selectVillager(null);choose(null);}
  if(e.code==='KeyR'&&!e.repeat){turn=(turn+1)%4;dirty=true;}
});
canvas.onpointerup=e=>{
  if(e.button!==0||drag?.last.pointerId!==e.pointerId||drag.moved)return;
  if(kind===null){
    const unit=pickVillager(e);
    selectVillager(unit);
    if(!unit)selectBuilding(pickBuilding(e));
    return;
  }
  pointer=e;
  const site=preview();
  if(!selected||selected.job||selected.work||!site||!affordable(kind))return;
  // Reserve temporarily so paths account for the new footprint.
  placed.push(site);
  const routes=new Map();
  for(const unit of villagers){
    if(unit!==selected&&!unit.route.length)continue;
    const goal=unit===selected?null:unit.route[0];
    const route=findRoute(unit,goal,site);
    if(!route&&(unit===selected||unit.job||unit.work)){
      placed.pop();
      hint.textContent='No route for the builder · Choose another site';
      return;
    }
    routes.set(unit,route||[]);
  }
  for(const [name,amount] of Object.entries(costs[kind]))supplies[name]-=amount;
  forest.clear(site);
  for(const [unit,route] of routes)assignRoute(unit,route);
  paintFoundation(site);
  const model=models[kind].clone();
  model.scale.y=.06;
  scene.add(model);
  selected.unreachable=false;
  const {name,duration}=buildings[kind];
  selected.job={site,model,name,duration,elapsed:0};
  Object.assign(site,{model,name,kind,resource:buildings[kind].resource,builder:selected,delivered:0});
  updateStock();
  renderer.shadowMap.needsUpdate=true;
  choose(null);
};

