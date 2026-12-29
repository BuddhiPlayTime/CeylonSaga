// Offline-only entry point for the separate Android benchmark build.
(async()=>{
  const el=id=>document.getElementById(id);
  const status=el('loginStatus');
  status.textContent='Preparing battle test…';
  try{
    window.queueCloudSave=()=>{};
    await Promise.all([...el('gameScripts').content.querySelectorAll('script')].map(source=>
      new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.async=false;
        script.onload=resolve;
        script.onerror=()=>reject(Error('Cannot load '+source.src));
        script.src=source.src;
        document.body.append(script);
      })));
    const main=document.querySelector('main'),story=el('story');
    main.hidden=false;
    resize();
    loadCampaign({completedMissions:campaignChapters.map(m=>m.id)});
    ensurePalace();
    let palace=placed.find(s=>s.kind===palaceKind);
    savesReady=false;
    const village=location.hash==='#village';
    const south=!village&&location.hash!=='#lines';
    const center=south?0:village?palace.z:21;
    const entries=[];
    if(south){
      // Same village and defenders as the campaign developer fixture.
      palace.level=2;
      palace.health=buildingHealth(palace);
      function addBuilding(type,x0,z0){
        const def=buildings[type],w=def.size[0]/2,d=def.size[1]/2;
        let spot,best=Infinity;
        for(let x=-45;x<=45;x++)for(let z=-45;z<=45;z++){
          const distance=(x-x0)**2+(z-z0)**2;
          if(distance>=best||blocked(x,z,w+1,d+1))continue;
          spot={x,z,w,d};best=distance;
        }
        if(!spot)throw Error('No space for '+def.name);
        const model=buildingModel(type,1).clone();
        model.position.set(spot.x,.08,spot.z);
        const site={...spot,kind:type,level:1,core:type===1?3:null,model,delivered:0,health:maxHealth[type]};
        placed.push(site);
        forest.clear(site);
        if(type===1){
          beginPlanting(null,{site});
          for(const field of site.fields){field.growth=1;field.crop.visible=true;}
        }
      }

      for(const args of [[1,-15,5],[3,17,8],[4,17,-9],[0,-12,-12],[7,0,17],[6,0,-21],[2,7,5],[2,-7,4],
        [0,-24,-32],[0,0,-32],[0,24,-32]])addBuilding(...args);
      for(const site of placed)if([0,2,6].includes(site.kind)){
        site.level=2;site.health=buildingHealth(site);
      }
      const data=snapshot();
      data.resources={Wood:2000,Stone:2000,Gold:2000,Coal:500,Food:2000};
      for(const x of [-4,4])data.units.push({...data.units[0],x,z:4,route:[]});
      data.soldiers=Array.from({length:32},(_,i)=>({
        x:(i%8-3.5)*1.35,z:6+Math.floor(i/8)*1.7,archer:i<16,angle:0,route:[]
      }));
      restoreGame(data);
      palace=placed.find(b=>b.kind===palaceKind);
      span=46;
      startSouthBattle('southBattle');
      raid.onWaveEnd=lost=>{finish(lost?'Defeat':'Victory');raid=null;};
    }else if(village){
      // Fixed, asymmetric obstacles make repeat runs comparable.
      for(const [type,x0,z0] of [[0,-14,-5],[0,14,2],[6,1,-16],[3,-11,12],[7,5,14],[0,21,-10]]){
        const def=buildings[type],w=def.size[0]/2,d=def.size[1]/2;
        let spot,best=Infinity;
        for(let x=x0-6;x<=x0+6;x++)for(let z=center+z0-6;z<=center+z0+6;z++){
          const score=(x-x0)**2+(z-center-z0)**2;
          if(score>=best||blocked(x,z,w+1,d+1))continue;
          best=score;spot={x,z,w,d};
        }
        if(!spot)continue;
        const model=buildingModel(type,1).clone();
        model.visible=true;
        model.position.set(spot.x,.08,spot.z);
        placed.push({...spot,model,kind:type,level:1,name:def.name,health:maxHealth[type],delivered:0});
        scene.add(model); forest.clear(spot);paintFoundation(spot);
      }
      const taken=[];
      function scatter(x0,z0){
        let best=Infinity,point;
        for(let x=x0-10;x<=x0+10;x++)for(let z=z0-10;z<=z0+10;z++){
          const d=(x-x0)**2+(z-z0)**2;
          if(d>=best||blocked(x,z,1,1)||taken.some(p=>(p.x-x)**2+(p.z-z)**2<5))continue;
          point={x,z};best=d;
        }
        if(!point)throw Error('No open spawn point');
        taken.push(point);forest.clear({...point,w:1.2,d:1.2});
        return point;
      }
      const squads=[[-8,-10,-30,-15],[8,-7,17,-24],[-6,5,-29,9],[12,9,32,7],[0,7,-7,28]];
      for(const [ax,az,bx,bz] of squads)for(let i=0;i<6;i++){
        const archer=i>=4;
        const a=scatter(ax+3*(i%3-1),center+az+3*Math.floor(i/3));
        const b=scatter(bx+3*(i%3-1),center+bz+3*Math.floor(i/3));
        const unit=spawnSoldier(a.x,a.z,{archer});
        unit.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);
        unit.hp=120;soldiers.push(unit);entries.push({...b,archer});
      }
    }else{
      forest.clear({x:0,z:center,w:17,d:16});

      for(let i=0;i<30;i++){
        const row=Math.floor(i/10),x=(i%10-4.5)*2.3,d=6+row*2.45,archer=row===2;
        const u=spawnSoldier(x,center-d,{archer});
        u.hp=120;
        soldiers.push(u);
        entries.push({x,z:center+d,archer});
      }
    }
    if(!south){
    raid={story,main,palace,entries,waveSize:30,foes:[],shots:[],cooldowns:new Map(),zoom:38,
      onWaveEnd(lost){finish(lost?'Defeat':'Victory');raid=null;}};
    main.classList.add('raiding');
    story.className='tutorial';
    story.hidden=false;
    if(entries.length!==30||soldiers.length!==30)throw Error('Incomplete armies');
    launchRaid();
    for(const u of raid.foes){u.raidVisitor=false;u.rotation.y=village?Math.atan2(palace.x-u.position.x,center-u.position.z):Math.PI;}
    }
    granaryTutorial='raidWon';
    focus.set(0,0,center);
    span=south?46:village?62:38;
    let routeTime=0,peak=0;
    const routeTick=processRaidRoutes;
    processRaidRoutes=function(grids){
      const t=performance.now();
      routeTick(grids);
      const cost=performance.now()-t;
      routeTime+=cost;peak=Math.max(peak,cost);
    };
    const style=document.createElement('style');
    style.textContent=`
    main > :not(#game,#story,#settingsButton,#graphicsPanel,#groupPanel,#build,#selectionBox),
    #story .mission,#story .raidDirection {display:none!important}
    #arena{position:fixed;z-index:120;top:max(5px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:9px;padding:6px 9px;background:#10251ef5;border:1px solid #cea762;border-radius:12px;color:#fff2cb;font:600 13px/1.35 Arial;white-space:nowrap;font-variant-numeric:tabular-nums}
    #arena b{color:#ffda88} #arena button{font:700 14px Arial;padding:5px 12px;min-height:40px;border-radius:8px}
    #arena button:first-of-type{background:#ffda88;color:#17271d}
    @media(max-width:650px){#arena{gap:5px;font-size:11px;padding:4px}#arena button{padding:4px 6px;font-size:12px}}
    #arena button:disabled{opacity:.62}
    `;
    document.head.append(style);
    const panel=document.createElement('div');
    panel.id='arena';
    panel.innerHTML='<div><b id="armyCount">30 vs 30</b><br><span id="arenaLive">Warming up</span></div><div id="average">Idle —<br>Fight —</div><button disabled>Fight</button><button>Reset</button>';
    panel.insertAdjacentHTML('beforeend','<button id="switchArena">'+(village?'Try lines':'Try village')+'</button><div id="routeCost">Paths<br>—</div>');
    document.body.append(panel);
    if(south){
      el('armyCount').textContent=soldiers.length+' vs '+raid.foes.length;
      el('switchArena').textContent='Try village';
      const title=document.createElement('div');
      title.style.cssText='position:fixed;left:8px;bottom:8px;padding:5px 10px;border-radius:7px;background:#132a21ef;color:#ffe2a2;pointer-events:none;font:600 13px Arial';
      title.id='southStats';
      title.textContent='Battle of South · Defend the Royal Palace';
      document.body.append(title);
    }else if(!village)el('switchArena').textContent='Try South';
    el('switchArena').onclick=()=>{location.hash=south?'village':village?'lines':'south';location.reload()};
    const [start,restart]=panel.querySelectorAll('button');
    restart.onclick=()=>location.reload();
    let count=0,ms=0,contactFrames=0,contactMs=0;
    let phase='warm',last=performance.now(),frames=0,elapsed=0,idle='—',fight='—',began=last;
    function finish(result){
      phase='done';start.textContent=result;start.disabled=true;granaryTutorial='raidWon';
    }
    start.onclick=()=>{
      if(phase!=='idle')return;
      granaryTutorial=south?'southBattle':'raid';
      phase='fight';count=ms=0;start.disabled=true;start.textContent='Fighting';
      began=last=performance.now();frames=elapsed=0;
    };
    const diagnostics=await installBattleDiagnostics(()=>{
      count=ms=contactFrames=contactMs=frames=elapsed=routeTime=peak=0;
      last=began=performance.now();
      if(phase==='idle')idle='—';
      if(phase==='fight')fight='—';
    });
    function sample(now){
      if(document.hidden||now-last>1000){last=began=now;frames=elapsed=0;return requestAnimationFrame(sample);}
      if(phase==='warm'||phase==='idle'){
        for(const foe of raid.foes)animateUnit(foe,Math.min(.05,(now-last)/1000));
      }
      if(!south){focus.set(0,0,center);span=village?62:38;}
      frames++;elapsed+=now-last;last=now;
      if(elapsed>=500){
        diagnostics();
        const friends=soldiers.filter(s=>s.hp!==0).length,enemies=raid?.foes.filter(s=>s.hp>0).length||0;
        el('routeCost').innerHTML='Paths '+(routeTime/frames).toFixed(1)+' ms<br>Peak '+peak.toFixed(1)+' ms';
        routeTime=peak=0;
        if(south){
          if(phase==='fight'&&(raid?.foes.some(f=>f.chase||f.attack)||soldiers.some(u=>u.attack))){
            contactFrames+=frames;contactMs+=elapsed;
          }
          el('southStats').textContent='Battle of South · Palace '+Math.ceil(palace.health)+' HP · Combat '+(contactMs?Math.round(1000*contactFrames/contactMs):'—')+' FPS';
        }
        const fps=Math.round(1000*frames/elapsed);
        el('armyCount').textContent=friends+' vs '+enemies;
        el('arenaLive').textContent=fps+' FPS';
        if(phase==='warm'&&now-began>2500){phase='idle';began=now;}
        else if(phase==='idle'||phase==='fight'){
          count+=frames;ms+=elapsed;
          const average=Math.round(1000*count/ms);
          if(phase==='idle'){idle=average;start.disabled=false;}
          else{fight=average;if(!friends)finish('Defeat');}
          el('average').innerHTML='Idle '+idle+' FPS<br>Fight '+fight+' FPS';
        }
        frames=elapsed=0;
      }
      requestAnimationFrame(sample);
    }
    document.addEventListener('visibilitychange',()=>{last=performance.now();frames=elapsed=0;});
    el('loginGate').hidden=true;
    previous=last=began=performance.now();
    requestAnimationFrame(frame);
    requestAnimationFrame(sample);
  }catch(e){console.error(e);status.textContent=e.message;}
})();


