requireGameOrigin();
(async()=>{
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return;
  const params=new URLSearchParams(location.search);
  if(params.get('dev')!=='true')return;
  const el=id=>document.getElementById(id);
  const card=el('loginCard');
  const status=el('loginStatus');
  el('entryTitle').textContent='Developer Mode';
  status.textContent='Loading local missions…';
  // Never create a Supabase client or use the cloud save journal.
  window.queueCloudSave=()=>{};
  window.expeditionStatus=async()=>({forest:0,pass:0});
  window.bankTreasure=async()=>({Gold:20,Coal:10});
  window.recordExpeditionXP=async road=>{
    const home=new URL(location.href);
    home.searchParams.delete('replay');
    home.searchParams.delete('mission');
    history.replaceState(null,'',home);
    return {xp:xpRewards[road],finished:true};
  };
  const simulate=params.get('devVillage')==='true';
  window.devSimulatedVillage=()=>{
    const kind=type=>buildings.findIndex(item=>item.name===type);
    const specs=[
      ['Royal Palace',0,-5,2],['House',-13,-12,2],['House',13,-12,2],
      ['Granary',-19,4,2],['Lumber Camp',18,10,2],['Stone Quarry',25,-9,2],
      ['House',-25,-13,2],['House',13,0,2],
      ['Watchtower',-8,11,2],['Watchtower',8,11,2],['Barrack',-10,-28,2],
      ['Marketplace',10,-28,1],['Stable',24,-27,2],['Ballista Tower',-25,-28,1]
    ];
    const sites=specs.map(([name,x,z,level])=>({
      kind:kind(name),x,z,angle:0,height:1,level,
      growth:name==='Granary'?[1,1,1,1]:undefined
    }));
    // Scout expects compact position tuples, not save-game objects.
    const units=Array.from({length:10},(_,i)=>[(i%5-2)*1.6,4+Math.floor(i/5)*1.6,0]);
    const soldiers=Array.from({length:24},(_,i)=>[
      (i%6-2.5)*2.4,16+Math.floor(i/6)*2.6,Math.PI,i%12>=6,i>=12
    ]);
    const clearings=sites.map(({kind,x,z})=>{
      const [width,depth]=buildings[kind].size;
      return {x,z,w:width/2,d:depth/2};
    });
    clearings.push({x:0,z:5,w:5,d:3},{x:0,z:20,w:8,d:6});
    const removed=trees.flatMap((tree,i)=>clearings.some(area=>overlapsTree({...tree,cleared:false},area))?[i]:[]);
    const deposits=stones.map(node=>clearings.some(a=>
      Math.abs(node.x-a.x)<a.w+2&&Math.abs(node.z-a.z)<a.d+2)?0:6);
    return {token:'developer-player-1',ownerName:'SinhaFury',playerXP:840,
      sites,units,soldiers,walls:[],removed,deposits};
  };
  window.fetchScoutBase=async(token,reportId)=>simulate&&!reportId?window.devSimulatedVillage():null;
  window.replayMission=async id=>{
    if(['forest','pass'].includes(id)){
      sessionStorage.setItem('ceylonSaga.devArmy',JSON.stringify(snapshot().soldiers));
    }
    location.search='?dev=true&mission='+(['forest','pass'].includes(id)?'firstExpedition&replay='+id:id);
  };
  try{
    await Promise.all([...el('gameScripts').content.querySelectorAll('script')].map(source=>
      new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.async=false;
        script.onload=resolve;
        script.onerror=()=>reject(Error('Cannot load '+source.src));
        script.src=source.getAttribute('src');
        document.body.append(script);
      })));
    const mission=campaignChapters.find(m=>m.id===params.get('mission'));
    const picker=document.createElement('select');
    picker.setAttribute('aria-label','Choose a mission');
    picker.style.cssText='width:100%;padding:10px;background:#10251e;color:#ffe7af;border:1px solid #bf9955;border-radius:6px';
    let group;
    for(const item of campaignChapters){
      if(group?.label!==item.chapter){
        group=document.createElement('optgroup');
        group.label=item.chapter;
        picker.append(group);
      }
      group.append(new Option(item.title,item.id));
    }
    function button(parent,label,action){
      const b=document.createElement('button');
      b.textContent=label;
      b.onclick=action;
      parent.append(b);
    }
  const play=id=>location.search='?dev=true&mission='+encodeURIComponent(id);
    if(!mission){
      status.textContent='Temporary village · Cloud saves disabled';
      card.append(picker);
      button(card,'Start mission',()=>play(picker.value));
      button(card,'Simulate player village',()=>location.search='?dev=true&devVillage=true&mission=food');
      button(card,'Try fortifications',()=>location.search='?dev=true&mission=food&walls=1');
      button(card,'Return to normal login',()=>location.assign(location.pathname));
      return;
    }
    const tools=document.createElement('aside');
    tools.style.cssText='position:fixed;bottom:4px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;gap:5px';
    button(tools,'Dev · Missions',()=>location.search='?dev=true');
    button(tools,'Restart',()=>simulate||params.has('walls')?location.reload():play(mission.id));
    document.body.append(tools);
    // Sample only the shared world renderer, excluding UI portrait renders.
    const stats=document.createElement('aside');
    stats.style.cssText='position:fixed;top:50%;right:10px;transform:translateY(-50%);z-index:9999;pointer-events:none;background:#0b211def;border:1px solid #bc9959;border-radius:7px;padding:8px 12px;color:#ffe7af;font:600 13px/1.6 monospace;text-align:right;white-space:pre';
    stats.textContent='FPS  —\nTriangles  —';
    const panel=document.createElement('aside');
    panel.style.cssText=stats.style.cssText;
    panel.style.pointerEvents='auto';
    stats.style.cssText='white-space:pre;text-align:right';
    panel.append(stats);
    document.body.append(panel);
    const filters=new Map();
    let lastWorld=null;
    function toggle(title){
      const row=document.createElement('label');
      row.style.cssText='display:flex;align-items:center;gap:6px;cursor:pointer;text-align:left;padding:2px 0';
      const input=document.createElement('input');
      input.type='checkbox';
      input.checked=true;
      input.style.accentColor='#dbb361';
      row.append(input,title);
      panel.append(row);
      return input;
    }
    const master=toggle('All foliage');
    for(const title of ['Coconut palms','Palmyra palms','Broadleaf trees','Banana plants','Jackfruit trees','Rubber trees','Teak trees','Grass tufts']){
      const input=toggle(title);
      filters.set(title,input);
      input.onchange=()=>{
        const count=[...filters.values()].filter(box=>box.checked).length;
        master.checked=count===filters.size;
        master.indeterminate=count>0&&count<filters.size;
        lastWorld=null;
      };
    }
    master.onchange=()=>{
      for(const input of filters.values())input.checked=master.checked;
      lastWorld=null;
    };
    // Apply only on scene changes or clicks, including cloned expedition groves.
    const renderWorld=renderer.render.bind(renderer);
    renderer.render=(world,camera)=>{
      if(lastWorld!==world){
        lastWorld=world;
        world.traverse(mesh=>{
          if(mesh.name==='Grass tufts'&&mesh.isMesh){
            // Graphics quality also controls this mesh's visibility.
            mesh.material.visible=filters.get('Grass tufts').checked;
          }
          if(!mesh.isInstancedMesh)return;
          const title=mesh.name.startsWith('Coconut palm ')?'Coconut palms':
            mesh.name==='Palmyra palm'?'Palmyra palms':mesh.name.startsWith('Jackfruit ')?'Jackfruit trees':
            mesh.name.startsWith('Rubber ')?'Rubber trees':mesh.name.startsWith('Teak ')?'Teak trees':
            mesh.name.startsWith('Banana ')?'Banana plants':mesh.name.startsWith('Broadleaf ')?'Broadleaf trees':null;
          if(title)mesh.visible=filters.get(title).checked;
        });
      }
      if(world===scene&&!showTroops.checked){
        for(const unit of soldiers)unit.bodyGroup.visible=false;
        for(const unit of raid?.foes??[])unit.bodyGroup.visible=false;
      }
      if(world!==scene)return renderWorld(world,camera);
      if(!drawWorld.checked)return;
      const start=performance.now();
      renderWorld(world,camera);
      renderMs+=performance.now()-start;
    };
    const counters=renderer.info.render;
    const drawWorld=toggle('Draw village (off freezes view)');
    const fullSize=toggle('Full resolution');
    const bars=toggle('Raid health bars');
    const projectLabels=projectRaidLabels;
    projectRaidLabels=function(){
      if(raid?.bars&&raid.bars.canvas.hidden===bars.checked)raid.bars.canvas.hidden=!bars.checked;
      projectLabels();
    };
    bars.onchange=resetSample;
    let normalRatio=renderer.getPixelRatio();
    fullSize.onchange=()=>{
      renderer.setPixelRatio(normalRatio*(fullSize.checked?1:.5));
      resetSample();
    };
    quality.addEventListener('change',()=>{
      normalRatio=renderer.getPixelRatio();
      fullSize.checked=true;
    });
    drawWorld.onchange=resetSample;
    let ticks=0,frameMs=0,renderMs=0,raidMs=0;
    const villageFrame=frame,runRaid=advanceRaid;
    frame=function(now){
      const start=performance.now();
      villageFrame(now);
      frameMs+=performance.now()-start;
      ticks++;
    };
    advanceRaid=function(dt){
      const start=performance.now();
      runRaid(dt);
      raidMs+=performance.now()-start;
    };
    const showTroops=toggle('Soldier models');
    showTroops.onchange=resetSample;
    const animateSwords=toggle('Enemy swordsman gait');
    panel.style.maxHeight='90vh';
    panel.style.lineHeight='1.32';
    panel.style.overflowY='auto';
    const paths=toggle('Army pathfinding');
    const collisions=toggle('Unit collisions');
    const shadows=toggle('Village shadows');
    shadows.checked=renderer.shadowMap.enabled;
    quality.addEventListener('change',()=>{shadows.checked=renderer.shadowMap.enabled;});
    shadows.onchange=()=>{
      sun.castShadow=renderer.shadowMap.enabled=shadows.checked;
      renderer.shadowMap.needsUpdate=true;
      dirty=true;
      resetSample();
    };
    let pathTime=0,collisionTime=0,searches=0;
    const search=findRoute,combatPath=raidPath,separate=separateRaidFighters;
    findRoute=function(unit,goal,...args){
      if(!unit.soldier)return search(unit,goal,...args);
      if(!paths.checked&&goal)return [{x:goal.x,z:goal.z}];
      const start=performance.now();
      const result=search(unit,goal,...args);
      pathTime+=performance.now()-start;
      searches++;
      return result;
    };
    raidPath=function(u,target,palace,inReach,free,grids){
      if(paths.checked)return combatPath(u,target,palace,inReach,free,grids);
      // Direct steering for profiling. Preserve combat spacing where possible.
      const q=target.position||target;
      const bearing=Math.atan2(u.position.z-q.z,u.position.x-q.x);
      for(let i=0;i<24;i++){
        const a=bearing+i*2.4;
        const range=u.archer?8:1.55;
        const x=q.x+Math.cos(a)*(range+(palace?target.w:0));
        const z=q.z+Math.sin(a)*(range+(palace?target.d:0));
        if(inReach(x,z)&&free(x,z))return [{x,z}];
      }
      return [{x:q.x,z:q.z}];
    };
    paths.onchange=()=>{
      if(raid&&raidInCombat())for(const u of [...raid.foes,...soldiers]){
        if(!u.pursuing)continue;
        assignRoute(u,[]);
        u.repath=0;
      }
      resetSample();
    };
    separateRaidFighters=function(foes,dt){
      if(!collisions.checked)return;
      const start=performance.now();
      separate(foes,dt);
      collisionTime+=performance.now()-start;
    };
    collisions.onchange=resetSample;
    const originalAnimate=animateUnit;
    let swordTime=0,swordCalls=0;
    animateUnit=function(unit,dt){
      if(!unit.forestEnemy||unit.archer||!unit.route.length||!dt)
        return originalAnimate(unit,dt);
      swordCalls++;
      if(!animateSwords.checked)return;
      const start=performance.now();
      originalAnimate(unit,dt);
      swordTime+=performance.now()-start;
    };
    animateSwords.onchange=resetSample;
    let lastFrame=counters.frame,lastTime=performance.now();
    function resetSample(){
      ticks=frameMs=renderMs=raidMs=0;
      swordTime=swordCalls=0;
      pathTime=collisionTime=searches=0;
      lastFrame=counters.frame;
      lastTime=performance.now();
    }
    document.addEventListener('visibilitychange',resetSample);
    setInterval(()=>{
      const elapsed=performance.now()-lastTime;
      if(document.hidden||elapsed<250)return;
      const frames=ticks||counters.frame-lastFrame;
      const fps=frames*1000/elapsed;
      const frozen=ticks&&!drawWorld.checked;
      stats.textContent=(frozen?'Simulation Hz  ':'FPS  ')+fps.toFixed(1);
      if(!frozen)stats.textContent+='\nTriangles  '+counters.triangles.toLocaleString('en-US')+'\nDraw calls  '+counters.calls;
      if(ticks){
        const ms=value=>(value/ticks).toFixed(2);
        stats.textContent+='\nFrame  '+ms(elapsed)+' ms\nRaid CPU  '+ms(raidMs)+
          ' ms\nRender call  '+ms(renderMs)+' ms\nOther JS  '+ms(Math.max(0,frameMs-renderMs-raidMs))+
          ' ms\nBetween frames  '+ms(Math.max(0,elapsed-frameMs))+' ms';
      }
      if(frames){
        stats.textContent+='\nPaths  '+(pathTime/frames).toFixed(2)+' ms/frame'+
          '\nSearches/s  '+Math.round(searches*1000/elapsed)+
          '\nCollisions  '+(collisionTime/frames).toFixed(2)+' ms/frame';
      }
      if(frames&&swordCalls)stats.textContent+='\nSword anim  '+(swordTime/frames).toFixed(2)+' ms/frame';
      resetSample();
    },500);
    for(const id of ['rankButton','accountPanel'])el(id).hidden=true;
    el('accountButton').disabled=true;
    el('playerDisplayName').textContent='Local test';
    const index=campaignChapters.indexOf(mission);
    const before=id=>campaignChapters.findIndex(m=>m.id===id)<index;
    let data=null;
    if(index){
      ensurePalace();
      const palace=placed.find(s=>s.kind===palaceKind);
      if(before('palaceUpgrade'))palace.level=2;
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
      for(const [id,type,x,z] of [
        ['food',1,-15,5],['timber',3,17,8],['stone',4,17,-9],['homes',0,-12,-12],
        ['trade',7,0,17],['defense',6,0,-21],['watchtower',2,7,5]
      ])if(before(id))addBuilding(type,x,z);
      if(mission.id==='battleSouth'){
        addBuilding(2,-7,4);
        for(const x of [-24,0,24])addBuilding(0,x,-32);
        for(const site of placed){
          if([0,2,6].includes(site.kind)){
            site.level=2;
            site.health=buildingHealth(site);
          }
        }
      }
      data=snapshot();
      data.completedMissions=campaignChapters.slice(0,index).map(m=>m.id);
      data.granaryTutorial=mission.steps[0];
      data.resources={Wood:2000,Stone:2000,Gold:2000,Coal:500,Food:2000};
      if(before('growth'))for(const x of [-4,4])data.units.push({...data.units[0],x,z:4,route:[]});
      if(before('defense')){
        const count=mission.id==='firstExpedition'?5:2;
        data.soldiers=Array.from({length:count},(_,i)=>({x:i*2-4,z:6,angle:0,route:[]}));
        if(mission.id==='battleSouth'){
          data.soldiers=Array.from({length:32},(_,i)=>({
            x:(i%8-3.5)*1.35,z:6+Math.floor(i/8)*1.7,archer:i<16,angle:0,route:[]
          }));
        }
      }
    }
    if(data&&params.has('walls')){
      data.completedMissions=campaignChapters.map(m=>m.id);
      data.granaryTutorial='raidWon';
      data.camera=[0,10,28];
      data.walls=[[-8,8,'Tower'],[-4,8,'Wall'],[0,8,'Gate'],[4,8,'Wall'],[8,8,'Tower'],
        [-4,12,'Stairs'],[8,4,'Wall'],[8,0,'Wall']].map(([x,z,type])=>({x,z,type,dir:0,hp:type==='Tower'?900:600}));
      data.soldiers=Array.from({length:6},(_,i)=>({x:i*1.6-7,z:17,angle:Math.PI,archer:true,route:[]}));
      data.removed=trees.flatMap((t,i)=>data.removed.includes(i)||data.walls.some(w=>overlapsTree(t,{...w,w:2,d:2}))?[i]:[]);
    }
    if(data&&['forest','pass'].includes(params.get('replay'))){
      const army=JSON.parse(sessionStorage.getItem('ceylonSaga.devArmy'));
      sessionStorage.removeItem('ceylonSaga.devArmy');
      if(Array.isArray(army)&&army.length)data.soldiers=army;
    }
    el('loginGate').hidden=true;
    document.querySelector('main').hidden=false;
    resize();
    el('findBase').hidden=!simulate;
    if(simulate){
      data.completedMissions=campaignChapters.map(m=>m.id);
      data.granaryTutorial='raidWon';
      el('nextBase').hidden=el('attackVillage').hidden=true;
    }
    await startGame(data);
    if(simulate){
      await findBase();
      if(scouting){
        const preview=window.devSimulatedVillage();
        const village={...scoutingView(preview),ownerName:preview.ownerName,playerXP:preview.playerXP};
        const payload=JSON.stringify(village).replaceAll("'","''");
        const sql=`-- Create senaka-bot@example.invalid in Supabase Authentication first.
with inserted as (
  insert into public.player_saves(user_id,save_data,updated_at)
  select id, '${payload}'::jsonb, now()
  from auth.users
  where email='senaka-bot@example.invalid'
  on conflict (user_id) do nothing
  returning save_data
)
select save_data->>'ownerName' as player, save_data->>'playerXP' as xp,
  jsonb_array_length(save_data->'sites') as buildings,
  jsonb_array_length(save_data->'units') as villagers,
  jsonb_array_length(save_data->'soldiers') as soldiers
from inserted;`;
        button(tools,'Download village SQL',()=>{
          const link=document.createElement('a');
          link.href=URL.createObjectURL(new Blob([sql],{type:'text/plain'}));
          link.download='sinhafury-village.sql';
          link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        });
      }
    }
    if(params.has('walls')){
      selectGroup(soldiers);
      const bridge=document.createElement('select');
      bridge.setAttribute('aria-label','Enemy entry bridge');
      for(const [i,name] of ['Northwest','East','Southwest'].entries())
        bridge.add(new Option(name+' bridge',i));
      bridge.value='1';
      const size=document.createElement('select');
      size.setAttribute('aria-label','Wave size');
      for(const count of [5,10,20,30])size.add(new Option(count+' enemies',count));
      size.value='10';
      tools.append(bridge,size);
      button(tools,'Spawn wave',()=>{
        if(raid||scouting||fallenPalace)return;
        const b=villageBridges[Number(bridge.value)],waveSize=Number(size.value);
        const entries=Array.from({length:waveSize},(_,i)=>({
          x:b.side*(b.finish-8+Math.floor(i/4)*1.45),z:b.z+(i%4-1.5)*1.15
        }));
        const story=el('story'),main=story.parentElement;
        const palace=placed.find(s=>s.kind===palaceKind);
        const previous=granaryTutorial,health=palace.health;
        const spawn=tools.lastElementChild;
        spawn.disabled=true;
        raid={story,main,palace,entries,waveSize,foes:[],shots:[],cooldowns:new Map(),zoom:span,
          onWaveEnd(defeated){
            palace.health=health;
            granaryTutorial=previous;
            main.classList.remove('raiding');
            story.hidden=true;
            raid=null;
            spawn.disabled=false;
            scoutNotice(defeated?'Defeat · Palace restored':'Victory · Wave defeated');
            dirty=true;
          }};
        main.classList.add('raiding');
        story.className='tutorial';
        story.hidden=false;
        story.querySelector('.chapterLabel').textContent='Developer mode';
        el('missionTitle').textContent='Bridge assault';
        el('objective').textContent='Defend the Royal Palace';
        launchRaid();
        for(const f of raid.foes)f.raidVisitor=false;
        focus.set(b.x,0,b.z);
        span=30;
      });
    }
  }catch(error){
    console.error(error);
    el('loginGate').hidden=false;
    status.textContent=error.message;
    button(card,'Choose another mission',()=>location.search='?dev=true');
  }
})();
