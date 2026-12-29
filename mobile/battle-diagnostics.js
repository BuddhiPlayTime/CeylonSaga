// Loaded only by stage-battle.mjs, never by the game or web app.
async function installBattleDiagnostics(resetSample){
  const defaults={vat:['VAT troops',true],
    animation:['Unit animations',true], units:['Unit rendering',true],
    paths:['Pathfinding',true],collision:['Unit collisions',true],
    bars:['Health bars',healthBarsOption.checked], shadows:['Shadows',renderer.shadowMap.enabled],
    foliage:['Foliage',true],buildings:['Buildings',true],resolution:['Normal resolution',true]
  };
  const storage='battle-test-v1';
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(storage))||{}}catch{}
  const state={},boxes={};
  const troops=[...soldiers,...raid.foes,...villagers];
  const foliage=[];
  scene.traverse(o=>{
    if(o.isInstancedMesh&&/^(Coconut palm |Palmyra palm|Banana |Mango tree)/.test(o.name))foliage.push(o);
  });
  const grass=scene.getObjectByName('Grass tufts');
  const buildingsToDraw=placed.flatMap(site=>[site.model,...(site.fields||[]).map(field=>field.crop.parent)]);
  const css=document.createElement('style');
  css.textContent=`
    #diag,#statsBar{position:fixed;z-index:125;font:600 12px/1.25 Arial;color:#ffecc4}
    #diag{top:max(5px,env(safe-area-inset-top));left:max(6px,env(safe-area-inset-left))}
    #diag button{min-height:40px;padding:4px 10px;font:bold 13px Arial;border-radius:9px}
    #diagBox,#statsBar{background:#10251ef5;border:1px solid #caa05c;border-radius:10px}
    #diagBox{position:absolute;top:44px;width:min(300px,88vw);padding:7px;max-height:calc(100dvh - 75px - env(safe-area-inset-top) - env(safe-area-inset-bottom));overflow:auto;touch-action:pan-y;box-sizing:border-box}
    #switches{display:grid;grid-template-columns:1fr 1fr;gap:4px}
    #diag label{display:flex;align-items:center;gap:5px;min-height:39px;padding:0 5px;background:#ffffff0c;border-radius:6px;cursor:pointer}
    #diag input{accent-color:#eab65a;width:18px;height:18px;margin:0;flex:none}
    #diagBox p{margin:6px 3px;color:#c7d8bc;font-size:11px}
    #statsBar{right:max(5px,env(safe-area-inset-right));bottom:max(6px,env(safe-area-inset-bottom));padding:5px 8px;font-variant-numeric:tabular-nums;pointer-events:none}
    #diag #diagOpen{color:#142c22;background:#f3cb79}
    #arena{max-width:calc(100vw - 175px)}
    @media(max-width:750px){#arena{gap:4px;padding:3px;font-size:11px}#arena button{padding:3px 5px;font-size:12px}#diag button{padding:3px 6px}#statsBar{font-size:11px}}
    @media(max-width:600px){#arena{max-width:none}#diag{top:57px}#diagBox{max-height:calc(100dvh - 114px)}#statsBar{bottom:40px}}
  `;
  document.head.append(css);
  const menu=document.createElement('div'),stats=document.createElement('div');
  menu.id='diag';stats.id='statsBar';
  menu.innerHTML='<button id="diagOpen" aria-expanded="false">Tests</button><div id="diagBox" hidden><div id="switches"></div><p>Changing VAT restarts the test. Unchecked resolution halves width and height. Reset keeps your switches.</p><button id="diagRestore">Restore defaults</button></div>';
  document.body.append(menu,stats);
  const open=menu.querySelector('#diagOpen'),box=menu.querySelector('#diagBox');
  open.onclick=()=>{box.hidden=!box.hidden;open.setAttribute('aria-expanded',String(!box.hidden))};
  // Pose LOD sets visibility every frame. Apply the render filter after that
  // step so movement, targeting and the individual mixers continue normally.
  const drawWorld=renderer.render.bind(renderer);
  renderer.render=function(world,view){
    if(world===scene){
      window.battleVAT?.update();
      for(const u of troops)if(!state.units||u.vatState)u.bodyGroup.visible=false;
    }
    return drawWorld(world,view);
  };
  const mixerUpdate=T.AnimationMixer.prototype.update;
  const mixers=new Set(troops.map(u=>u.mixer).filter(Boolean));
  T.AnimationMixer.prototype.update=function(dt){
    if(!state.animation&&mixers.has(this))return this;
    return mixerUpdate.call(this,dt);
  };
  const separate=separateRaidFighters,obstacles=battleObstacles;
  separateRaidFighters=(foes,dt)=>{if(state.collision)separate(foes,dt)};
  battleObstacles=u=>state.collision?obstacles(u):null;
  const search=findRoute,route=raidPath;
  findRoute=function(unit,goal,...args){
    if(!state.paths&&unit.soldier&&goal)return [{x:goal.x,z:goal.z}];
    return search(unit,goal,...args);
  };
  raidPath=function(u,target,palace,inReach,free,grids){
    const available=state.collision?free:()=>true;
    if(state.paths)return route(u,target,palace,inReach,available,grids);
    // Direct steering intentionally ignores static obstacles during this test.
    const q=target.position||target;
    const angle=Math.atan2(u.position.z-q.z,u.position.x-q.x);
    const reach=u.archer?8:1.55;
    for(let i=0;i<12;i++){
      const a=angle+i*2.4,x=q.x+Math.cos(a)*(reach+(palace?target.w:0)),
        z=q.z+Math.sin(a)*(reach+(palace?target.d:0));
      if(inReach(x,z)&&available(x,z))return [{x,z}];
    }
    return [{x:q.x,z:q.z}];
  };
  const normalSize=mobileSize;
  mobileSize=(r,c)=>{
    normalSize(r,c);
    if(state.resolution===false)r.setDrawingBufferSize(innerWidth,innerHeight,r.getPixelRatio()*.5);
  };
  function apply(key){
    const on=state[key];
    switch(key){
      case 'units':
        for(const u of troops)u.bodyGroup.visible=on;
        break;
      case 'paths':case 'collision':
        raid?.pathCache?.clear();
        raid?.routeRequests?.clear();
        if(raidInCombat())for(const u of troops)if(u.soldier&&u.hp!==0&&(u.pursuing||u.forestEnemy)){
          assignRoute(u,[]);u.repath=0;u.scanDelay=0;
        }
        break;
      case 'bars':
        healthBarsOption.checked=on;
        if(raid?.bars){
          raid.bars.canvas.hidden=!on;
          raid.bars.clearRect(0,0,raid.bars.canvas.width,raid.bars.canvas.height);
          raid.barRects.length=0;
        }
        break;
      case 'shadows':sun.castShadow=renderer.shadowMap.enabled=on;break;
      case 'foliage':
        for(const o of foliage)o.visible=on;
        if(grass)grass.material.visible=on;
        break;
      case 'buildings':for(const o of buildingsToDraw)o.visible=on;break;
      case 'resolution':resize();break;
    }
    renderer.shadowMap.needsUpdate=dirty=true;
  }
  function changed(){
    try{localStorage.setItem(storage,JSON.stringify(state))}catch{}
    open.textContent='Tests'+(Object.keys(state).some(k=>state[k]!==defaults[k][1])?' •':'');
    resetSample();
  }
  for(const [key,[label,initial]] of Object.entries(defaults)){
    const row=document.createElement('label'),input=document.createElement('input');
    input.type='checkbox';input.id='test-'+key;
    boxes[key]=input;
    input.checked=state[key]=typeof saved[key]==='boolean'?saved[key]:initial;
    input.onchange=()=>{state[key]=input.checked;apply(key);changed();if(key==="vat")location.reload()};
    row.append(input,label);menu.querySelector('#switches').append(row);
  }
  function applyAll(){for(const key in state)apply(key);changed()}
  menu.querySelector('#diagRestore').onclick=()=>{
    for(const key in defaults)state[key]=boxes[key].checked=defaults[key][1];
    applyAll();if(!window.battleVAT)location.reload();
  };
  quality.addEventListener('change',()=>{
    defaults.shadows[1]=state.shadows=boxes.shadows.checked=renderer.shadowMap.enabled;
    applyAll();
  });
  healthBarsOption.addEventListener('change',()=>{
    state.bars=boxes.bars.checked=healthBarsOption.checked;
    apply('bars');changed();
  });
  applyAll();
  if(state.vat)try{window.battleVAT=await installBattleVAT(troops,state)}catch(error){console.error(error);boxes.vat.checked=state.vat=false}
  return ()=>{
    const draw=renderer.info.render;
    stats.innerHTML=(window.battleVAT?"VAT · ":"Rig · ")+draw.triangles.toLocaleString('en-US')+' triangles · '+draw.calls+' draw calls<br>'+
      canvas.width+' × '+canvas.height+' · '+(state.resolution?'Normal':'Half')+' resolution';
  };
}

