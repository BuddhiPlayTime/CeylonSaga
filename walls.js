requireGameOrigin();
// Fortifications share a four-unit grid. A stair points from its foot toward a deck.
const walls=new Map(), wallHeight=3.2;
const wallDirs=[[0,-1],[1,0],[0,1],[-1,0]];
const wallPrices={Wall:100,Corner:50,Gate:200,Stairs:100,Tower:250,Remove:0};
const wallKey=(x,z)=>x+','+z;
const wallAt=(x,z)=>walls.get(wallKey(4*Math.round(x/4),4*Math.round(z/4)));
const deck=w=>w&&!w.pending&&w.type!=='Stairs';
const hasDeck=w=>w&&w.type!=='Stairs';
function joinsSide(w,i){
  return hasDeck(w)&&(w.type!=='Corner'||i===w.dir||i===(w.dir+3)%4);
}
function deckCenter(w){
  if(w.type!=='Corner')return {x:w.x,z:w.z,y:wallHeight,t:w};
  const offset=.84;
  return {x:w.x+offset*[-1,1,1,-1][w.dir],z:w.z+offset*[-1,-1,1,1][w.dir],y:wallHeight,t:w};
}
function cornerDepth(w,x,z){
  return (x-w.x)*[-1,1,1,-1][w.dir]+(z-w.z)*[-1,-1,1,1][w.dir];
}
function neighbour(w,i){
  const [x,z]=wallDirs[i];
  return walls.get(wallKey(w.x+4*x,w.z+4*z));
}
function wallBlocks(x,z,enemy){
  if(!walls.size)return false;
  const w=wallAt(x,z);
  if(!w)return false;
  return !!w.pending||w.type!=='Gate'||enemy||Math.abs(w.dir%2?z-w.z:x-w.x)>1;
}
function wallOverlap(x,z,w,d){
  for(const t of walls.values())if(Math.abs(t.x-x)<w+2&&Math.abs(t.z-z)<d+2)return true;
  return false;
}
function timberGrain(){
  const size=256,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const a=x*Math.PI/128,b=y*Math.PI/128;
    const knot=Math.exp(-12*(2-Math.cos(a-3)-Math.cos(b-2)));
    const wave=a+.045*Math.sin(b*2+a)+.023*Math.sin(b*5)+.6*knot*Math.sin(a-3);
    const grain=.5+.5*Math.cos(31*wave+2*Math.sin(5*wave));
    const value=Math.min(255,222+20*Math.sin(wave*9)-58*grain**6-65*knot+12*Math.cos(77*wave+b));
    data.set([value,value,value,255],4*(y*size+x));
  }
  const map=new T.DataTexture(data,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
const rampartMaterial=new T.MeshStandardMaterial({map:timberGrain(),vertexColors:true,roughness:.84,flatShading:true,side:T.DoubleSide});
const villageCollapses=createCollapseEffects(scene,camera);
const wallShapes=new Map();
function wallShape(w,mask){
  const key=[w.type,w.dir,mask].join('/');
  if(wallShapes.has(key))return wallShapes.get(key);
  const points=[],colors=[],uv=[],boardStarts=[];
  let angle=0,seed=123;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const timber=()=>[0x90522c,0xa86235,0x744026,0x854525,0xb27642][Math.floor(rand()*5)];
  const gold=0xdca64c,trim=0xc48a50,wood=0x633521,red=0xa43220;
  // Bevel the corners and top edges of each block. Bake one mesh per layout.
  function block(x,y,z,width,h,depth,tint,top=1,bevel=.035){
    boardStarts.push(points.length/3);
    const c=new T.Color(tint),cs=Math.cos(angle),sn=Math.sin(angle);
    const b=Math.min(bevel,width*.18,depth*.18,h*.25);
    function ring(Y,X,Z){
      const r=Math.min(b,X*.45,Z*.45);
      return [[-X+r,-Z],[X-r,-Z],[X,-Z+r],[X,Z-r],[X-r,Z],[-X+r,Z],[-X,Z-r],[-X,-Z+r]].map(([a,d])=>
        [(x+a)*cs-(z+d)*sn,Y,(x+a)*sn+(z+d)*cs]);
    }
    function tri(a,b,d,k){
      points.push(...a,...b,...d);
      for(const [px,py,pz] of [a,b,d]){
        const X=px*cs+pz*sn,Z=pz*cs-px*sn;
        const across=h>=Math.max(width,depth)?X+Z:width>=depth?Z+py:X+py;
        const along=h>=Math.max(width,depth)?py:width>=depth?X:Z;
        uv.push(across*.84+x*.31,along*.36+z*.73);
        const shade=k*(.78+.32*Math.min(1,py/3));
        colors.push(c.r*shade,c.g*shade,c.b*shade);
      }
    }
    const lo=ring(y,width/2,depth/2),mid=ring(y+h-b,width*top/2,depth*top/2);
    const hi=ring(y+h,width*top/2-b*.4,depth*top/2-b*.4);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      tri(lo[i],mid[i],lo[j],.88);tri(lo[j],mid[i],mid[j],.88);
      tri(mid[i],hi[i],mid[j],1.1);tri(mid[j],hi[i],hi[j],1.1);
      if(i>0&&i<7)tri(hi[0],hi[j],hi[i],1);
    }
  }
  function brace(x,slope){
    const start=points.length;
    block(x,1.45,-2.09,2.56,.19,.15,0xa96a38);
    for(let i=start;i<points.length;i+=3){
      const dx=points[i]*Math.cos(angle)+points[i+2]*Math.sin(angle)-x;
      const dy=points[i+1]-1.545;
      const offset=dx*(Math.cos(slope)-1)-dy*Math.sin(slope);
      points[i]+=offset*Math.cos(angle);
      points[i+2]+=offset*Math.sin(angle);
      points[i+1]=1.545+dx*Math.sin(slope)+dy*Math.cos(slope);
    }
  }
  const gate=w.type==='Gate',tower=w.type==='Tower';
  if(w.type==='Corner'){
    // Local north and west are the open sides. Trim each board to the diagonal.
    angle=w.dir*Math.PI/2;
    const cs=Math.round(Math.cos(angle)),sn=Math.round(Math.sin(angle));
    for(let i=0;i<12;i++){
      const z=-2+(i+.5)/3,start=points.length;
      block(0,3.06,z,4,.14,.326,timber());
      for(let k=start;k<points.length;k+=3){
        const x0=points[k]*cs+points[k+2]*sn,z0=points[k+2]*cs-points[k]*sn;
        const x1=-2+(x0+2)*(2-z0)/4;
        points[k]=x1*cs-z0*sn;points[k+2]=x1*sn+z0*cs;
      }
    }
    for(const side of [w.dir,(w.dir+3)%4]){
      angle=side*Math.PI/2;
      block(0,.02,-1.91,4,3.04,.17,wood);
      if(!(mask&(1<<side)))block(0,3.2,-1.88,4,.72,.2,trim);
    }
    angle=w.dir*Math.PI/2-Math.PI/4;
    for(let i=0;i<14;i++){
      const x=(i-6.5)*.4;
      block(x,0,0,.395,3.8,.3,timber());
      block(x,3.8,0,.39,.29,.3,trim,.09,.018);
    }
    for(const y of [.24,2.88,3.55])block(0,y,.16,5.62,.16,.17,wood);
    block(0,3.48,.24,5.62,.06,.06,gold);
  }else if(w.type==='Door'){
    for(let i=0;i<5;i++)block(.132+i*.26,.035,0,.255,2.44,.145,timber());
    block(.65,2.455,0,1.3,.07,.23,trim);
    block(1.23,2.48,0,.13,.09,.24,gold);
    for(const side of [-1,1]){
      for(const y of [.24,1.89,2.23]){
        block(.62,y,side*.096,1.23,.115,.068,0x392c26);
        for(const x of [.12,.64,1.13])block(x,y+.025,side*.14,.055,.055,.04,gold);
      }
      block(1.14,1.02,side*.095,.19,.33,.085,wood);
      block(1.14,1.15,side*.17,.09,.09,.105,gold);
      block(1.14,1.02,side*.209,.053,.15,.052,gold);
    }
    for(const y of [.18,1.84])block(.025,y,0,.14,.27,.21,0x42332a);
  }else if(w.type==='Stairs'){
    angle=w.dir*Math.PI/2;
    for(let i=0;i<12;i++){
      const z=2-(i+.5)/3,h=(i+1)*wallHeight/12;
      block(0,0,z,3.25,h,.34,timber());
      for(const sign of [-1,1])block(sign*1.74,0,z,.32,h+.26,.34,trim);
    }
    for(const sign of [-1,1])for(const i of [0,11]){
      const y=(i+1)*wallHeight/12;
      block(sign*1.74,y,2-(i+.5)/3,.42,.72,.42,wood);
      block(sign*1.74,y+.72,2-(i+.5)/3,.5,.31,.5,gold,.24);
    }
  }else{
    angle=w.dir*Math.PI/2;
    if(gate){
      for(const sign of [-1,1]){
        for(let j=0;j<6;j++)block(sign*1.66,j*.46,0,.68,.45,4,timber());
        for(const side of [-1,1]){
          block(sign*1.63,0,side*2,.56,2.56,.24,wood);
          for(const y of [.2,2.23])block(sign*1.63,y,side*2,.66,.15,.34,gold);
        }
      }
      block(0,2.51,0,4,.55,4,wood);
      for(const sign of [-1,1]){
        block(0,2.65,sign*2,4.2,.14,.32,gold);
        block(0,2.82,sign*2,4.35,.27,.55,red,.88);
        block(0,2.45,sign*2,.62,.56,.5,gold,.72);
      }
    }else{
      block(0,-.08,0,3.78,3.18,3.78,0x482716);
      for(let side=0;side<4;side++){
        if(mask&(1<<side))continue;
        angle=side*Math.PI/2;
        for(let j=0;j<10;j++){
          const x=j*.4-1.8;
          block(x,-.08,-1.89,.394,3.18,.35,timber(),1,.085);
          block(x+.05,.38,-2.068,.024,1.1+rand(),.01,wood,.3,.002);
        }
        brace(-.94,.78);brace(.94,-.78);
        for(const y of [.38,2.66]){
          block(0,y,-2.09,4,.23,.18,wood);
          for(const x of [-1.65,0,1.65]){
            for(const offset of [-.06,.06])block(x+offset,y-.02,-2.19,.046,.27,.04,trim);
            block(x,y+.08,-2.2,.06,.06,.045,0x3b3024);
          }
        }
      }
    }
    angle=0;
    for(let i=0;i<12;i++){
      const z=(i-5.5)/3;
      block(0,3.06,z,4,.14,.326,timber());
      if(i%2===0)for(const x of [-1.48,1.48])block(x,3.198,z,.054,.013,.054,0x392b22);
    }
    for(let side=0;side<4;side++){
      if(mask&(1<<side))continue;
      angle=side*Math.PI/2;
      block(0,3.23,-1.82,4,.2,.2,wood);
      block(0,3.69,-1.82,4,.13,.18,trim);
      for(let j=0;j<8;j++){
        const x=j*.5-1.75,h=.72+rand()*.17;
        block(x,3.1,-1.94,.33,h,.31,timber(),1,.08);
        block(x,3.1+h,-1.94,.33,.29,.31,trim,.08,.025);
        block(x,3.6,-1.94,.35,.064,.34,0x442c21);
        block(x,3.51,-1.94,.35,.045,.34,0xd49a54);
      }
    }
    if(tower)for(let i=0;i<4;i++){
      angle=i*Math.PI/2;
      block(1.63,3.2,1.63,.34,1.65,.34,wood);
      for(const y of [3.48,4.64])block(1.63,y,1.63,.45,.14,.45,gold);
      for(let j=0;j<3;j++)block(1.63,4.82+j*.18,1.63,1.32-j*.32,.2,1.32-j*.32,j===0?0x792a1c:red,.64);
      block(1.63,5.36,1.63,.25,.48,.25,gold,.12);
      block(1.63,3.84,1.4,.47,.68,.05,red);
      block(1.63,4.04,1.36,.2,.2,.04,gold);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  g.userData.boardStarts=boardStarts;
  wallShapes.set(key,g);
  return g;
}
function wallMask(w,layout){
  let mask=0;
  wallDirs.forEach(([dx,dz],i)=>{
    const n=layout.get(wallKey(w.x+dx*4,w.z+dz*4));
    if(joinsSide(n,(i+2)%4)||(n?.type==='Stairs'&&n.dir===(i+2)%4))mask|=1<<i;
  });
  return mask;
}
function gateDoors(mesh,w,material){
  const frame=new T.Group();
  frame.rotation.y=w.dir*Math.PI/2;
  // Swing out past the lintel so both leaves stay visible from above.
  frame.position.set(w.dir?2.16:0,0,w.dir?0:2.16);
  mesh.add(frame);
  for(const sign of [-1,1]){
    const leaf=new T.Mesh(wallShape({type:'Door',dir:0},0),material);
    leaf.position.x=sign*1.31;
    leaf.scale.x=-sign;
    leaf.receiveShadow=true;
    frame.add(leaf);
  }
  return frame.children;
}
function advanceGates(dt,guests=[]){
  for(const w of walls.values()){
    if(!w.doors||w.pending)continue;
    const nearby=u=>{
      if(!u.visible||u.hp===0||u.forestEnemy||u.position.y>=.35)return false;
      const dx=Math.abs(u.position.x-w.x),dz=Math.abs(u.position.z-w.z);
      const across=w.dir%2?dz:dx,along=w.dir%2?dx:dz;
      return along<6&&across<3;
    };
    const open=guests.some(nearby)||shoppers.some(nearby)||villagers.some(nearby)||soldiers.some(nearby);
    const angle=T.MathUtils.clamp((w.angle||0)+(open?2.9:-2.2)*dt,0,Math.PI*.56);
    if(angle!==w.angle){
      dirty=true;
      w.angle=angle;
      w.doors[0].rotation.y=-angle;
      w.doors[1].rotation.y=angle;
    }
  }
  if(selectedFort)updateFortPanel();
}
const plannedTimber=rampartMaterial.clone();
Object.assign(plannedTimber,{transparent:true,opacity:.48,depthWrite:false});
function paintFortSite(w){
  const progress=w.progress||0;
  w.mesh.scale.y=w.pending&&progress ? .06+.94*progress : 1;
  const material=w.pending&&!progress?plannedTimber:rampartMaterial;
  if(w.mesh.material!==material)w.mesh.traverse(m=>{if(m.isMesh)m.material=material;});
  w.mesh.castShadow=!w.pending||progress>0;
}
function refreshWalls(){
  for(const w of walls.values()){
    const shape=wallShape(w,wallMask(w,walls));
    if(!w.mesh){
      w.mesh=new T.Mesh(shape,rampartMaterial);
      w.mesh.position.set(w.x,0,w.z);
      if(w.type==='Gate')w.doors=gateDoors(w.mesh,w,rampartMaterial);
      w.mesh.castShadow=w.mesh.receiveShadow=true;
      scene.add(w.mesh);
    }else w.mesh.geometry=shape;
    paintFortSite(w);
  }
  renderer.shadowMap.needsUpdate=true;
  dirty=true;
}
function restoreWalls(list=[]){
  villageCollapses.clear();
  for(const w of walls.values())scene.remove(w.mesh);
  walls.clear();
  for(const {x,z,type,dir,hp,pending,progress} of list)walls.set(wallKey(x,z),{x,z,type,dir,hp,pending,progress});
  refreshWalls();
}
const fortMenu=document.querySelector('#fortMenu');
let fortMode='',fortStart=null,fortDir=0,plan=[];
let gateManual=false,cornerManual=false;
function snapGateDirection(tile){
  // A gap between two wall ends takes priority over a wall alongside the cursor.
  const adjacent=wallDirs.map((_,i)=>neighbour(tile,i));
  const solid=w=>w&&w.type!=='Stairs';
  if(solid(adjacent[0])&&solid(adjacent[2]))return 1;
  if(solid(adjacent[1])&&solid(adjacent[3]))return 0;
  let horizontal=0,vertical=0;
  for(let i=0;i<4;i++){
    const w=adjacent[i];
    if(!solid(w))continue;
    if(i%2)horizontal++;else vertical++;
    // Follow the existing run even when hovering beside its middle.
    for(let j=0;j<4;j++){
      if(!solid(neighbour(w,j)))continue;
      if(j%2)horizontal+=2;else vertical+=2;
    }
  }
  return vertical>horizontal?1:0;
}
const ghosts=new T.Group();
scene.add(ghosts);
const ghostMaterials=[0x27da73,0xff2525].map(color=>new T.MeshLambertMaterial({
  vertexColors:true,transparent:true,opacity:.62,emissive:color,emissiveIntensity:.58,depthWrite:false
}));
let previousAnchor=null,fortPressed=false;
function snapFort(e){
  const p=mapPoint(e);
  return {x:4*Math.round(p.x/4),z:4*Math.round(p.z/4)};
}
function wallRun(end){
  if(!fortStart||fortMode!=='Wall')return [end];
  const start=fortStart,tiles=[start];
  if(end.x===start.x&&end.z===start.z)return tiles;
  const v=p=>new T.Vector3(p.x,0,p.z);
  const length=v(start).distanceTo(v(end));
  const tangent=previousAnchor?v(start).sub(v(previousAnchor)).normalize():v(end).sub(v(start)).normalize();
  const forward=v(end).sub(v(start)).normalize();
  const control=v(start).addScaledVector(tangent.dot(forward)<0?forward:tangent,Math.min(length*.36,10));
  const curve=new T.QuadraticBezierCurve3(v(start),control,v(end));
  // Rasterize the bend onto connected deck cells, including diagonal crossings.
  for(const p of curve.getPoints(Math.ceil(length*3))){
    const x=4*Math.round(p.x/4),z=4*Math.round(p.z/4);
    const last=tiles.at(-1);
    if(x===last.x&&z===last.z)continue;
    if(x!==last.x&&z!==last.z)tiles.push({x,z:last.z});
    tiles.push({x,z});
  }
  return [...new Map(tiles.map(t=>[wallKey(t.x,t.z),t])).values()];
}
function stopFort(){
  fortMode='';fortStart=previousAnchor=null;fortPressed=false;fortMenu.hidden=true;ghosts.clear();dirty=true;
}
const fortButton=document.querySelector('#fortButton');
const fortsUnlocked=()=>completedMissions.has('battleSouth');
function syncFortUnlock(){
  fortButton.hidden=!fortsUnlocked();
  if(fortButton.hidden&&fortMode)stopFort();
  if(!fortButton.hidden&&selected&&!selected.soldier)showFortPortraits();
}
fortButton.onclick=()=>{
  if(!fortsUnlocked()||!selected||selected.job||selected.work||fallenPalace||scouting)return;
  choose(null);
  fortMenu.hidden=false;
  fortMenu.querySelector('button').click();
};
const fortWoodIcon='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 40 40" stroke="#452810" stroke-width="1.5">'+resourceIcons.Wood+'</svg>';
document.querySelector('#fortButton small').innerHTML=fortWoodIcon+'From '+wallPrices.Wall+' Wood';
function showFortPortraits(){
  if(!fortsUnlocked())return;
  const main=document.querySelector('#fortButton canvas');
  if(main.dataset.ready)return;
  for(const portrait of fortMenu.querySelectorAll('canvas')){
    const type=portrait.dataset.piece;
    const piece={type,dir:0};
    const mesh=new T.Mesh(wallShape(piece,type==='Stairs'?1:10),rampartMaterial);
    if(type==='Gate')gateDoors(mesh,piece,rampartMaterial);
    drawBuildingPortrait(piece,0,portrait,mesh);
    if(type==='Wall')main.getContext('2d').drawImage(portrait,0,0);
  }
  main.dataset.ready='true';
}
for(const type of Object.keys(wallPrices)){
  const b=document.createElement('button');
  b.innerHTML=type==='Remove'
    ? '<svg class="fortHammer" aria-hidden="true" viewBox="0 0 56 56" stroke="#442613" stroke-width="2" stroke-linejoin="round"><g transform="rotate(40 28 28)"><rect x="24" y="12" width="8" height="40" rx="3" fill="#bc632b"/><path d="M27 21v23" stroke="#ffcb76"/><rect x="10" y="6" width="36" height="14" rx="3" fill="#89959b"/><path d="M14 9h28" stroke="#fff0cd"/><path d="M17 6v14M39 6v14"/></g></svg>Demolish<small class="fortCost">80% refund</small>'
    : `<canvas width="176" height="112" data-piece="${type}" aria-hidden="true"></canvas>${type}<small class="fortCost">${fortWoodIcon}${wallPrices[type]} Wood</small>`;
  b.onclick=()=>{
    fortMode=type;fortStart=previousAnchor=null;ghosts.clear();
    gateManual=false;
    cornerManual=false;
    if(type==='Gate')fortDir=0;
    for(const btn of fortMenu.children)btn.setAttribute('aria-pressed',String(btn===b));
    hint.textContent='Click to start a wall or place a tile · R rotates gates and stairs · Esc exits';
  };
  fortMenu.append(b);
}
function mapPoint(e,y=0){
  return {x:focus.x+(e.clientX-innerWidth/2)*span/innerHeight,
    z:focus.z+(e.clientY-innerHeight/2)*span/innerHeight/.8+y*.75};
}
const fortRay=new T.Raycaster();
let selectedFort=null;
const fortPanel=document.querySelector('#fortPanel');
const fortOutline=new T.Mesh(new T.RingGeometry(1.96*Math.SQRT2,2.04*Math.SQRT2,4,1,Math.PI/4),
  new T.MeshBasicMaterial({color:0xffdc79,depthTest:false,transparent:true,opacity:.85}));
fortOutline.rotation.x=-Math.PI/2;
const squareOutline=fortOutline.geometry;
const cornerShape=new T.Shape([new T.Vector2(-2,2),new T.Vector2(2,2),new T.Vector2(-2,-2)]);
cornerShape.holes.push(new T.Path([new T.Vector2(-1.92,1.92),new T.Vector2(-1.92,-1.8),new T.Vector2(1.8,1.92)]));
const cornerOutline=new T.ShapeGeometry(cornerShape);
fortOutline.visible=false;
fortOutline.renderOrder=8;
scene.add(fortOutline);
function pickFort(e){
  fortRay.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera);
  const hit=fortRay.intersectObjects(Array.from(walls.values(),w=>w.mesh),true)[0];
  if(!hit)return null;
  let root=hit.object;
  while(root.parent!==scene)root=root.parent;
  return wallAt(root.position.x,root.position.z);
}
function selectFort(w){
  selectedFort=w;
  fortPanel.hidden=!w;
  fortOutline.visible=!!w;
  if(!w)return;
  fortOutline.position.set(w.x,3.22,w.z);
  fortOutline.geometry=w.type==='Corner'?cornerOutline:squareOutline;
  fortOutline.rotation.z=w.type==='Corner'?-w.dir*Math.PI/2:0;
  document.querySelector('#fortName').textContent='Timber '+w.type;
  document.querySelector('#fortRefund').textContent='Refund '+Math.floor(wallPrices[w.type]*.8)+' wood';
  drawBuildingPortrait(w,0,document.querySelector('#fortPortrait'),w.mesh);
  updateFortPanel();
}
function updateFortPanel(){
  const w=selectedFort,bar=document.querySelector('#fortHP');
  const max=w.type==='Tower'?900:600;
  if(bar.max!==max||bar.value!==w.hp){
    bar.max=max;bar.value=w.hp;
    document.querySelector('#fortHealth').textContent=w.hp+' / '+max+' HP';
  }
  const status=w.pending?(w.progress?'Building '+Math.floor(w.progress*100)+'%':'Waiting for builder'):w.doors?(w.angle>0?'Open':'Closed')+' · Enemies locked out':'';
  const label=document.querySelector('#fortStatus');
  if(label.textContent!==status)label.textContent=status;
  document.querySelector('#destroyFort').disabled=!!fallenPalace;
}
document.querySelector('#closeFort').onclick=()=>selectFort(null);
document.querySelector('#destroyFort').onclick=()=>{
  if(!selectedFort||scouting||fallenPalace)return;
  supplies.Wood+=Math.floor(wallPrices[selectedFort.type]*.8);
  breakFort(selectedFort);
  updateStock();
};
function nextFortSite(unit,queue){
  unit.job=null;
  assignRoute(unit,[]);
  while(queue.length){
    const site=walls.get(queue[0]);
    if(site?.pending){
      const route=findRoute(unit,null,null,(x,z)=>Math.max(Math.abs(x-site.x),Math.abs(z-site.z))===3);
      if(route){
        unit.unreachable=false;
        unit.job={fortQueue:queue,name:site.type,elapsed:0,duration:site.type==='Tower'?5:3};
        assignRoute(unit,route);
        return;
      }
      // A later placement may have sealed off this side of the wall.
      supplies.Wood+=wallPrices[site.type];
      walls.delete(queue[0]);
      scene.remove(site.mesh);
      unit.unreachable=true;
      refreshWalls();
    }
    queue.shift();
  }
}
function advanceFortBuild(unit,job,dt){
  const site=walls.get(job.fortQueue[0]);
  if(!site?.pending)return nextFortSite(unit,job.fortQueue);
  unit.desiredYaw=Math.atan2(site.x-unit.position.x,site.z-unit.position.z);
  job.elapsed+=dt;
  const previous=site.progress||0;
  site.progress=Math.min(1,job.elapsed/job.duration);
  const max=site.type==='Tower'?900:600;
  site.hp+=Math.floor((max-1)*site.progress)-Math.floor((max-1)*previous);
  if(site.progress===1){
    delete site.pending;
    delete site.progress;
    unit.built++;
  }
  paintFortSite(site);
  renderer.shadowMap.needsUpdate=true;
  if(!site.pending){
    nextFortSite(unit,job.fortQueue.slice(1));
    updateStock();
    saveGame();
  }
}
function fortPreview(e){
  if(!fortsUnlocked()){stopFort();return false;}
  let end=snapFort(e);
  if(fortMode==='Gate'&&!gateManual)fortDir=snapGateDirection(end);
  if(fortMode==='Corner'&&!cornerManual){
    const mask=wallMask(end,walls);
    let best=-1;
    for(let i=0;i<4;i++){
      const score=((mask>>i)&1)+((mask>>((i+3)%4))&1);
      if(score>best){best=score;fortDir=i;}
    }
  }
  if(fortMode==='Remove'){
    const hit=pickFort(e);
    if(hit)end=hit;
  }
  plan=[];ghosts.clear();
  const layout=new Map(walls);
  for(const {x,z} of wallRun(end)){
    const old=wallAt(x,z);
    if(old&&fortMode==='Wall'&&hasDeck(old))continue;
    const tile={x,z,type:fortMode,dir:fortMode==='Gate'?fortDir%2:['Stairs','Corner'].includes(fortMode)?fortDir:0};
    plan.push(tile);
    if(fortMode!=='Remove')layout.set(wallKey(x,z),tile);
  }
  const cost=plan.length*wallPrices[fortMode];
  const units=[...allUnits(),...(raid?.foes||[])];
  const checks=plan.map(t=>{
    if(fortMode==='Remove')return !!wallAt(t.x,t.z);
    if(t.type==='Corner'){
      for(const dx of [-1.5,-.5,.5,1.5])for(const dz of [-1.5,-.5,.5,1.5]){
        const x=t.x+dx,z=t.z+dz;
        if(cornerDepth(t,x,z)>=0&&blocked(x,z,.5,.5))return false;
      }
    }else if(blocked(t.x,t.z,2,2))return false;
    if(units.some(u=>[u.position,...u.route].some(p=>Math.abs(p.x-t.x)<=2&&Math.abs(p.z-t.z)<=2)))return false;
    if(t.type==='Stairs'){
      const [dx,dz]=wallDirs[t.dir];
      return joinsSide(neighbour(t,t.dir),(t.dir+2)%4)&&!blocked(t.x-dx*3,t.z-dz*3,.4,.4);
    }
    return true;
  });
  const affordable=supplies.Wood>=cost;
  const valid=!!selected&&!selected.soldier&&!selected.work&&(!selected.job||selected.job.fortQueue)&&!fallenPalace&&!scouting&&affordable&&checks.every(Boolean)&&(plan.length>0||fortMode==='Wall'&&!fortStart&&hasDeck(wallAt(end.x,end.z)));
  plan.forEach((t,i)=>{
    const remove=t.type==='Remove';
    const model=remove?wallAt(t.x,t.z):t;
    if(!model)return;
    const ghost=new T.Mesh(wallShape(model,wallMask(model,layout)),ghostMaterials[remove||!checks[i]||!affordable?1:0]);
    if(model.type==='Gate')gateDoors(ghost,model,ghost.material);
    ghost.position.set(t.x,0,t.z);
    if(remove)ghost.scale.setScalar(1.03);
    ghosts.add(ghost);
  });
  if(fortMode==='Remove'){
    const target=wallAt(end.x,end.z);
    hint.textContent=target?'Click to demolish '+target.type+' · Recover '+Math.floor(wallPrices[target.type]*.8)+' wood · Esc exit':'Point at a wall piece · Esc exit';
    return valid;
  }
  const orientation=['North','East','South','West'][fortDir];
  const action=fortMode==='Wall'?(fortStart?'Click to build and continue':'Click to set start'):'Click to '+(fortMode==='Remove'?'remove':'build');
  hint.textContent=fortMode+' · '+cost+' wood · '+(fortMode==='Stairs'?'Climb '+orientation+' · ':fortMode==='Gate'?'Passage '+(fortDir%2?'E/W':'N/S')+' · ':'')+
    (valid?action:!affordable?'Need more wood':fortMode==='Stairs'?'Aim stairs at a wall':'Blocked')+' · R rotate · Esc exit';
  return valid;
}
canvas.addEventListener('pointerdown',e=>{
  if(!fortMode||e.button!==0||keys.has('Space'))return;
  e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId);
  fortPressed=true;
},true);
canvas.addEventListener('pointermove',e=>{
  if(fortMode&&!drag){pointer=e;fortPreview(e);e.stopImmediatePropagation();}
},true);
canvas.addEventListener('pointerup',e=>{
  if(!fortMode||!fortPressed||e.button!==0)return;
  fortPressed=false;
  e.stopImmediatePropagation();
  if(fortPreview(e)){
    if(fortMode==='Wall'&&!fortStart){
      fortStart=snapFort(e);
      fortPreview(e);
      return;
    }
    for(const t of plan){
      const key=wallKey(t.x,t.z);
      if(t.type==='Remove'){
        const old=walls.get(key);
        supplies.Wood+=Math.floor(wallPrices[old.type]*.8);
        breakFort(old);
      }else{
        t.hp=1;
        t.pending=true;
        walls.set(key,t);
        forest.clear({...t,w:2,d:2});
        supplies.Wood-=wallPrices[t.type];
      }
    }
    if(fortMode!=='Remove'){
      refreshWalls();
      const keys=plan.map(t=>wallKey(t.x,t.z));
      if(selected.job)selected.job.fortQueue.push(...keys);
      else nextFortSite(selected,keys);
      saveGame();
    }
    updateStock();
    if(fortMode==='Gate')gateManual=false;
    if(fortMode==='Corner')cornerManual=false;
    if(fortMode==='Wall'){
      const end=snapFort(e);
      if(end.x!==fortStart.x||end.z!==fortStart.z){previousAnchor=fortStart;fortStart=end;}
      else fortStart=previousAnchor=null;
    }
    ghosts.clear();
    hint.textContent=fortStart?'Move to preview the next section · Esc exit':'Click to place another · Esc exit';
  }
},true);
canvas.addEventListener('pointercancel',stopFort);
addEventListener('keydown',e=>{
  if(fortMode&&e.code==='KeyR'&&!e.repeat){
    if(fortMode==='Gate')gateManual=true;
    if(fortMode==='Corner')cornerManual=true;
    fortDir=(fortDir+1)%4;
    if(pointer)fortPreview(pointer);
  }
});
function stairFoot(t){
  const [x,z]=wallDirs[t.dir];
  return {x:t.x-3*x,z:t.z-3*z};
}
function deckRoute(start,end){
  const queue=[start],prev=new Map([[start,null]]);
  for(const tile of queue){
    if(tile===end){
      const route=[];
      for(let w=end;w;w=prev.get(w)){
        const {x,z,y}=deckCenter(w);
        route.push({x,z,y});
      }
      return route;
    }
    for(let i=0;i<4;i++){
      const next=neighbour(tile,i);
      if(deck(next)&&joinsSide(tile,i)&&joinsSide(next,(i+2)%4)&&!prev.has(next)){prev.set(next,tile);queue.push(next);}
    }
  }
}
function stairPath(t){
  const [x,z]=wallDirs[t.dir];
  return Array.from({length:13},(_,i)=>({x:t.x+x*(2-i/3),z:t.z+z*(2-i/3),y:wallHeight*(1-i/12)}));
}
function walkFort(u,destination,goal){
  const from=u.position.y>0?wallAt(u.position.x,u.position.z):null;
  if(from?.type==='Stairs'&&destination){
    const top=neighbour(from,from.dir);
    const path=deck(top)&&joinsSide(top,(from.dir+2)%4)&&deckRoute(top,destination);
    if(path)return [goal,...path,...stairPath(from).filter(p=>p.y>u.position.y)];
  }
  if(from&&deck(from)&&destination){
    const path=deckRoute(from,destination);
    if(path)return [goal,...path];
  }
  for(const t of walls.values()){
    if(t.pending||t.type!=='Stairs')continue;
    const top=neighbour(t,t.dir),foot=stairFoot(t);
    if(!deck(top)||!joinsSide(top,(t.dir+2)%4))continue;
    if(!from&&destination){
      const path=deckRoute(top,destination);
      const approach=path&&findRoute(u,foot);
      if(approach)return [goal,...path,...stairPath(t),...approach];
    }else if(from&&!destination){
      const path=from===t?[]:deck(from)&&deckRoute(from,top);
      const ground=path&&findRoute({position:foot},goal);
      if(ground)return [...ground,foot,...stairPath(t).reverse().filter(p=>from!==t||p.y<u.position.y),...path];
    }
  }
}
function fortOrder(e){
  const archers=selection.filter(u=>u.archer&&!u.horseman);
  if(!archers.length||!walls.size)return false;
  const p=mapPoint(e,wallHeight),target=wallAt(p.x,p.z);
  const onDeck=deck(target)&&(target.type!=='Corner'||cornerDepth(target,p.x,p.z)>=0);
  if(!onDeck&&!archers.some(u=>u.position.y>0))return false;
  const ground=mapPoint(e);
  const slots=onDeck?Array.from(walls.values()).filter(deck).flatMap(t=>t.type==='Corner'?[deckCenter(t)]:[-.84,.84].flatMap(dx=>[-.84,.84].map(dz=>({x:t.x+dx,z:t.z+dz,y:wallHeight,t}))))
    .filter(s=>deckRoute(target,s.t)&&!soldiers.some(u=>!archers.includes(u)&&u.archer&&Math.hypot((u.route[0]||u.position).x-s.x,(u.route[0]||u.position).z-s.z)<.8))
    .sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z)):villageSlots(archers.length,Math.round(ground.x),Math.round(ground.z));
  let departure=0;
  for(const u of archers){
    const s=slots.shift();
    if(!s){scoutNotice('No free battlement positions');break;}
    const goal={x:s.x,z:s.z,y:s.y||0};
    const path=onDeck||u.position.y?walkFort(u,s.t,goal):findRoute(u,goal);
    if(!path){scoutNotice('No connected route · Build stairs beside the wall');continue;}
    u.pursuing=u.raidTarget=null;
    assignRoute(u,path);
    if(!departure)showMovePing(camera,onDeck?p.x:ground.x,onDeck?p.z:ground.z,goal.y);
    u.fortDelay=departure;
    departure+=.28;
  }
  return true;
}
function breachRoute(u,wall,approach){
  if(!wall){
    const path=findRoute(u,null,null,(x,z)=>wallDirs.some(([dx,dz])=>{
      wall=wallAt(x+dx,z+dz);
      return !!wall;
    }));
    if(!path)return;
    approach=path[0];
  }
  const dx=approach.x-wall.x,dz=approach.z-wall.z;
  const nx=Math.abs(dx)>=Math.abs(dz)?Math.sign(dx):0,nz=nx?0:Math.sign(dz);
  const reserved=raid.foes.filter(f=>f!==u&&f.hp>0&&f.breachSpot).map(f=>f.breachSpot);
  const spots=new Map();
  function offer(side,depth,target){
    const x=wall.x+nx*depth-nz*side,z=wall.z+nz*depth+nx*side;
    if(reserved.some(p=>Math.hypot(x-p.x,z-p.z)<1.4))return;
    spots.set(wallKey(x,z),{x,z,target,facing:Math.atan2(-nx,-nz)});
  }
  // Two shoulders per four-unit panel. Spread the front line to connected panels.
  for(const side of [0,-4,4]){
    const tile=walls.get(wallKey(wall.x-nz*side,wall.z+nx*side));
    if(tile)for(const offset of [-1,1])offer(side+offset,3,tile);
  }
  const reach=()=>spots.size?findRoute(u,null,null,(x,z)=>spots.has(wallKey(x,z))):null;
  let path=reach();
  if(!path){
    spots.clear();
    for(let row=5;row<=15;row+=2)
      for(let side=-5;side<=5;side+=2)offer(side,row,null);
    path=reach();
  }
  const spot=path&&spots.get(wallKey(path[0].x,path[0].z));
  u.breachSpot=spot||{x:u.position.x,z:u.position.z,target:null};
  u.breach=spot?.target||wall;
  u.breachCount=raid.foes.length;
  return path||[];
}
function breakFort(w){
  if(w===selectedFort)selectFort(null);
  const key=wallKey(w.x,w.z);
  walls.delete(key);
  if(w.pending)for(const unit of villagers){
    const queue=unit.job?.fortQueue;
    if(!queue?.includes(key))continue;
    if(queue[0]===key)nextFortSite(unit,queue.slice(1));
    else queue.splice(queue.indexOf(key),1);
    updateStock();
  }
  if(!w.pending||w.progress>0)villageCollapses.breakTimbers(w.mesh);
  scene.remove(w.mesh);
  const above=p=>p.y>0&&Math.round(p.x/4)*4===w.x&&Math.round(p.z/4)*4===w.z;
  for(const u of [...villagers,...soldiers,...(raid?.foes||[])]){
    if(above(u.position)){
      if(u.hp===0)u.position.y=0;
      else u.fallSpeed=0;
      u.pursuing=u.raidTarget=null;
      assignRoute(u,[]);
    }else if(u.route.some(above))assignRoute(u,[]);
  }
  for(const foe of raid?.foes||[]){
    if(foe.breach)assignRoute(foe,[]);
    foe.breach=foe.breachSpot=null;foe.pursuing=null;foe.repath=0;
  }
  refreshWalls();saveGame();
}
function siegeTick(u){
  const w=u.breach;
  if(!w)return false;
  if(u.route.length)return true;
  const spot=u.breachSpot;
  u.desiredYaw=spot?.facing??Math.atan2(w.x-u.position.x,w.z-u.position.z);
  if(!spot?.target||Math.hypot(u.position.x-spot.x,u.position.z-spot.z)>.45){
    if(spot?.target||u.breachCount!==raid.foes.length){
      u.breach=u.breachSpot=u.pursuing=null;
      return false;
    }
    return true;
  }
  if(raid.cooldowns.has(u))return true;
  u.attack='attack1';
  raid.cooldowns.set(u,1.2);
  w.hp-=40;
  if(w.hp<=0)breakFort(w);
  return true;
}
function defendFromWall(u,foes){
  const tile=wallAt(u.position.x,u.position.z);
  if(u.route.length||!deck(tile)||raid.cooldowns.has(u))return;
  const range=tile.type==='Tower'?19:15;
  const near=f=>f.hp>0&&raidDistance(u,f)<=range;
  const target=u.raidTarget&&near(u.raidTarget)?u.raidTarget:foes.find(near);
  if(!target)return;
  const p=u.position;
  u.desiredYaw=Math.atan2(target.position.x-p.x,target.position.z-p.z);
  raid.cooldowns.set(u,1.2);
  u.attack='attack1';
  shootRaidArrow(p.x,p.y+1.6,p.z,target,17);
}
