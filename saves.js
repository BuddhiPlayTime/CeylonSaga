const saveKey='TalesOfLanka.save.v1';
const xpRewards={place:15,upgrade:30,palace:60,villager:5,soldier:10,mission:75,forest:50,pass:90};
let playerXP=0,expeditionClaims={};
function savedXP(data){
  if(Number.isSafeInteger(data?.playerXP)&&data.playerXP>=0)return data.playerXP;
  return completedMissions.size*xpRewards.mission;
}
function xpProgress(total){
  // Completing n levels costs 100n + 25n(n-1).
  const n=Math.floor((Math.sqrt(9+total/6.25)-3)/2);
  return {level:n+1,current:total-25*n*(n+3),needed:100+50*n};
}
function displayXP(){
  const {level,current,needed}=xpProgress(playerXP);
  document.querySelector('#playerLevel').textContent='Level '+level;
  document.querySelector('#xpLevel').textContent='Level '+level;
  document.querySelector('#xpAmount').textContent=current+' / '+needed+' XP';
  const bar=document.querySelector('#xpBar');
  bar.max=needed;
  bar.value=current;
  document.querySelector('#xpRemaining').textContent=(needed-current)+' XP to level '+(level+1);
}
function earnXP(action){
  if(!savesReady||scouting||raidReplayActive)return;
  playerXP+=xpRewards[action];
  displayXP();
}
function sources(site){
  return site.fields||(site.resource==='Stone'?stones:trees);
}
function snapshot(){
  return {
    renewal:structuredClone(renewal),
    walls:Array.from(walls.values(),({x,z,type,dir,hp,pending,progress})=>({x,z,type,dir,hp,pending,progress})),
    playerXP,expeditionClaims,
    trader:traderState(),
    version:1,resources:{...supplies},camera:[focus.x,focus.z,span],
    removed:trees.flatMap((tree,i)=>tree.cleared?[i]:[]),
    deposits:stones.map(s=>s.loads),
    sites:placed.map(({kind,level,x,z,w,d,core,delivered,model,fields,health,orders,visited,saleMinimums,saleCredit})=>({
      kind,level,x,z,w,d,core,delivered,health,orders,visited,saleMinimums,saleCredit,angle:model.rotation.y,height:model.scale.y,
      fields:fields?.map(f=>({growth:f.growth,visible:f.crop.visible,watered:f.watered}))
    })),
    soldiers:soldiers.map(({position,rotation,route,archer,horseman,hp})=>({archer:!!archer,horseman:!!horseman,hp,
      x:position.x,y:wallAt(position.x,position.z)?position.y:0,z:position.z,angle:rotation.y,route:route.map(({x,y,z})=>({x,y,z}))
    })),
    units:villagers.map(({position,rotation,route,built,job,work})=>({
      x:position.x,z:position.z,angle:rotation.y,built,route:route.map(({x,z})=>({x,z})),
      job:job?.fortQueue?{...job,fortQueue:[...job.fortQueue]}:job&&{site:placed.indexOf(job.site),elapsed:job.elapsed,duration:job.duration,planting:job.planting},
      work:work&&{camp:placed.indexOf(work.camp),node:sources(work.camp).indexOf(work.node),
        state:work.state,timer:work.timer,carrying:work.carrying,irrigation:work.irrigation}
    }))
  };
}

function readVillageSave(data){
  function invalid(reason){
    throw Error('Village could not load: '+reason+'. Your save was not reset.');
  }
  const numeric=value=>typeof value==='string'&&value.trim()!==''?Number(value):value;
  if(numeric(data.version)!==1)invalid('unsupported save version '+data.version);
  if(!Array.isArray(data.units)||!data.units.length)invalid('missing villager records');
  if(!Array.isArray(data.sites))invalid('missing building records');
  const sites=data.sites.map((site,i)=>{
    const kind=numeric(site?.kind);
    if(!Number.isInteger(kind)||!buildings[kind])
      invalid('unknown building type '+kind+' at site '+(i+1));
    return {...site,kind};
  });
  if(!Array.isArray(data.deposits)||data.deposits.length>stones.length)
    invalid('stone deposit count '+data.deposits?.length+' (map has '+stones.length+')');
  const deposits=stones.map((_,i)=>{
    // Maps with fewer deposits keep their original indices.
    if(i>=data.deposits.length)return 6;
    const loads=numeric(data.deposits[i]);
    if(!Number.isFinite(loads))invalid('invalid stone deposit '+(i+1));
    return loads;
  });
  const resources={};
  for(const name of Object.keys(supplies)){
    const value=numeric(data.resources?.[name]??data.resources?.[name.toLowerCase()]);
    if(!Number.isFinite(value))invalid('missing or invalid '+name+' balance');
    resources[name]=value;
  }
  return {...data,version:1,resources,sites,deposits};
}
function restoreGame(data){
  data=readVillageSave(data);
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
  restoreWalls(data.walls);
  paintFoundation(null);
  const removedTrees=new Set(data.removed);
  // A tree shifted away from a neighbour may now intersect an older building.
  trees.forEach((tree,i)=>{
    if(tree.shifted&&data.sites.some(site=>overlapsTree({bounds:tree.bounds},site)))removedTrees.add(i);
  });
  forest.restore(removedTrees);
  clearBridgePaths();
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
      fields.forEach(({growth,visible,watered},i)=>{
        const field=site.fields[i];
        field.growth=growth;
        field.watered=watered??(growth>0);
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
    unit.desiredYaw=undefined;
    unit.built=saved.built;
    unit.job=unit.work=null;
    unit.unreachable=false;
    if(unit.axe)unit.axe.visible=false;
    if(unit.cargo)unit.cargo.visible=false;
    assignRoute(unit,saved.route.map(p=>({...p})));
    if(saved.job?.fortQueue){
      unit.job={...saved.job,fortQueue:[...saved.job.fortQueue]};
    }else if(saved.job){
      const site=placed[saved.job.site];
      site.builder=unit;
      unit.job={...saved.job,site,name:site.name,model:site.model};
    }
    if(saved.work){
      const camp=placed[saved.work.camp];
      const node=sources(camp)[saved.work.node];
      unit.work={...saved.work,camp,node};
      if(node)node.worker=unit;
      if(unit.work.irrigation)showBucket(unit);
      if(unit.work.carrying){
        if(camp.fields)showRice(unit);
        else showLoad(unit,camp.resource==='Stone');
      }
    }
  });
  for(const unit of soldiers){
    scene.remove(unit,unit.marker);
    if(unit.horseman)unit.bodyGroup.dispose();
  }
  soldiers.length=0;
  for(const saved of data.soldiers||[]){
    const unit=spawnSoldier(saved.x,saved.z,saved);
    unit.position.y=saved.y||0;
    if(raidInCombat()&&Number.isFinite(saved.hp)){
      unit.hp=Math.max(0,Math.min(defenderHealth,saved.hp));
      unit.visible=unit.hp>0;
    }
    unit.rotation.y=saved.angle;
    unit.desiredYaw=undefined;
    assignRoute(unit,saved.route.map(p=>({...p})));
    soldiers.push(unit);
  }
  // Older saves record depletion but have no harvest sequence.
  renewal=data.renewal?structuredClone(data.renewal):{
    tree:{queue:data.removed.filter(i=>trees[i]&&!placed.some(b=>trees[i].bounds.min.x<b.x+b.w&&trees[i].bounds.max.x>b.x-b.w&&trees[i].bounds.min.z<b.z+b.d&&trees[i].bounds.max.z>b.z-b.d)),elapsed:0},
    stone:{queue:stones.flatMap((s,i)=>s.cleared?[i]:[]),elapsed:0}
  };
  // Older queues stored node IDs and a shared timer for the oldest harvest.
  for(const kind of ['tree','stone']){
    const state=renewal[kind];
    state.queue=state.queue.map((entry,i)=>typeof entry==='number'?
      {id:entry,remaining:Math.max(0,respawnSeconds[kind]-(i===0?state.elapsed||0:0))}:entry);
    delete state.elapsed;
  }
  restoreTrader(data.trader);
  resetShoppers();
  Object.assign(supplies,data.resources);
  // Legacy batch listings were deducted up front. Percentage sales are not.
  for(const site of placed){
    if(site.kind!==marketKind||!Array.isArray(site.listings))continue;
    for(const {good,size,lots} of site.listings){
      if(Object.hasOwn(tradeRates,good)&&Number.isSafeInteger(size*lots)&&size*lots>0)
        supplies[good]+=size*lots;
    }
    delete site.listings;
  }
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
let savesReady=false,raidReplayActive=null;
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
  const count=stage==='raidWon'||data.palaceRaidWon?campaignChapters.findIndex(m=>m.id==='raid')+1:Math.max(1,index);
  for(const mission of campaignChapters.slice(0,count))completedMissions.add(mission.id);
}
function nextMission(){
  return campaignChapters.find(m=>!completedMissions.has(m.id));
}
function resumeMission(stage){
  const mission=nextMission();
  // Only a saved checkpoint or an explicit Accept can start a later chapter.
  if(mission?.steps.includes(stage))return stage;
  return mission?.automatic?mission.steps[0]:'raidWon';
}
function availableMission(){
  const mission=nextMission();
  return mission&&!mission.automatic&&!mission.steps.includes(granaryTutorial)?mission:null;
}
function refreshCampaignNotice(){
  stableUnlocked=granaryTutorial==='buildStable'||completedMissions.has('giftForKing');
  document.querySelector('[data-kind="8"]').hidden=!stableUnlocked;
  syncFortUnlock();
  const available=savesReady&&availableMission();
  campaignButton.classList.toggle('missionAvailable',!!available);
  campaignButton.setAttribute('aria-label',available?'Campaign · New mission':'Campaign');
}
function startCampaignMission(){
  const mission=raidReplayActive||nextMission();
  if(mission&&!mission.automatic){
    if(missionActive(granaryTutorial))mission.start(granaryTutorial);
    return;
  }
  startGranaryTutorial();
}
function missionActive(stage){
  if(raidReplayActive)return raidReplayActive.steps.includes(stage);
  return nextMission()?.steps.includes(stage)===true;
}
function completeMission(){
  if(raidReplayActive){granaryTutorial='raidWon';return;}
  const mission=nextMission();
  if(!mission?.steps.includes(granaryTutorial))return;
  completedMissions.add(mission.id);
  earnXP('mission');
  granaryTutorial=resumeMission();
  refreshCampaignNotice();
}
function saveGame(){
  if(savesReady&&!scouting)queueCloudSave({...snapshot(),prologueCompleted:true,campaignVersion:2,completedMissions:[...completedMissions],granaryTutorial,raidState:raidSnapshot(),palaceRepair:palaceRepair&&structuredClone(palaceRepair)});
}
async function startGame(data,account='local-dev'){
  partyProfile=account;

  loadCampaign(data);
  playerXP=savedXP(data);
  expeditionClaims=data?.expeditionClaims??{};
  displayXP();
  const arrived=completedMissions.has('arrival');
  const url=new URL(location.href);
  const replay=url.searchParams.get('replay');
  if(replay){
    url.searchParams.delete('replay');
    history.replaceState(history.state,'',url);
  }
  if(arrived&&data.soldiers?.length&&['forest','pass'].includes(replay)&&!remainingExpeditionTime(replay)){
    let status;
    try{
      status=await expeditionStatus();
    }catch(error){console.warn('Expedition status unavailable',error)}
    const party=readExpeditionParty(replay,data.soldiers);
    if(status&&!status[replay]&&party)return beginExpedition(party,replay);
    startVillage(data);
    document.querySelector('#expeditions').click();
    return;
  }
  const replayMissionEntry=replay&&campaignChapters.find(m=>m.replay===replay&&completedMissions.has(m.id));
  if(arrived&&replayMissionEntry){
    const exit=document.querySelector('#exitReplay');
    exit.hidden=false;
    exit.onclick=()=>location.reload();
    if(replay==='arrival')return startPrologue(()=>{
      exit.hidden=true;
      startVillage(data);
    });
    document.querySelector('main').classList.add('raidReplay');
    return startVillage({...data,raidState:null},replayMissionEntry);
  }
  if(arrived)startVillage(data);
  else startPrologue(()=>{
    completedMissions.add('arrival');
    playerXP+=xpRewards.mission;
    displayXP();
    startVillage(data);
  });
}
function startVillage(data,replaying=null){
  mapMusic('village');
  raidReplayActive=replaying;
  granaryTutorial=replaying?replaying.steps[0]:resumeMission(data?.granaryTutorial);
  savedRaid=data?.raidState;
  if(data)restoreGame(data);
  ensurePalace();
  if(!replaying&&placed.some(b=>b.kind===palaceKind&&b.health<=0)&&villagers[data?.palaceRepair?.index])
    palaceRepair=data.palaceRepair;
  savesReady=!replaying;
  refreshCampaignNotice();
  if(replaying)placed.find(b=>b.kind===palaceKind).health=maxHealth[palaceKind];
  if(!replaying)saveGame();
  if(!missionActive(granaryTutorial)){
    clearTimeout(tutorialTimer);
    document.querySelector('#story').hidden=true;
    chapterSpeech.hidden=true;
  }else startCampaignMission();
  setInterval(saveGame,5000);
  previous=performance.now();
  requestAnimationFrame(frame);
}

// Checkpoints are the first saved states of each tutorial mission.
const beginningMissions=[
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
  ['raid','Defend the Royal Palace',['towerBuilt','raid','raidLost'],'raid'],
  ['palaceUpgrade','Upgrade the Royal Palace',['growthIntro','upgradePalace']],
  ['firstExpedition','Beyond Magama',['nandaIntro','recoverTreasure']]
].map(([id,title,steps,replay])=>({id,title,steps,replay,automatic:true,chapter:'CHAPTER 1 · Beginning of Ruhuna'}));
// Later missions supply id, chapter, title, unique steps and start(checkpoint).
// The first step is saved on acceptance. Never add these to beginningMissions.
const laterMissions=[{
  id:'prepareBattle',chapter:'CHAPTER 2 · Return of a True King',title:'Prepare for Battle',
  steps:['battleBriefing','battlePreparation'],start:startBattlePreparation
},{
  id:'battleSouth',chapter:'CHAPTER 2 · Return of a True King',title:'Battle of South',replay:'battleSouth',
  steps:['southChallenge','southBattle','southLost','southSurrender'],start:startSouthBattle
},{
  id:'peoplesKing',chapter:'CHAPTER 2 · Return of a True King',title:'Peoples King',
  steps:['peoplesKingCouncil'],start:startPeoplesKing
},{
  id:'giftForKing',chapter:'CHAPTER 2 · Return of a True King',title:'Gift for the King',
  steps:['cavalryArrival','buildStable'],start:startGiftForKing
}];
const campaignChapters=[...beginningMissions,...laterMissions];
const campaignBook=document.querySelector('#campaignBook');
const campaignButton=document.querySelector('#campaignButton');
const bookGoals={
  giftForKing:'Build a stable for General Assaguththa.',
  peoplesKing:'Hear the council’s appeal and accept the crown of Ruhuna.',
  battleSouth:'Defend the Royal Palace and defeat every soldier in Miththa’s army.',
  arrival:'Reach the bridge, follow Abhaya and attend the council at the palace.',
  food:'Build a granary.',
  staffGranary:'Assign a villager to the granary.',
  timber:'Build a lumber camp and assign a worker.',
  stone:'Build a stone quarry and assign a worker.',
  growth:'Hire two more villagers at the Royal Palace to reach five villagers.',
  homes:'Build a house to increase population capacity.',
  trade:'Build a marketplace and fulfill a cart order.',
  defense:'Build a barrack and train two swordsmen.',
  watchtower:'Build a watchtower.',
  raid:'Defeat both raiders before they destroy the Royal Palace.',
  palaceUpgrade:'Upgrade the Royal Palace to level 2.',
  firstExpedition:'Recover a treasure chest on Forest Trail or Serpent Pass.'
};
function bookConditions(mission,done){
  const details=document.createElement('li');
  details.className='bookConditions';
  const requirement=document.createElement('strong');
  const previous=campaignChapters[campaignChapters.indexOf(mission)-1];
  requirement.textContent=previous?'Requires completion of '+previous.title:'No prerequisite';
  details.append(requirement);
  if(!done&&!mission.steps.includes(granaryTutorial))return details;
  if(mission.id==='prepareBattle'){
    for(const [label,value,target] of battlePreparationGoals()){
      const goal=document.createElement('div');
      goal.textContent=(done||value>=target?'✓ ':'◇ ')+label+' · '+(done?target:value+' / '+target);
      details.append(goal);
    }
  }else details.append(bookGoals[mission.id]);
  return details;
}
campaignButton.onclick=()=>{
  if(!savesReady||scouting||raid||placement||drag)return;
  keys.clear();
  edgePointer=null;
  const current=nextMission();
  const available=availableMission();
  const featured=campaignBook.querySelector('#bookFeatured');
  const tabs=campaignBook.querySelector('#bookTabs');
  const visibleMissions=beginningMissions.every(m=>completedMissions.has(m.id))?campaignChapters:beginningMissions;
  const chapters=[...new Set(visibleMissions.map(m=>m.chapter))];
  const count=visibleMissions.filter(m=>completedMissions.has(m.id)).length;
  const list=campaignBook.querySelector('ol');
  const note=campaignBook.querySelector('#bookNote');
  note.textContent='Only marked missions can be replayed. Replay changes are discarded.';
  if(available)note.textContent='Select a mission to review its conditions. Accept to begin.';
  campaignBook.querySelector('#bookProgress').textContent=count+' of '+visibleMissions.length+' missions completed';
  featured.hidden=!current;
  if(current){
    featured.textContent=(available?'New mission':'Active mission')+'  ◆  '+current.title;
    featured.onclick=()=>showPage(current.chapter,current);
  }
  tabs.replaceChildren();
  for(const chapter of chapters){
    const tab=document.createElement('button');
    const missions=visibleMissions.filter(m=>m.chapter===chapter);
    const finished=missions.filter(m=>completedMissions.has(m.id)).length;
    tab.textContent=chapter+' · '+finished+'/'+missions.length+(finished===missions.length?' ✓':'');
    tab.setAttribute('aria-controls','bookMissions');
    tab.onclick=()=>showPage(chapter,current?.chapter===chapter?current:null);
    tabs.append(tab);
  }
  function showPage(chapter,selected){
    chapters.forEach((name,i)=>tabs.children[i].setAttribute('aria-pressed',String(name===chapter)));
    list.replaceChildren();
    visibleMissions.filter(m=>m.chapter===chapter).forEach((mission,i)=>{
      const {title,replay}=mission;
      const heading={arrival:'Arrival',food:'Development of City',defense:'Defence for People',palaceUpgrade:'Growth',firstExpedition:'Expeditions'}[mission.id];
      if(heading){
        const section=document.createElement('li');
        section.className='bookSection';
        section.textContent=heading;
        list.append(section);
      }
      const row=document.createElement('li');
      const number=document.createElement('small');
      number.textContent=mission.automatic?['◆','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][i]:String(i+1);
      const name=document.createElement('button');
      name.className='bookName';
      name.textContent=title;
      const status=document.createElement('span');
      const done=completedMissions.has(mission.id);
      row.className=done?'complete':mission===current?'current':'locked';
      status.textContent=done?'✓ Completed':mission===current?'In progress':'Locked';
      row.append(number,name,status);
      const details=bookConditions(mission,done);
      details.id='conditions-'+mission.id;
      details.hidden=mission!==selected;
      name.setAttribute('aria-controls',details.id);
      name.setAttribute('aria-expanded',String(!details.hidden));
      row.onclick=e=>{
        if(e.target.closest('button')&&e.target!==name)return;
        const expand=details.hidden;
        for(const panel of list.querySelectorAll('.bookConditions'))panel.hidden=true;
        for(const label of list.querySelectorAll('.bookName'))label.setAttribute('aria-expanded','false');
        details.hidden=!expand;
        name.setAttribute('aria-expanded',String(expand));
        if(expand)details.scrollIntoView({block:'nearest'});
      };
      if(mission===available){
        row.classList.add('available');
        status.textContent='New mission';
        const accept=document.createElement('button');
        accept.textContent='Accept';
        accept.setAttribute('aria-label','Accept '+title);
        accept.onclick=()=>{
          if(!savesReady||scouting||availableMission()!==mission)return;
          granaryTutorial=mission.steps[0];
          refreshCampaignNotice();
          saveGame();
          campaignBook.close();
          startCampaignMission();
        };
        row.append(accept);
      }
      if(replay&&done){
        const button=document.createElement('button');
        button.textContent='↻ Replay';
        button.setAttribute('aria-label','Replay '+title);
        button.onclick=async()=>{
          const actions=campaignBook.querySelectorAll('button');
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
      list.append(row,details);
    });
    list.scrollTop=0;
    list.querySelector('.current')?.scrollIntoView({block:'center'});
  }
  campaignBook.showModal();
  showPage(current?.chapter??chapters.at(-1),current);
};
campaignBook.addEventListener('keydown',event=>event.stopPropagation());
campaignBook.onclose=()=>{keys.clear();edgePointer=null;};


const journey=document.querySelector('#journey');
const journeyInfo=document.querySelector('#journeyInfo');
const leaveJourney=document.querySelector('#leaveJourney');
let routeTimer;
const routeButtons=journey.querySelectorAll('[data-road]');
const expeditionLimits={forest:15,pass:30};
const partyKey='ceylonSaga.expeditionParty';
let partyProfile;
const presetKey=road=>partyKey+'.preset.v1.'+partyProfile+'.'+road;
function readPartyPreset(road){
  try{
    const counts=JSON.parse(localStorage.getItem(presetKey(road)));
    if(Array.isArray(counts)&&counts.length===3)counts.push(0);
    if(Array.isArray(counts)&&counts.length===troopTypes.length&&
      counts.every(n=>Number.isSafeInteger(n)&&n>=0))return counts;
  }catch{}
  return troopTypes.map(()=>0);
}
const partyPanel=document.querySelector('#expeditionParty');
const routesPanel=document.querySelector('#routes');
const depart=document.querySelector('#departJourney');
const troopTypes=['Swordsmen','Archers','Horsemen','Horse Archers'];
const troopIndex=u=>u.horseman?(u.archer?3:2):u.archer?1:0;
let pickedRoad,routeSummary,departing=false;
for(const button of routeButtons)button.querySelector('.routeCap').textContent=expeditionLimits[button.dataset.road]+' troops max';

// Carry counts across the route reload. Only the freshly loaded army supplies units.
function readExpeditionParty(road,army){
  let pick;
  try{
    pick=JSON.parse(sessionStorage.getItem(partyKey));
    sessionStorage.removeItem(partyKey);
  }catch{return null;}
  const counts=pick?.counts;
  if(pick?.road!==road||!Array.isArray(counts)||counts.length!==troopTypes.length||
    !counts.every(n=>Number.isSafeInteger(n)&&n>=0))return null;
  const total=counts.reduce((a,b)=>a+b,0);
  if(!total||total>expeditionLimits[road])return null;
  const party=army.filter(unit=>{
    const i=troopIndex(unit);
    if(!counts[i])return false;
    counts[i]--;
    return true;
  });
  return party.length===total?party:null;
}
const partyRows=troopTypes.map((name,i)=>{
  const row=document.createElement('div');
  const input=document.createElement('input');
  input.type='number';
  input.min=0;
  input.value=0;
  input.id='partyCount'+i;
  const label=document.createElement('label');
  label.htmlFor=input.id;
  label.textContent=name;
  const stock=document.createElement('small');
  label.append(stock);
  function step(delta){
    const button=document.createElement('button');
    button.textContent=delta>0?'+':'−';
    button.setAttribute('aria-label',(delta>0?'Add ':'Remove ')+name);
    button.onclick=()=>{input.value=Number(input.value)+delta;updateParty(i);};
    return button;
  }
  const minus=step(-1),plus=step(1);
  input.oninput=()=>updateParty(i);
  input.onblur=()=>{if(!input.value)input.value=0;};
  const portrait=document.createElement('canvas');
  portrait.className='partyPortrait';
  portrait.width=220;
  portrait.height=240;
  portrait.setAttribute('aria-hidden','true');
  const controls=document.createElement('div');
  controls.className='partySteps';
  controls.append(minus,input,plus);
  row.append(portrait,label,controls);
  document.querySelector('#partyRows').append(row);
  return {row,input,stock,minus,plus,available:0};
});
const partyCounts=()=>partyRows.map(r=>Number(r.input.value));
function updateParty(changed,remember=changed!==undefined){
  const cap=expeditionLimits[pickedRoad];
  if(changed!==undefined){
    const {input,available}=partyRows[changed];
    const others=partyCounts().reduce((sum,n,i)=>i===changed?sum:sum+n,0);
    if(input.value!=='')input.value=T.MathUtils.clamp(Math.floor(Number(input.value)),0,Math.min(available,cap-others));
  }
  const counts=partyCounts(),total=counts.reduce((a,b)=>a+b,0);
  // Only edits replace the preset. A temporary troop shortage must not erase it.
  if(remember){
    try{localStorage.setItem(presetKey(pickedRoad),JSON.stringify(counts));}
    catch{journeyInfo.textContent='Browser storage unavailable. This selection won’t be remembered.';}
  }
  partyRows.forEach(({row,input,minus,plus,available},i)=>{
    row.classList.toggle('enlisted',counts[i]>0);
    input.max=Math.min(available,cap-total+counts[i]);
    input.disabled=departing||!available;
    minus.disabled=departing||!counts[i];
    plus.disabled=departing||counts[i]>=available||total>=cap;
  });
  const meter=document.querySelector('#partyMeter');
  meter.max=cap;
  meter.value=total;
  document.querySelector('#partyTotal').textContent=total+' / '+cap+' troops';
  document.querySelector('#clearParty').disabled=departing||!total;
  document.querySelector('#fillParty').disabled=departing||total>=Math.min(cap,soldiers.length);
  depart.disabled=departing||total<1||total>cap;
  leaveJourney.disabled=departing;
}
function fillParty(){
  let left=expeditionLimits[pickedRoad]-partyCounts().reduce((a,b)=>a+b,0);
  while(left>0){
    const row=partyRows.find(r=>Number(r.input.value)<r.available);
    if(!row)break;
    row.input.value=Number(row.input.value)+1;
    left--;
  }
  updateParty(undefined,true);
}
document.querySelector('#fillParty').onclick=fillParty;
document.querySelector('#clearParty').onclick=()=>{
  partyRows.forEach(r=>r.input.value=0);
  updateParty(undefined,true);
};
function showRoutes(){
  pickedRoad=null;
  partyPanel.hidden=true;
  routesPanel.hidden=false;
  journey.scrollTop=0;
  journey.querySelector('h2').textContent='Expeditions';
  journeyInfo.textContent=routeSummary;
  leaveJourney.textContent='Cancel';
  refreshRoutes();
}
function refreshRoutes(){
  for(const button of routeButtons){
    const left=remainingExpeditionTime(button.dataset.road);
    button.disabled=!soldiers.length||left>0;
    button.querySelector('.routeAction').textContent=left?'Ready in '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):soldiers.length?'Choose troops  \u203a':'No troops available';
  }
}
journey.onclose=()=>clearInterval(routeTimer);
document.querySelector('#expeditions').onclick=async()=>{
  if(!savesReady||scouting||raid||placement||drag)return;
  keys.clear();
  edgePointer=null;
  showRoutes();
  for(const b of routeButtons){
    b.disabled=true;
    b.querySelector('.routeAction').textContent='Checking availability…';
  }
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
    for(const b of routeButtons)b.querySelector('.routeAction').textContent='Unavailable';
    journeyInfo.textContent='Cannot check expedition availability. Reopen Expeditions to retry.';
    return;
  }
  routeSummary=soldiers.length
    ?soldiers.length+' troops available. Reach the chest with one survivor to win gold and supplies. All troops return home.'
    :'Train at least one unit at the Barrack or Stable to begin.';
  showRoutes();
  clearInterval(routeTimer);
  routeTimer=setInterval(refreshRoutes,1000);
};
leaveJourney.onclick=()=>pickedRoad?showRoutes():journey.close();
journey.oncancel=e=>{if(departing)e.preventDefault();};
journey.onkeydown=e=>e.stopPropagation();
for(const button of routeButtons){
  button.onclick=()=>{
    if(remainingExpeditionTime(button.dataset.road))return refreshRoutes();
    pickedRoad=button.dataset.road;
    routesPanel.hidden=true;
    partyPanel.hidden=false;
    showPortrait();
    journey.scrollTop=0;
    journey.querySelector('h2').textContent=pickedRoad==='forest'?'Forest Trail':'Serpent Pass';
    journeyInfo.textContent='Choose up to '+expeditionLimits[pickedRoad]+' troops for this expedition.';
    leaveJourney.textContent='Back to routes';
    const preset=readPartyPreset(pickedRoad);
    let remaining=expeditionLimits[pickedRoad];
    partyRows.forEach((r,i)=>{
      r.available=soldiers.filter(u=>troopIndex(u)===i).length;
      r.stock.textContent=r.available+' available';
      r.row.toggleAttribute('data-empty',!r.available);
      const count=Math.min(preset[i],r.available,remaining);
      r.input.value=count;
      remaining-=count;
    });
    updateParty();
  };
}
depart.onclick=async()=>{
  if(depart.disabled||!pickedRoad||departing)return;
  departing=true;
  updateParty();
  journeyInfo.textContent='Saving your village…';
  try{
    sessionStorage.setItem(partyKey,JSON.stringify({road:pickedRoad,counts:partyCounts()}));
    const error=await replayMission(pickedRoad);
    if(!error)return;
    journeyInfo.textContent=error;
  }catch{
    journeyInfo.textContent='Could not prepare your expedition. Check browser storage and retry.';
  }
  try{sessionStorage.removeItem(partyKey);}catch{}
  departing=false;
  updateParty();
};
function beginExpedition(party,road){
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
        const reward=loot&&await recordExpeditionXP(road,claim);
        journeyInfo.textContent=loot?Object.entries(loot).map(([key,n])=>'+'+n+' '+key).join(' · ')+' · Route cooldown: 1 hour':'This route is already on cooldown.';
        if(reward)journeyInfo.textContent+=' · +'+reward.xp+' XP'+(reward.finished?' · Beyond Magama complete':'');
        leaveJourney.textContent='Return home';
        leaveJourney.onclick=()=>location.reload();
      }catch{
        journeyInfo.textContent='Could not confirm the reward. Check your connection and retry.';
        leaveJourney.textContent='Retry save';
        leaveJourney.onclick=bank;
      }finally{leaveJourney.disabled=false;}
    }
    await bank();
  },{road,count:party.length,army:party});
}
