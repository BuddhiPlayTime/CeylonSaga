requireGameOrigin();
const T = THREE, canvas = document.querySelector('#game');
const renderer = new T.WebGLRenderer({canvas, antialias:true});
const drawUnitOutlines=(()=>{
  if(!renderer.capabilities.isWebGL2)return ()=>{};
  const renderPass=renderer.render.bind(renderer);
  const size=new T.Vector2(),mask=new T.Scene(),overlay=new T.Scene();
  const target=new T.WebGLRenderTarget(1,1);
  target.depthTexture=new T.DepthTexture(1,1);
  mask.matrixWorldAutoUpdate=false;
  mask.overrideMaterial=new T.MeshBasicMaterial({colorWrite:false});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{depthMap:{value:target.depthTexture},stepUV:{value:new T.Vector2()},bias:{value:0}},
    depthFunc:T.GreaterDepth,depthWrite:false,transparent:true,
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D depthMap;
      uniform vec2 stepUV;
      uniform float bias;
      varying vec2 p;
      void main(){
        float d=texture2D(depthMap,p).r;
        if(d>=1.)discard;
        vec2 x=vec2(stepUV.x,0.),y=vec2(0.,stepUV.y);
        float edge=max(max(texture2D(depthMap,p+x).r,texture2D(depthMap,p-x).r),
                       max(texture2D(depthMap,p+y).r,texture2D(depthMap,p-y).r));
        if(edge<1.)discard;
        gl_FragDepth=d-bias;
        gl_FragColor=vec4(1.,.86,.36,.94);
      }`
  }));
  quad.frustumCulled=false;
  overlay.add(quad);
  return (view,actors)=>{
    // Borrow the animated meshes with their current world transforms, excluding rings and labels.
    for(const actor of actors){
      if(!actor.visible||actor.hp===0)continue;
      (actor.bodyGroup||actor).traverseVisible(m=>{
        if(m.isMesh&&(actor.bodyGroup||m.isSkinnedMesh))mask.children.push(m);
      });
    }
    if(!mask.children.length)return;
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x,size.y);
    const uniforms=quad.material.uniforms;
    const width=Math.max(1,1.6*renderer.getPixelRatio());
    uniforms.stepUV.value.set(width/size.x,width/size.y);
    uniforms.bias.value=.035/(view.far-view.near);
    const reset=renderer.info.autoReset,clear=renderer.autoClear,shadows=renderer.shadowMap.enabled;
    try{
      renderer.info.autoReset=false;
      renderer.shadowMap.enabled=false;
      renderer.setRenderTarget(target);
      renderPass(mask,view);
      renderer.setRenderTarget(null);
      // Compare each silhouette pixel against the depth left by the world render.
      renderer.autoClear=false;
      renderPass(overlay,view);
    }finally{
      mask.children.length=0;
      renderer.setRenderTarget(null);
      renderer.shadowMap.enabled=shadows;
      renderer.autoClear=clear;
      renderer.info.autoReset=reset;
    }
  };
})();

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
function createHouse(houseAssetData=houseAsset){
  const geometry=new T.BufferGeometry();
  for(const [name,data] of Object.entries(houseAssetData.attrs)){
    const raw=atob(data),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(bytes.buffer),name==='uv'?2:3));
  }
  const loader=new T.TextureLoader();
  const load=src=>loader.load(src,()=>{dirty=true;});
  const map=load(houseAssetData.color);
  map.colorSpace=T.SRGBColorSpace;
  const rm=load(houseAssetData.rm);
  const material=new T.MeshStandardMaterial({
    map,normalMap:load(houseAssetData.normal),roughnessMap:rm,metalnessMap:rm,metalness:1
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.name=houseAssetData===houseAsset?'House_Lvl1':'House_Lvl2';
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
spaceTreeTrunks(trees,(x,z,tree)=>{
  const extent=Math.max(Math.abs(tree.x),Math.abs(tree.z))<=60?60:80;
  return Math.max(Math.abs(x),Math.abs(z))<=extent&&
    Math.hypot(x-31,z+7)>=13&&!(x>-55&&x<-15&&z>13&&z<42)&&
    Math.hypot(x,z)>26&&Math.abs(x+z*.6)>5&&Math.abs(z-x*.48-3)>4&&
    !touchesRiver(x,z,2.8,0)&&!stones.some(s=>Math.hypot(s.x-x,s.z-z)<4.6);
});
const forest=plantForest(scene,trees);
createRivers(scene);
buildVillageBridges();
clearBridgePaths();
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
  focus.x=T.MathUtils.clamp(focus.x+dx,-68,68);
  focus.z=T.MathUtils.clamp(focus.z+dz,-47,47);
  dirty=true;
}
function enemyUnderPointer(e,enemies,viewCamera,pixels){
  if(!e)return null;
  let nearest=null,best=Math.max(14,pixels*1.05);
  for(const enemy of enemies){
    if(!enemy.visible||enemy.hp<=0)continue;
    const point=enemy.position.clone();
    point.y+=1;
    point.project(viewCamera);
    const distance=Math.hypot(e.clientX-(1+point.x)*innerWidth/2,e.clientY-(1-point.y)*innerHeight/2);
    if(distance<best){nearest=enemy;best=distance;}
  }
  return nearest;
}
function frame(now){
  const frameStart=previous;
  const dt=Math.min(.05,(now-frameStart)/1000);
  previous=now;
  if(cavalryScene){
    cavalryScene(dt);
    requestAnimationFrame(frame);
    return;
  }
  if(document.querySelector('#journey').open||document.querySelector('#campaignBook').open||document.querySelector('#rankBoard').open||document.querySelector('#raidHistory').open||document.querySelector('main').classList.contains('briefing')){
    requestAnimationFrame(frame);
    return;
  }
  advanceDemolitionDust(dt);
  if(villageCollapses.update(dt))dirty=true;
  const x=keys.has('KeyD')-keys.has('KeyA'),z=keys.has('KeyS')-keys.has('KeyW');
  if(edgePointer&&!drag&&!placement&&graphicsPanel.hidden){
    const {clientX:px,clientY:py}=edgePointer;
    const edge=(p,size)=>Math.max(0,1-(size-p)/22)-Math.max(0,1-p/22);
    const dx=edge(px,innerWidth),dz=edge(py,innerHeight);
    if(dx||dz)move(dx*dt*span*.52,dz*dt*span*.52);
  }
  if(x||z){
    const step=dt*span*.52/Math.hypot(x,z);
    move(x*step,z*step);
  }
  if(!scouting&&!fallenPalace&&!raidInCombat()){
    const palace=placed.find(b=>b.kind===palaceKind);
    if(palace?.health<=0)palaceDefeat(palace);
  }
  const growing=!scouting&&!fallenPalace&&growPaddies(dt);
  updateGuide(dt,x||z||edgePointer&&(edgePointer.clientX<22||edgePointer.clientY<22||
    edgePointer.clientX>innerWidth-22||edgePointer.clientY>innerHeight-22));
  if(!scouting){
    if(fallenPalace){
      advanceVillagers(dt,soldiers);
      advanceRepair(palaceRepair?.route.length?dt:Math.min(.25,(now-frameStart)/1000));
    }else{
      advanceVillagers(dt);advanceTrader(dt);advanceRenewal(dt);advanceRaid(dt);
    }
  }
  if(scouting&&siege?.active)advanceSiege(dt);
  if(!scouting)updateIdleCount();
  if(scouting&&siege?.effects)siege.effects.update(dt);
  advanceGates(dt);
  for(const unit of allUnits())animateUnit(unit,dt);
  if(dirty||villagers.length||growing){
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
    // Cull the rig and its weapons together. Keep combat and orders running offscreen.
    const viewX=half*innerWidth/innerHeight+4,viewZ=half/.8+5;
    function updateBody(unit){
      unit.bodyGroup.visible=Math.abs(unit.position.x-focus.x)<=viewX&&
        Math.abs(unit.position.z-focus.z)<=viewZ;
    }
    soldiers.forEach(updateBody);
    raid?.foes.forEach(updateBody);
    renderer.render(scene,camera);
    if(!scouting)drawUnitOutlines(camera,allUnits());
    projectRaidLabels();
    if(scouting&&siege)drawSiege();
    canvas.classList.toggle('attackCursor',!!(!drag&&(scouting?siege?.active&&selection.length&&siegeTarget(edgePointer):raidTargetAt(edgePointer))));
    dirty=false;
  }
  requestAnimationFrame(frame);
}
const selectionBox=document.querySelector('#selectionBox');
let edgePointer=null;
addEventListener('pointermove',e=>{edgePointer=e.pointerType==='mouse'&&e.target===canvas?e:null;});
addEventListener('pointerout',e=>{if(!e.relatedTarget)edgePointer=null;});
addEventListener('keydown',e=>{
  if(e.code==='Space'){
    if(e.target?.tagName==='SELECT')return;
    e.preventDefault();
    canvas.classList.add('pan');
  }
  keys.add(e.code);
});
addEventListener('keyup',e=>{
  if(e.code==='Space'){
    canvas.classList.remove('pan');
    if(drag?.pan&&drag.start.button===0)release();
  }
});
addEventListener('keyup',e=>keys.delete(e.code));
function release(){selectionBox.hidden=true;drag=null;canvas.classList.remove('dragging');}
addEventListener('blur',()=>{keys.clear();edgePointer=null;canvas.classList.remove('pan');release();});
// Allow extra cursor travel during rapid move orders. Once panning starts it stays latched.
function isRightDrag(start,event){
  const threshold=event.timeStamp-start.timeStamp<180?24:8;
  return Math.hypot(event.clientX-start.clientX,event.clientY-start.clientY)>=threshold;
}
canvas.onpointerdown=e=>{
  const right=e.button===2;
  if(!e.isPrimary||(!right&&e.button!==0))return;
  const pan=right||keys.has('Space');
  if(scouting&&!pan&&!siege?.active)return;
  drag={start:e,last:e,moved:false,pan,right};
  canvas.setPointerCapture(e.pointerId);
  if(drag.pan)canvas.classList.add('dragging');
};
canvas.onpointermove=e=>{
  pointer=e;
  dirty=kind!==null||dirty;
  if(drag?.last.pointerId!==e.pointerId)return;
  if(!drag.moved){
    if(drag.right?!isRightDrag(drag.start,e):Math.hypot(e.clientX-drag.start.clientX,e.clientY-drag.start.clientY)<5)return;
  }
  drag.moved=true;
  if(!drag.pan){
    if(kind!==null)return;
    selectionBox.hidden=false;
    Object.assign(selectionBox.style,{
      left:Math.min(e.clientX,drag.start.clientX)+'px',top:Math.min(e.clientY,drag.start.clientY)+'px',
      width:Math.abs(e.clientX-drag.start.clientX)+'px',height:Math.abs(e.clientY-drag.start.clientY)+'px'
    });
    return;
  }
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


// Building models share geometry and materials between placements.
const buildings=[
  {name:'House',requiredPalace:1,limits:{1:2,2:4},size:[8.4,8],duration:5,cost:{Wood:30,Stone:10}},
  {name:'Granary',requiredPalace:1,size:[14,14],resource:'Food',duration:6,cost:{Wood:40,Stone:15,Food:10}},
  {name:'Watchtower',requiredPalace:1,size:[4.6,4.6],duration:8,cost:{Wood:35,Stone:25,Coal:5,Gold:10}},
  {name:'Lumber Camp',requiredPalace:1,size:[8,6],duration:6,cost:{Wood:25,Stone:5},resource:'Wood'},
  {name:'Stone Quarry',requiredPalace:1,size:[8,7],duration:7,cost:{Wood:35,Gold:5},resource:'Stone'},
  {name:'Royal Palace',requiredPalace:1,size:[14,10],startingOnly:true},
  {name:'Barrack',requiredPalace:1,limits:{1:1,2:1},size:[10,10],duration:8,cost:{Wood:60,Stone:35}},
  {name:'Marketplace',requiredPalace:1,limits:{1:1,2:1},size:[10,10],duration:7,cost:{Wood:50,Stone:25}},
  {name:'Stable',requiredPalace:1,limits:{1:1,2:1},size:[10,10],duration:8,cost:{Wood:60,Stone:35}},
  {name:'Ballista Tower',requiredPalace:2,limits:{2:1},maxLevel:1,size:[6.4,6.4],duration:12,cost:{Wood:80,Stone:50,Coal:10,Gold:20}}
];
const stableKind=8;
let stableUnlocked=false,cavalryScene=null;
const marketKind=7;
const barrackKind=6;
const palaceKind=buildings.findIndex(b=>b.startingOnly);
const models=buildings.map(()=>new T.Group());
models[0].add(createHouse());
let upgradedHouse,upgradedCamp,upgradedQuarry,upgradedBarrack,upgradedGranary,upgradedMarket,upgradedStable;
function buildingModel(kind,level=1){
  if(level!==2)return models[kind];
  if(kind===stableKind){
    if(!upgradedStable){
      upgradedStable=new T.Group();
      upgradedStable.add(texturedBuilding(stable2Asset,'Stable_LVL2'));
      upgradedStable.rotation.y=models[stableKind].rotation.y;
    }
    return upgradedStable;
  }
  if(kind===marketKind)return upgradedMarket??=new T.Group().add(texturedBuilding(market2Asset,'Marketplace_Lvl2'));
  if(kind===1){
    if(!upgradedGranary){
      const model=texturedBuilding(granary2Asset,'Granary_Lvl2');
      model.rotation.y+=Math.PI/2;
      upgradedGranary=new T.Group().add(model);
    }
    return upgradedGranary;
  }
  if(kind===barrackKind){
    if(!upgradedBarrack){
      const model=texturedBuilding(barrack2Asset,'Barrack_Lvl2');
      model.rotation.y+=Math.PI/2;
      upgradedBarrack=new T.Group().add(model);
    }
    return upgradedBarrack;
  }
  if(kind===0)return upgradedHouse??=new T.Group().add(createHouse(house2Asset));
  if(kind===4)return upgradedQuarry??=new T.Group().add(createStoneQuarry(2));
  if(kind===3){
    if(!upgradedCamp){
      const mesh=texturedBuilding(lumberCamp2Asset,'LumberCamp_Lvl2');
      mesh.rotation.y=models[3].children[0].rotation.y-Math.PI/3;
      upgradedCamp=new T.Group().add(mesh);
    }
    return upgradedCamp;
  }
  return models[kind];
}
models[1].add(createGranary());
flush(models[1]);
models[2].add(createWatchtower());


models[3].add(createLumberCamp());

models[4].add(createStoneQuarry());
models[marketKind].add(texturedBuilding(market1Asset,'Marketplace_Lvl1'));
models[barrackKind].add(texturedBuilding(barrackAsset,'Barrack'));
models[ballistaKind].add(createBallistaTower());
models[stableKind].add(texturedBuilding(stableAsset,'Stable_Lvl1'));
models[stableKind].rotation.y+=12*Math.PI/180;
models[palaceKind].add(texturedBuilding(royalPalaceAsset,'RoyalPalace'));

function ensurePalace(){
  if(placed.some(site=>site.kind===palaceKind))return false;
  const {name,size}=buildings[palaceKind];
  const model=models[palaceKind].clone();
  const site={kind:palaceKind,level:1,name,model,x:0,z:-5,w:size[0]/2,d:size[1]/2,
    health:maxHealth[palaceKind],delivered:0};
  // Search outward from the original starting point, preserving active orders.
  let best=Infinity;
  for(let z=-55;z<=55;z++)for(let x=-53;x<=53;x++){
    const distance=x*x+(z+5)**2;
    if(distance>=best||blocked(x,z,site.w,site.d))continue;
    const inside=p=>Math.abs(p.x-x)<site.w+1&&Math.abs(p.z-z)<site.d+1;
    if(allUnits().some(v=>v.route.some(inside)||
      (v.work?.camp.resource==='Wood'&&v.work.node&&overlapsTree(v.work.node,{...site,x,z}))))continue;
    best=distance;
    site.x=x;
    site.z=z;
  }
  if(!Number.isFinite(best))return false;
  model.position.set(site.x,.08,site.z);
  forest.clear(site);
  paintFoundation(site);
  placed.push(site);
  scene.add(model);
  renderer.shadowMap.needsUpdate=true;
  dirty=true;
  return true;
}


const placed=[];
const villagerMaterial=loadVillagerTexture();
const soldiers=[];
const allUnits=()=>villagers.concat(soldiers.filter(u=>u.hp!==0));
const population=()=>villagers.length+soldiers.length;
const villagers=[spawnVillager(-3,2),spawnVillager(0,3),spawnVillager(3,2)];
let selected=null;
const idleButton=document.querySelector('#findIdle');
let idleCount=-1;
function idleVillager(unit){
  return free(unit)&&unit.visible&&unit!==villagers[palaceRepair?.index];
}
function updateIdleCount(){
  let count=0;
  for(const unit of villagers)if(idleVillager(unit))count++;
  if(count===idleCount)return;
  idleCount=count;
  idleButton.hidden=count===0;
  idleButton.querySelector('span').textContent=count;
  idleButton.setAttribute('aria-label',count?'Find idle villager ('+count+')':'No idle villagers');
}
idleButton.onclick=()=>{
  if(scouting||drag||placement||cavalryScene)return;
  const idle=villagers.filter(idleVillager);
  if(!idle.length)return updateIdleCount();
  const unit=idle[(idle.indexOf(selected)+1)%idle.length];
  choose(null);
  selectVillager(unit);
  edgePointer=null;
  const {x,z}=unit.position;
  move(x-focus.x,z-focus.z);
  // Keep villagers near the map edge visible above the selection panel.
  span=Math.max(span,Math.abs(z-focus.z)*3.2);
};
const buttons=[...document.querySelectorAll('[data-kind]')];
const supplies={Wood:150,Stone:100,Food:80,Coal:40,Gold:30};
const costs=buildings.map(b=>b.cost);
const stock=document.querySelector('#stock');
const resourceIcons={
  Population:'<g fill="#b8904d"><circle cx="11" cy="14" r="6"/><circle cx="29" cy="14" r="6"/><path d="M2 32v-5a9 9 0 0 1 18 0 9 9 0 0 1 18 0v5Z"/></g><circle cx="20" cy="11" r="7" fill="#ffdfa0"/><path fill="#f5c66e" d="M8 36v-6a12 12 0 0 1 24 0v6Z"/><path fill="#fff1bf" stroke="none" d="M12 28q2-8 12-7l-5 2-3 5Z"/>',
  Wood:'<g transform="rotate(-24 20 20)"><path fill="#a45224" d="M7 9h25a6 6 0 0 1 0 12H7Zm0 12h25a6 6 0 0 1 0 12H7Z"/><path stroke="#e69743" d="M13 12h18m-12 4h14M13 24h20m-16 4h12"/><g fill="#ffce80"><ellipse cx="7" cy="15" rx="5" ry="6"/><ellipse cx="7" cy="27" rx="5" ry="6"/></g><path stroke="#aa6027" d="M7 13q-3 2 0 4m0 8q-3 2 0 4"/></g>',
  Stone:'<path fill="#85959d" d="M2 28 7 14l12-8 12 5 6 15-9 8H10Z"/><path fill="#d9e1df" d="m7 14 12-8 12 5-9 7-9 2Z"/><path fill="#526472" d="m22 18 9-7 6 15-9 8-9-4Z"/><path fill="#acbcc1" d="m4 31 4-8 9-1 6 8-5 5H8Z"/>',
  Food:'<path fill="#82b947" d="M21 15Q6 16 6 4q14-1 15 11Z"/><path fill="#acc94c" d="M21 15q1-12 14-11-2 12-14 11Z"/><path d="m19 16 3-13" stroke="#c79548" stroke-width="3"/><path fill="#d84123" d="M20 14C4 5-2 25 12 36q4 2 8-1 6 3 10-1C42 18 33 7 20 14Z"/><path fill="#fa7341" stroke="none" d="M19 16Q4 10 9 26q3 7 9 7Q13 22 19 16Z"/><path stroke="#ffe2a1" stroke-width="3" d="m11 21 2-3"/>',
  Coal:'<path fill="#24232f" stroke="#938d9c" d="m3 27 4-13 10-9 12 3 8 16-6 10-17 2Z"/><path fill="#70758a" d="M7 14 17 5l12 3-9 9-6 3Z"/><path fill="#3e4054" d="m20 17 9-9 8 16-12 1Z"/><path fill="#4e5265" d="m3 27 11-7 6 8-6 8Z"/><path stroke="#b8bbca" d="m11 13 7-6 5 1"/>',
  Gold:'<g fill="#d58813"><rect x="3" y="13" width="23" height="20" rx="5"/><path d="M3 20q11 7 23 0M3 26q11 7 23 0"/></g><ellipse cx="14.5" cy="13" rx="11.5" ry="6" fill="#ffdb57"/><circle cx="27" cy="25" r="11" fill="#ffcc34"/><circle cx="27" cy="25" r="8" fill="#df8c13" stroke="#fff183"/><path fill="#fff3a1" stroke="none" d="m27 19 4 6-4 6-4-6ZM30 2l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>'
};
function resourceCounter(name){
  const item=document.createElement('div');
  item.className='resource';
  item.title=name;
  item.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40" stroke="#251e16" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">'+resourceIcons[name]+'</svg><span>'+name+'</span><strong></strong>';
  stock.append(item);
  return item;
}
const populationDisplay=resourceCounter('Population');
const palaceCapacity=5,houseCapacity={1:5,2:8};
function populationLimit(){return palaceCapacity+placed.reduce((n,s)=>n+(s.kind===0&&!s.builder?(houseCapacity[s.level]??houseCapacity[1]):0),0);}
const counters={};
for(const name of Object.keys(supplies)){
  counters[name]=resourceCounter(name).querySelector('strong');
}
const labels=buttons.map(button=>{
  button.textContent=buildings[Number(button.dataset.kind)].name;
  const label=document.createElement('span');
  label.className='cost';
  const counter=document.createElement('small');
  counter.className='buildCount';
  button.append(counter,label);
  return label;
});
function buildingAllowance(type){
  const def=buildings[type];
  const palaceLevel=placed.find(site=>site.kind===palaceKind)?.level??1;
  const count=placed.filter(site=>site.kind===type).length;
  // One slot at unlock, then one more per palace level unless explicitly configured.
  const unlocked=palaceLevel>=def.requiredPalace&&(type!==stableKind||stableUnlocked);
  const limit=def.startingOnly?1:!unlocked?0:
    (def.limits?.[palaceLevel]??palaceLevel-def.requiredPalace+1);
  return {count,limit,unlocked,available:!def.startingOnly&&count<limit};
}
function affordable(i){
  return Object.entries(costs[i]).every(([name,amount])=>supplies[name]>=amount);
}
let onVillageProgress=null;
function updateStock(){
  populationDisplay.querySelector('strong').textContent=population()+' / '+populationLimit();
  for(const name in supplies)counters[name].textContent=supplies[name];
  buttons.forEach((button,i)=>{
    const type=Number(button.dataset.kind);
    if(type===stableKind)button.hidden=!stableUnlocked;
    const {count,limit,unlocked,available}=buildingAllowance(type);
    button.querySelector('.buildCount').textContent=unlocked?count+'/'+limit:'Locked';
    button.disabled=!available||!selected||!!selected.job||!!selected.work||selected.soldier||!affordable(type);
    button.title=unlocked?count+' of '+limit+' placed'+(available?'':' · Palace limit reached'):
      'Requires Royal Palace level '+buildings[type].requiredPalace;
    if(!available){
      labels[i].textContent=unlocked?'Palace limit reached':button.title;
      return;
    }
    labels[i].innerHTML=Object.entries(costs[Number(button.dataset.kind)]).map(([name,amount])=>{
      const label=amount+' '+name;
      return supplies[name]<amount?'<span class="short">'+label+'</span>':label;
    }).join(' · ');
  });
  onVillageProgress?.();
}
updateStock();
const hint=document.querySelector('#hint');
let placement=null;
const pad=new T.Mesh(cube,new T.MeshBasicMaterial({transparent:true,opacity:.66}));
scene.add(pad);
let kind=null,pointer=null,turn=0,buildBoundary;
let relocating=null;
const relocateButton=document.querySelector('#relocate');
const buildingInfo=document.querySelector('#buildingInfo');
relocateButton.onclick=()=>{
  if(relocating){choose(null);return;}
  if(!selectedBuilding)return;
  relocating=selectedBuilding;
  pointer=null;
  choose(relocating.kind);
  turn=Math.round(relocating.model.rotation.y/(Math.PI/2));
  relocateButton.setAttribute('aria-label','Cancel relocation');
  relocateButton.title='Cancel relocation';
  relocateButton.setAttribute('aria-pressed','true');
  crew.hidden=true;
  upgradeSite.hidden=upgradePalace.hidden=true;
  palaceCommands.hidden=true;
  armyCommands.hidden=true;
  marketPanel.hidden=true;
  buildingInfo.textContent='Click clear ground · R rotates · Esc cancels';
};
function choose(next){
  if(typeof stopFort==='function'&&fortMode)stopFort();
  if(next!==null&&fallenPalace)return;
  const previousModel=kind===null?null:buildingModel(kind,relocating?.level);
  if(next===null&&relocating){
    relocating=null;
    relocateButton.setAttribute('aria-label','Relocate building');
    relocateButton.title='Relocate building';
    relocateButton.setAttribute('aria-pressed','false');
  }
  if(!relocating&&next!==null&&!buildingAllowance(next).available)return;
  if(!relocating&&next!==null&&(!selected||selected.soldier||selected.job||selected.work))return;
  if(previousModel)scene.remove(previousModel);
  kind=next;
  turn=0;
  if(kind!==null)scene.add(buildingModel(kind,relocating?.level));
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',Number(b.dataset.kind)===kind));
  if(next===null&&placement){
    const {button,id}=placement;
    placement=null;
    if(button.hasPointerCapture(id))button.releasePointerCapture(id);
  }
  document.body.classList.toggle('placing',kind!==null);
  canvas.classList.toggle('building',kind!==null);
  dirty=true;
}
function blocked(x,z,w,d){
  if(villageBridges.some(b=>Math.abs(b.x-x)<b.w+w+bridgeClearance&&Math.abs(b.z-z)<b.d+d))return true;
  if(wallOverlap(x,z,w,d))return true;
  if(stones.some(s=>!s.cleared&&Math.abs(s.x-x)<w+2.2&&Math.abs(s.z-z)<d+2.2))return true;
  if(allUnits().some(({position:p})=>Math.abs(p.x-x)<w+.45&&Math.abs(p.z-z)<d+.45))return true;
  if(Math.abs(x)+w>buildExtent||Math.abs(z)+d>buildExtent)return true;
  if(touchesRiver(x,z,w,d))return true;
  return placed.some(b=>b!==relocating&&Math.abs(x-b.x)<w+b.w&&Math.abs(z-b.z)<d+b.d);
}
function preview(){
  const showBoundary=!scouting&&(kind!==null||!!fortMode);
  if(showBoundary&&!buildBoundary){
    buildBoundary=createBuildBoundary();
    scene.add(buildBoundary);
  }
  if(buildBoundary)buildBoundary.visible=showBoundary;
  pad.visible=false;
  if(fortMode){
    if(pointer&&!drag)fortPreview(pointer);
    return;
  }
  if(kind===null){
    hint.textContent=fallenPalace?'Select the Royal Palace to repair it':selected?.job?'Assigned to '+selected.job.name+' · Select another villager':'Right-click to move · Click or drag a building to place it';
    if(selected?.soldier)hint.textContent='Right-click to move';
    if(selected?.unreachable)hint.textContent='No clear route · Right-click open ground';
    if(selected?.work)hint.textContent='Assigned to '+selected.work.camp.name+' · Select the building to manage workers';
    return;
  }
  const model=buildingModel(kind,relocating?.level);
  model.visible=!!pointer;
  if(!pointer){
    hint.textContent=(placement?'Drag onto the map':'Click the map to build')+' · R rotates · Esc cancels';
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
  hint.textContent=(invalid?'Blocked · Find clear ground':(placement?'Release':'Click')+(clearing?' to clear trees and build':' to build'))+' · R rotates · Esc cancels';
  if(kind===1&&!invalid)hint.textContent='Granary + 4 rice paddies · Clears vegetation · R rotates · Esc cancels';
  if(relocating){
    buildingInfo.textContent=(invalid?'Blocked · Find clear ground':clearing?'Click to move and clear trees':'Click to move')+' · R rotates · Esc cancels';
  }
  if(!invalid)return site;
}
buttons.forEach((button,i)=>{
  button.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||placement||button.disabled||!selected||selected.job||selected.work)return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    placement={button,id:e.pointerId,x:e.clientX,y:e.clientY};
    pointer=null;
    choose(Number(button.dataset.kind));
  };
  function track(e){
    if(placement?.id!==e.pointerId)return false;
    placement.moved ||= Math.hypot(e.clientX-placement.x,e.clientY-placement.y)>=5;
    pointer=placement.moved&&document.elementFromPoint(e.clientX,e.clientY)===canvas?e:null;
    dirty=true;
    return true;
  }
  button.onpointermove=track;
  button.onpointerup=e=>{
    if(!track(e))return;
    if(!placement.moved&&e.button===0){
      // Keep the chosen preview active after the button releases capture.
      placement=null;
      return;
    }
    if(pointer&&e.button===0)placeBuilding();
    if(placement)choose(null);
  };
  button.onlostpointercapture=button.onpointercancel=e=>{
    if(placement?.id===e.pointerId)choose(null);
  };
});
addEventListener('blur',()=>{if(placement)choose(null);});
canvas.onpointerleave=()=>{pointer=null;dirty=true;};
canvas.oncontextmenu=e=>e.preventDefault();
addEventListener('keydown',e=>{
  if(scouting){if(e.code==='Escape')returnHome();return;}
  if(e.code==='Escape'){if(kind===null)selectVillager(null);choose(null);}
  if(e.code==='KeyR'&&!e.repeat){turn=(turn+1)%4;dirty=true;}
});
canvas.onpointerup=e=>{
  if(drag?.right&&drag.start.pointerId===e.pointerId){
    const click=e.button===2&&!drag.moved&&!isRightDrag(drag.start,e);
    release();
    if(click&&scouting&&siege?.active)orderSiege(e);
    if(click&&!scouting){
      if(fortMode)stopFort();
      else if(kind!==null)choose(null);
      else if(selection.length&&!raidOrder(e)&&!fortOrder(e))orderGroup(e);
    }
    return;
  }
  if(scouting){
    if(siege?.active&&drag&&!drag.pan&&e.button===0)selectSiege(e);
    release();
    return;
  }
  if(e.button!==0||drag?.last.pointerId!==e.pointerId||drag.pan)return;
  if(drag.moved){
    if(kind===null){
      const start=drag.start;
      selectGroup(allUnits().filter(unit=>{
        const p=unit.position.clone();
        p.y+=1;
        p.project(camera);
        const x=(1+p.x)*innerWidth/2,z=(1-p.y)*innerHeight/2;
        return (x-start.clientX)*(x-e.clientX)<=0&&(z-start.clientY)*(z-e.clientY)<=0;
      }));
    }
    release();
    return;
  }
  if(placement)return;
  if(relocating){
    pointer=e;
    const target=preview();
    if(target)moveBuilding(relocating,target);
    return;
  }
  if(kind!==null){
    pointer=e;
    placeBuilding();
    return;
  }
  const unit=pickVillager(e);
  selectGroup(clickedUnits(e,unit,allUnits()),true);
  if(!unit){
    const piece=pickFort(e);
    if(piece)selectFort(piece);
    else selectBuilding(pickBuilding(e));
  }
};
function placeBuilding(){
  if(kind===null||!buildingAllowance(kind).available)return;
  const site=preview();
  if(!selected||selected.job||selected.work||!site||!affordable(kind))return;
  // Reserve temporarily so paths account for the new footprint.
  placed.push(site);
  const routes=new Map();
  for(const unit of allUnits()){
    if(unit.position.y>0||unit.route.some(p=>p.y>0))continue;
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
  Object.assign(site,{model,name,kind,level:1,resource:buildings[kind].resource,builder:selected,delivered:0,health:1});
  earnXP('place');
  updateStock();
  renderer.shadowMap.needsUpdate=true;
  choose(null);
  saveGame();
};




function moveBuilding(site,target){
  const {x,z,w,d}=site;
  const dx=target.x-x,dz=target.z-z;
  const angle=turn*Math.PI/2;
  const door={x:target.x+4*Math.round(Math.sin(angle)),z:target.z+4*Math.round(Math.cos(angle))};
  const shifted=p=>({x:p.x+dx,z:p.z+dz});
  // Test paths with the new footprint before changing the scene or worker state.
  Object.assign(site,target);
  const routes=new Map();
  for(const unit of allUnits()){
    if(unit.position.y>0||unit.route.some(p=>p.y>0))continue;
    const {job,work}=unit;
    let goal=unit.route[0];
    if(job?.site===site){
      goal=job.planting?shifted(site.fields[job.planting-1]):null;
    }else if(work?.camp===site&&site.fields){
      // The riverbank stays put when the granary moves.
      if(work.irrigation==='fetch'){
        if(!goal)continue;
      }else goal=work.node?shifted(work.node):door;
    }else if(work?.camp===site&&!work.node){
      goal=null;
    }else if(!goal)continue;
    const route=findRoute(unit,goal,site);
    if(!route){
      Object.assign(site,{x,z,w,d});
      buildingInfo.textContent='Move blocks a villager route · Try another spot';
      return;
    }
    routes.set(unit,route);
  }
  site.model.position.set(site.x,.08,site.z);
  site.model.rotation.y=angle;
  if(site.fields){
    site.door=door;
    for(const field of site.fields){
      Object.assign(field,shifted(field));
      field.crop.parent.position.x+=dx;
      field.crop.parent.position.z+=dz;
    }
  }
  forest.clear(site);
  paintFoundation(null);
  for(const building of placed)paintFoundation(building);
  for(const [unit,route] of routes){
    assignRoute(unit,route);
    if(unit.work?.camp===site&&unit.work.state==='Workplace unreachable')
      unit.work.state='Going to '+site.name;
  }
  renderer.shadowMap.needsUpdate=true;
  selectBuilding(site);
  saveGame();
}

const graphicsPanel=document.querySelector('#graphicsPanel');
const settingsButton=document.querySelector('#settingsButton');
const quality=document.querySelector('#quality');
const fpsOption=document.querySelector('#showFps');
const fpsDisplay=document.querySelector('#fpsDisplay');
const healthBarsOption=document.querySelector('#showHealthBars');
try{healthBarsOption.checked=localStorage.getItem('CeylonSaga.showHealthBars')!=='false'}catch{healthBarsOption.checked=true}
healthBarsOption.onchange=()=>{
  try{localStorage.setItem('CeylonSaga.showHealthBars',String(healthBarsOption.checked))}catch{}
  if(!healthBarsOption.checked&&raid?.bars){
    raid.bars.clearRect(0,0,raid.bars.canvas.width,raid.bars.canvas.height);
    raid.barRects.length=0;
  }
  dirty=true;
};
let fpsFrames=0,fpsStart=performance.now();
const renderScene=renderer.render.bind(renderer);
renderer.render=(...args)=>{
  renderScene(...args);
  if(!fpsOption.checked)return;
  fpsFrames++;
  const now=performance.now(),elapsed=now-fpsStart;
  if(elapsed>=500){
    fpsDisplay.textContent='FPS '+Math.round(fpsFrames*1000/elapsed);
    fpsStart=now;
    fpsFrames=0;
  }
};
try{fpsOption.checked=localStorage.getItem('CeylonSaga.showFps')==='true'}catch{}
fpsDisplay.hidden=!fpsOption.checked;
fpsOption.onchange=()=>{
  fpsDisplay.hidden=!fpsOption.checked;
  fpsFrames=0;
  fpsStart=performance.now();
  fpsDisplay.textContent='FPS —';
  try{localStorage.setItem('CeylonSaga.showFps',String(fpsOption.checked))}catch{}
};
function toggleSettings(open){
  graphicsPanel.hidden=!open;
  settingsButton.setAttribute('aria-expanded',String(open));
}
settingsButton.onclick=()=>toggleSettings(graphicsPanel.hidden);
document.addEventListener('pointerdown',event=>{
  if(!graphicsPanel.hidden&&!graphicsPanel.contains(event.target)&&!settingsButton.contains(event.target)){
    toggleSettings(false);
  }
},true);
document.querySelector('#settingsDone').onclick=()=>toggleSettings(false);
function applyQuality(value){
  const level=['high','medium','low'].indexOf(value);
  quality.value=value;
  renderer.setPixelRatio(Math.min(devicePixelRatio,[1.5,1,.7][level]));
  const shadows=level!==2;
  sun.castShadow=renderer.shadowMap.enabled=shadows;
  if(sun.shadow.map){
    sun.shadow.map.dispose();
    sun.shadow.map=null;
  }
  const size=level===0?4096:1024;
  sun.shadow.mapSize.set(size,size);
  renderer.shadowMap.needsUpdate=true;
  forest.setDetail(level);
  scene.getObjectByName('Grass tufts').visible=level!==2;
  resize();
}
quality.onchange=()=>{
  applyQuality(quality.value);
  try{localStorage.setItem('TalesOfLanka.graphics',quality.value)}catch{}
};
let preference;
try{preference=localStorage.getItem('TalesOfLanka.graphics')}catch{}
applyQuality(['low','medium'].includes(preference)?preference:'high');

const respawnSeconds={tree:300,stone:120};
let renewal={tree:{queue:[]},stone:{queue:[]}};
function queueRespawn(kind,id){
  renewal[kind].queue.push({id,remaining:respawnSeconds[kind]});
}
function canRegrowTree(node){
  if(bridgePassage(node.x,node.z,2))return false;
  const inside=(x,z)=>Math.max(Math.abs(x),Math.abs(z))<=villageWalkRadius;
  if(!inside(node.x,node.z)||touchesRiver(node.x,node.z,.45,.45))return false;
  const cutters=villagers.filter(v=>v.work?.camp.resource==='Wood'&&v.work.state!=='Workplace unreachable');
  const starts=cutters.length?cutters:villagers;
  const spots=new Set(),width=villageWalkRadius*2+1;
  harvestSpots(node,false,(x,z)=>{
    if(inside(x,z)&&Math.hypot(x-node.x,z-node.z)>=.92)spots.add(x+z*width);
  });
  return spots.size>0&&starts.some(unit=>findRoute(unit,null,null,(x,z)=>spots.has(x+z*width),node));
}
function advanceRenewal(dt){
  let changed=false,units;
  replenish(trees,renewal.tree.queue,true);
  replenish(stones,renewal.stone.queue,false);
  if(changed){
    renderer.shadowMap.needsUpdate=true;
    dirty=true;
    saveGame();
  }
  function replenish(nodes,queue,isTree){
    for(let i=queue.length-1;i>=0;i--){
      const entry=queue[i];
      entry.remaining-=dt;
      if(entry.remaining>0)continue;
      const node=nodes[entry.id];
      if(!node?.cleared){queue.splice(i,1);continue;}
      units??=allUnits();
      const overlaps=site=>isTree?
        node.bounds.min.x<site.x+site.w&&node.bounds.max.x>site.x-site.w&&
        node.bounds.min.z<site.z+site.d&&node.bounds.max.z>site.z-site.d:
        Math.abs(node.x-site.x)<site.w+2.2&&Math.abs(node.z-site.z)<site.d+2.2;
      const radius=isTree?1.5:3;
      const near=p=>Math.hypot(node.x-p.x,node.z-p.z)<radius;
      if(placed.some(overlaps)||wallOverlap(node.x,node.z,radius,radius)||near(cart.position)||
         units.some(u=>near(u.position)||u.route.some(near))||
         (isTree&&!canRegrowTree(node))){
        entry.remaining=2;
        continue;
      }
      queue.splice(i,1);
      changed=true;
      if(isTree)forest.regrow(node);
      else{
        node.loads=6;
        node.cleared=false;
        node.model.scale.setScalar(1);
        scene.add(node.model);
      }
    }
  }
}
