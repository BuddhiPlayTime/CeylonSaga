const saveKey='TalesOfLanka.save.v1';
function sources(site){
  return site.fields||(site.resource==='Stone'?stones:trees);
}
function snapshot(){
  return {
    renewal:structuredClone(renewal),
    trader:traderState(),
    version:1,resources:{...supplies},camera:[focus.x,focus.z,span],
    removed:trees.flatMap((tree,i)=>tree.cleared?[i]:[]),
    deposits:stones.map(s=>s.loads),
    sites:placed.map(({kind,level,x,z,w,d,core,delivered,model,fields,health,orders,visited})=>({
      kind,level,x,z,w,d,core,delivered,health,orders,visited,angle:model.rotation.y,height:model.scale.y,
      fields:fields?.map(f=>({growth:f.growth,visible:f.crop.visible}))
    })),
    soldiers:soldiers.map(({position,rotation,route,archer})=>({archer:!!archer,
      x:position.x,z:position.z,angle:rotation.y,route:route.map(({x,z})=>({x,z}))
    })),
    units:villagers.map(({position,rotation,route,built,job,work})=>({
      x:position.x,z:position.z,angle:rotation.y,built,route:route.map(({x,z})=>({x,z})),
      job:job&&{site:placed.indexOf(job.site),elapsed:job.elapsed,duration:job.duration,planting:job.planting},
      work:work&&{camp:placed.indexOf(work.camp),node:sources(work.camp).indexOf(work.node),
        state:work.state,timer:work.timer,carrying:work.carrying}
    }))
  };
}

function restoreGame(data){
  if(data.version!==1||!Array.isArray(data.units)||data.units.length<3||data.deposits.length!==stones.length||
    data.sites.some(s=>!buildings[s.kind])||Object.keys(supplies).some(k=>!Number.isFinite(data.resources[k])))
    throw Error('Incompatible save');
  advanceDemolitionDust(Infinity);
  choose(null);
  selectVillager(null);
  keys.clear();
  release();
  for(const site of placed){
    scene.remove(site.model);
    for(const field of site.fields||[]){
      const bed=field.crop.parent;
      scene.remove(bed);
      bed.traverse(m=>{if(m.isInstancedMesh){m.dispose();m.material.dispose();}});
    }
  }
  placed.length=0;
  paintFoundation(null);
  forest.restore(new Set(data.removed));
  stones.forEach((s,i)=>{
    s.loads=data.deposits[i];
    s.cleared=!s.loads;
    s.worker=null;
    s.model.scale.setScalar(.55+.45*s.loads/6);
    if(s.cleared)scene.remove(s.model);
    else if(!s.model.parent)scene.add(s.model);
  });
  for(const {angle,height,fields,...saved} of data.sites){
    const {name,resource}=buildings[saved.kind];
    const model=buildingModel(saved.kind,saved.level).clone();
    model.visible=true;
    model.position.set(saved.x,.08,saved.z);
    model.rotation.y=angle;
    model.scale.y=height;
    const site={...saved,name,resource,model};
    if(!Number.isSafeInteger(site.level)||site.level<1)site.level=1;
    site.health??=Math.max(1,Math.round(maxHealth[site.kind]*(height-.06)/.94));
    placed.push(site);
    scene.add(model);
    paintFoundation(site);
    if(fields){
      beginPlanting(null,{site,model});
      fields.forEach(({growth,visible},i)=>{
        const field=site.fields[i];
        field.growth=growth;
        field.crop.visible=visible;
        updateCrop(field);
      });
    }
  }
  while(villagers.length>data.units.length){
    const unit=villagers.pop();
    scene.remove(unit,unit.marker);
  }
  data.units.forEach((saved,i)=>{
    if(!villagers[i])villagers.push(spawnVillager(saved.x,saved.z));
    const unit=villagers[i];
    unit.position.set(saved.x,0,saved.z);
    unit.rotation.y=saved.angle;
    unit.built=saved.built;
    unit.job=unit.work=null;
    unit.unreachable=false;
    if(unit.axe)unit.axe.visible=false;
    if(unit.cargo)unit.cargo.visible=false;
    assignRoute(unit,saved.route.map(p=>({...p})));
    if(saved.job){
      const site=placed[saved.job.site];
      site.builder=unit;
      unit.job={...saved.job,site,name:site.name,model:site.model};
    }
    if(saved.work){
      const camp=placed[saved.work.camp];
      const node=sources(camp)[saved.work.node];
      unit.work={...saved.work,camp,node};
      if(node)node.worker=unit;
      if(unit.work.carrying){
        if(camp.fields)showRice(unit);
        else showLoad(unit,camp.resource==='Stone');
      }
    }
  });
  for(const unit of soldiers)scene.remove(unit,unit.marker);
  soldiers.length=0;
  for(const saved of data.soldiers||[]){
    const unit=spawnSwordsman(saved.x,saved.z,saved.archer===true);
    unit.rotation.y=saved.angle;
    assignRoute(unit,saved.route.map(p=>({...p})));
    soldiers.push(unit);
  }
  // Older saves record depletion but have no harvest sequence.
  renewal=data.renewal?structuredClone(data.renewal):{
    tree:{queue:data.removed.filter(i=>trees[i]&&!placed.some(b=>trees[i].bounds.min.x<b.x+b.w&&trees[i].bounds.max.x>b.x-b.w&&trees[i].bounds.min.z<b.z+b.d&&trees[i].bounds.max.z>b.z-b.d)),elapsed:0},
    stone:{queue:stones.flatMap((s,i)=>s.cleared?[i]:[]),elapsed:0}
  };
  restoreTrader(data.trader);
  Object.assign(supplies,data.resources);
  [focus.x,focus.z,span]=data.camera;
  updateStock();
  renderer.shadowMap.needsUpdate=true;
  previous=performance.now();
  dirty=true;
}

let expeditionReadyAt={};
function remainingExpeditionTime(road){
  return Math.max(0,Math.ceil(((expeditionReadyAt[road]||0)-performance.now())/1000));
}
let savesReady=false,raidReplayActive=false;
const completedMissions=new Set();
function loadCampaign(data){
  completedMissions.clear();
  if(Array.isArray(data?.completedMissions)){
    for(const id of data.completedMissions)completedMissions.add(id);
    return;
  }
  // Recreate exactly the checks the previous book displayed, once.
  if(!data?.prologueCompleted)return;
  const stage=data.granaryTutorial==='done'?'staffIntro':data.granaryTutorial;
  const index=campaignChapters.findIndex(({steps})=>steps.includes(stage));
  if(stage!=null&&stage!=='raidWon'&&index<0)throw Error('Unrecognized campaign checkpoint.');
  const count=stage==='raidWon'||data.palaceRaidWon?campaignChapters.length:Math.max(1,index);
  for(const mission of campaignChapters.slice(0,count))completedMissions.add(mission.id);
}
function nextMission(){
  return campaignChapters.find(m=>!completedMissions.has(m.id));
}
function resumeMission(stage){
  const mission=nextMission();
  return mission?(mission.steps.includes(stage)?stage:mission.steps[0]):'raidWon';
}
function missionActive(stage){
  if(raidReplayActive)return campaignChapters.find(m=>m.id==='raid').steps.includes(stage);
  return nextMission()?.steps.includes(stage)===true;
}
function completeMission(){
  if(raidReplayActive){granaryTutorial='raidWon';return;}
  const mission=nextMission();
  if(!mission?.steps.includes(granaryTutorial))return;
  completedMissions.add(mission.id);
  granaryTutorial=resumeMission();
}
function saveGame(){
  if(savesReady&&!scouting)queueCloudSave({...snapshot(),prologueCompleted:true,campaignVersion:2,completedMissions:[...completedMissions],granaryTutorial,raidState:raidSnapshot()});
}
async function startGame(data){

  loadCampaign(data);
  const arrived=completedMissions.has('arrival');
  const url=new URL(location.href);
  const replay=url.searchParams.get('replay');
  if(replay){
    url.searchParams.delete('replay');
    history.replaceState(history.state,'',url);
  }
  if(arrived&&data.soldiers?.length&&['forest','pass'].includes(replay)&&!remainingExpeditionTime(replay)){
    try{
      const status=await expeditionStatus();
      if(!status[replay])return beginExpedition(data,replay);
    }catch(error){console.warn('Expedition status unavailable',error)}
    startVillage(data);
    document.querySelector('#expeditions').click();
    return;
  }
  if(arrived&&(replay==='arrival'||(replay==='raid'&&completedMissions.has('raid')))){
    const exit=document.querySelector('#exitReplay');
    exit.hidden=false;
    exit.onclick=()=>location.reload();
    if(replay==='arrival')return startPrologue(()=>{
      exit.hidden=true;
      startVillage(data);
    });
    document.querySelector('main').classList.add('raidReplay');
    return startVillage({...data,granaryTutorial:'towerBuilt',raidState:null},true);
  }
  if(arrived)startVillage(data);
  else startPrologue(()=>{
    completedMissions.add('arrival');
    startVillage(data);
  });
}
function startVillage(data,replaying=false){
  mapMusic('village');
  raidReplayActive=replaying;
  granaryTutorial=replaying?'towerBuilt':resumeMission(data?.granaryTutorial);
  savedRaid=data?.raidState;
  if(data)restoreGame(data);
  ensurePalace();
  savesReady=!replaying;
  if(replaying)placed.find(b=>b.kind===palaceKind).health=maxHealth[palaceKind];
  if(!replaying)saveGame();
  if(!missionActive(granaryTutorial)){
    clearTimeout(tutorialTimer);
    document.querySelector('#story').hidden=true;
    chapterSpeech.hidden=true;
  }else startGranaryTutorial();
  setInterval(saveGame,5000);
  previous=performance.now();
  requestAnimationFrame(frame);
}

// Checkpoints are the first saved states of each tutorial mission.
const campaignChapters=[
  ['arrival','The Arrival',[],'arrival'],
  ['food','Food for Magama',['intro','build']],
  ['staffGranary','Staff the Granary',['staffIntro','assign']],
  ['timber','Timber for Magama',['staffed','wood','woodAssign']],
  ['stone','Stone for Magama',['woodStaffed','stone','stoneAssign']],
  ['growth','Growing Magama',['stoneStaffed','hire']],
  ['homes','Homes for Magama',['recruited','house']],
  ['trade','Trade in Magama',['housed','market','tradeOrder']],
  ['defense','Defending Magama',['traded','barrack','train','oneTrained']],
  ['watchtower','Guard the Royal Palace',['armyReady','watchtower']],
  ['raid','Defend the Royal Palace',['towerBuilt','raid','raidLost'],'raid']
].map(([id,title,steps,replay])=>({id,title,steps,replay}));
const campaignBook=document.querySelector('#campaignBook');
document.querySelector('#campaignButton').onclick=()=>{
  if(!savesReady||scouting||raid||placement||drag)return;
  keys.clear();
  edgePointer=null;
  const current=nextMission();
  const count=campaignChapters.filter(m=>completedMissions.has(m.id)).length;
  const list=campaignBook.querySelector('ol');
  const note=campaignBook.querySelector('#bookNote');
  note.textContent='Only marked missions can be replayed. Replay changes are discarded.';
  campaignBook.querySelector('#bookProgress').textContent=count+' of '+campaignChapters.length+' missions completed';
  list.replaceChildren();
  campaignChapters.forEach(({title,replay},i)=>{
    if(i===0){
      const chapter=document.createElement('li');
      chapter.className='bookChapter';
      chapter.textContent='CHAPTER 1 · Beginning of Ruhuna';
      list.append(chapter);
    }
    if([0,1,8].includes(i)){
      const section=document.createElement('li');
      section.className='bookSection';
      section.textContent=i===0?'Arrival':i===1?'Development of City':'Defence for People';
      list.append(section);
    }
    const row=document.createElement('li');
    const number=document.createElement('small');
    number.textContent=i?['','I','II','III','IV','V','VI','VII','VIII','IX','X'][i]:'◆';
    const name=document.createElement('strong');
    name.textContent=title;
    const status=document.createElement('span');
    const mission=campaignChapters[i],done=completedMissions.has(mission.id);
    row.className=done?'complete':mission===current?'current':'locked';
    status.textContent=done?'✓ Completed':mission===current?'In progress':'Locked';
    row.append(number,name,status);
    if(replay&&done){
      const button=document.createElement('button');
      button.textContent='↻ Replay';
      button.setAttribute('aria-label','Replay '+title);
      button.onclick=async()=>{
        const actions=list.querySelectorAll('button');
        actions.forEach(b=>b.disabled=true);
        note.textContent='Saving your village…';
        const error=await replayMission(replay);
        if(error){
          note.textContent=error;
          actions.forEach(b=>b.disabled=false);
        }
      };
      row.append(button);
    }
    list.append(row);
  });
  campaignBook.showModal();
  list.scrollTop=0;
};
campaignBook.addEventListener('keydown',event=>event.stopPropagation());
campaignBook.onclose=()=>{keys.clear();edgePointer=null;};


const journey=document.querySelector('#journey');
const journeyInfo=document.querySelector('#journeyInfo');
const leaveJourney=document.querySelector('#leaveJourney');
let routeTimer;
const routeButtons=journey.querySelectorAll('[data-road]');
for(const button of routeButtons)button.dataset.label=button.textContent;
function refreshRoutes(){
  for(const button of routeButtons){
    const left=remainingExpeditionTime(button.dataset.road);
    button.disabled=!soldiers.length||left>0;
    button.textContent=button.dataset.label+(left?' · Ready in '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'');
  }
}
journey.onclose=()=>clearInterval(routeTimer);
document.querySelector('#expeditions').onclick=async()=>{
  if(!savesReady||scouting||raid||placement||drag)return;
  keys.clear();
  edgePointer=null;
  for(const b of routeButtons)b.disabled=true;
  journeyInfo.textContent='Checking expedition availability…';
  journey.showModal();
  try{
    const status=await expeditionStatus();
    if(!journey.open)return;
    for(const button of routeButtons){
      const road=button.dataset.road;
      expeditionReadyAt[road]=performance.now()+1000*(status[road]||0);
    }
  }catch{
    journeyInfo.textContent='Cannot check expedition availability. Reopen Expeditions to retry.';
    return;
  }
  journeyInfo.textContent=soldiers.length
    ?'Army size · '+soldiers.length+'. Get one soldier past wolves and raiders to the chest for gold and supplies. All troops return after the expedition.'
    :'Train at least one soldier at the Barrack to begin.';
  refreshRoutes();
  clearInterval(routeTimer);
  routeTimer=setInterval(refreshRoutes,1000);
};
leaveJourney.onclick=()=>journey.close();
journey.onkeydown=e=>e.stopPropagation();
for(const button of journey.querySelectorAll('[data-road]')){
  button.onclick=async()=>{
    if(remainingExpeditionTime(button.dataset.road))return refreshRoutes();
    clearInterval(routeTimer);
    for(const b of journey.querySelectorAll('button'))b.disabled=true;
    journeyInfo.textContent='Saving your village…';
    const error=await replayMission(button.dataset.road);
    if(error){
      journeyInfo.textContent=error;
      leaveJourney.disabled=false;
      refreshRoutes();
      routeTimer=setInterval(refreshRoutes,1000);
    }
  };
}
function beginExpedition(data,road){
  const exit=document.querySelector('#exitReplay');
  exit.hidden=false;
  exit.textContent='Retreat';
  exit.onclick=()=>location.reload();
  startPrologue(async won=>{
    exit.hidden=true;
    journey.querySelector('h2').textContent=won?'Treasure recovered':'Expedition defeated';
    document.querySelector('#routes').hidden=true;
    leaveJourney.textContent='Return home';
    leaveJourney.onclick=()=>location.reload();
    journey.oncancel=e=>e.preventDefault();
    journeyInfo.textContent='Your army has regrouped in Magama.';
    journey.showModal();
    if(!won)return;
    const claim=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    async function bank(){
      leaveJourney.disabled=true;
      journeyInfo.textContent='Collecting treasure…';
      try{
        const loot=await bankTreasure(road,claim);
        journeyInfo.textContent=loot?Object.entries(loot).map(([key,n])=>'+'+n+' '+key).join(' · ')+' · Route cooldown: 1 hour':'This route is already on cooldown.';
        leaveJourney.textContent='Return home';
        leaveJourney.onclick=()=>location.reload();
      }catch{
        journeyInfo.textContent='Could not confirm the reward. Check your connection and retry.';
        leaveJourney.textContent='Retry save';
        leaveJourney.onclick=bank;
      }finally{leaveJourney.disabled=false;}
    }
    await bank();
  },{road,count:data.soldiers.length,army:data.soldiers});
}
