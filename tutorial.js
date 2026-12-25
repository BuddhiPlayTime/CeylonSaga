let granaryTutorial='intro';
const partTwoVoice=new Audio();
const partTwoFolders={
  'Minister Tissa':'තිස්ස අමාත්‍ය (Derek)',
  'Chief Abhaya':'අභය කුමරු (Jack)',
  'General Sumitta':'සුමිත්ත සෙන්පති (Alan)',
  'Nanda':'නන්ද (Dan)',
  'Prince MahaNaga':'මහානාග කුමරු (Adam)'
};
function playPartTwoVoice(speaker,number){
  partTwoVoice.pause();
  partTwoVoice.src='Story/Voice_Part2/'+encodeURIComponent(partTwoFolders[speaker])+'/'+number+'.mp3';
  partTwoVoice.play().catch(error=>{
    if(error.name!=='AbortError')console.warn('Campaign voice',number,error);
  });
}
const guideArrow=document.querySelector('#guideArrow');
const guideSteps={
  buildStable:[8],
  build:[1],wood:[3],stone:[4],house:[0],market:[7],barrack:[6],watchtower:[2],
  assign:[1,'.tutorialAssign'],woodAssign:[3,'.tutorialAssign'],stoneAssign:[4,'.tutorialAssign'],
  hire:[5,'#hireVillager'],upgradePalace:[5,'#upgradePalace'],
  train:[6,'#trainSword'],oneTrained:[6,'#trainSword'],tradeOrder:[7,'#orderList button:enabled'],
  recoverTreasure:[null,'#expeditions']
};
let guideTarget=null,guidePan=false;
function guideNextClick(){
  const step=guideSteps[granaryTutorial];
  if(!step||scouting||raid||placement||kind!==null||!graphicsPanel.hidden||
    !document.querySelector('#accountPanel').hidden||!document.querySelector('#story.tutorial:not([hidden]):not(.talking)'))return;
  const [type,action]=step;
  if(type===null)return document.querySelector(action);
  const site=placed.find(s=>s.kind===type&&!s.builder);
  if(action&&site){
    if(selectedBuilding!==site)return site;
    return document.querySelector(action);
  }
  if(placed.some(s=>s.kind===type&&s.builder))return;
  if(selected&&!selected.soldier&&!selected.job&&!selected.work)
    return document.querySelector('#build [data-kind="'+type+'"]');
  return villagers.find(free);
}
function updateGuide(dt,manual){
  const target=guideNextClick();
  const changed=target!==guideTarget;
  guideTarget=target;
  if(!target){guideArrow.hidden=true;guidePan=false;return;}
  const ui=target instanceof HTMLElement;
  if(changed){
    guidePan=!ui;
    if(ui)target.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  let x,y;
  if(ui){
    const rect=target.getBoundingClientRect();
    if(!rect.width||target.disabled){guideArrow.hidden=true;return;}
    x=rect.left+rect.width/2;
    y=rect.top-5;
  }else{
    const p=target.position||target;
    if(manual||drag)guidePan=false;
    if(guidePan){
      const dx=T.MathUtils.clamp(p.x,-47,47)-focus.x;
      const dz=T.MathUtils.clamp(p.z+span*.09,-47,47)-focus.z;
      const fraction=matchMedia('(prefers-reduced-motion: reduce)').matches?1:1-Math.exp(-7*dt);
      move(dx*fraction,dz*fraction);
      if(Math.hypot(dx,dz)<.06)guidePan=false;
    }
    const scale=innerHeight/span;
    x=innerWidth/2+(p.x-focus.x)*scale;
    y=innerHeight/2+((p.z-focus.z)*.8-(target.position?1.5:2.7))*scale;
  }
  if(x<0||x>innerWidth||y<0||y>innerHeight){guideArrow.hidden=true;return;}
  guideArrow.style.left=x+'px';
  guideArrow.style.top=Math.max(48,y)+'px';
  if(changed||guideArrow.hidden){
    guideArrow.hidden=false;
    for(const animation of guideArrow.getAnimations())animation.currentTime=0;
  }
}

function battlePreparationGoals(){
  const houseLimit=buildings[0].limits[2];
  const houses=placed.filter(site=>site.kind===0&&!site.builder&&site.level>=2);
  const towers=placed.filter(site=>site.kind===2&&!site.builder);
  const archers=soldiers.filter(unit=>unit.archer&&!unit.horseman).length;
  return [
    ['Build and upgrade houses to Lv. 2',houses.length,houseLimit],
    ['Fill population capacity',population(),palaceCapacity+houseLimit*houseCapacity[2]],
    ['Train archers',archers,10],
    ['Train swordsmen',soldiers.filter(u=>!u.archer&&!u.horseman).length,10],
    ['Build watchtowers',towers.length,2],
    ['Upgrade all towers to Lv. 2',towers.filter(site=>site.level>=2).length,Math.max(2,towers.length)]
  ];
}

function startGiftForKing(stage){
  const story=document.querySelector('#story'),main=story.parentElement;
  const objective=story.querySelector('#objective'),next=chapterSpeech.querySelector('button');
  story.getAnimations().forEach(a=>a.cancel());
  story.className='tutorial';
  story.hidden=false;
  story.querySelector('.chapterLabel').textContent='Chapter 2 · Return of a True King';
  story.querySelector('#missionTitle').textContent='Gift for the King';
  chapterSpeech.hidden=true;
  function buildStable(){
    granaryTutorial='buildStable';
    main.classList.add('stableQuest');
    refreshCampaignNotice();
    guideTarget=null;
    objective.textContent='Build a stable · 0 / 1';
    onVillageProgress=()=>{
      if(scouting||!missionActive('buildStable'))return;
      const site=placed.find(b=>b.kind===stableKind);
      if(!site||site.builder){
        objective.textContent=site?'Stable under construction':villagers.some(v=>!v.job&&!v.work)?
          'Build a stable · 0 / 1':'Free a villager to build a stable';
        return;
      }
      onVillageProgress=null;
      main.classList.remove('stableQuest');
      completeMission();
      saveGame();
      objective.textContent='✓ Stable complete';
      setTimeout(()=>{if(!missionActive(granaryTutorial))story.hidden=true;},4000);
    };
    updateStock();
  }
  if(stage==='buildStable')return buildStable();
  const palace=placed.find(b=>b.kind===palaceKind);
  const lines=[
    ['General Assaguththa','මාගේ ප්‍රණාමය, මහරජතුමනි! මම අස්සගුත්ත. අපි අශ්වාරෝහක සෙබළුන්. මතු යම් දිනක රුහුණේ රජ වන රජුගේ අශ්වාරෝහක සේනාව ලෙස දිවි පිදීමට අපි දිවුරුම් දී ඇත්තෙමු. මේ අවස්ථාව ලැබෙන තුරු අපි අවුරුදු ගණනාවක් බලා සිටියා.'],
    ['Prince MahaNaga','ඔබ අප සමඟ එක් වීම අපේ රාජ්‍යයට ලොකු හයියක්, අස්සගුත්ත.'],
    ['General Assaguththa','එසේ නම් රජතුමනි, මට හැකියි තවත් අශ්වාරෝහක සේනාවක් පුහුණු කරවන්නට. ඒ සඳහා මට අශ්වගාලක් සාදා දෙන්න. ඉතිරිය මා බලාගන්නම්.']
  ];
  keys.clear();
  edgePointer=null;
  selectGroup([]);
  main.classList.add('briefing');
  story.style.pointerEvents='auto';
  objective.textContent='General Assaguththa approaches the Royal Palace';
  const lock=new AbortController();
  for(const type of ['keydown','keyup','wheel','pointerdown','pointerup','contextmenu']){
    window.addEventListener(type,e=>{
      if(next.contains(e.target)&&!chapterSpeech.hidden&&
        (!type.startsWith('key')||['Enter',' '].includes(e.key)))return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },{capture:true,passive:false,signal:lock.signal});
  }
  const riders=Array.from({length:4},(_,i)=>{
    const unit=i===0?createMountedRider('assaguththa'):createHorseman();
    if(i===0)unit.scale.setScalar(1.3);
    scene.add(unit);
    return unit;
  });
  // Prefer an open gate. For a completely sealed palace allow the royal escort through.
  let points;
  for(const planBreach of [false,true]){
    for(const b of villageBridges){
      const position=new T.Vector3(b.side*(b.start+2),0,b.z);
      const route=findRoute({position,planBreach},null,palace);
      if(!route)continue;
      points=[new T.Vector3(position.x+b.side*10,0,b.z),position,
        ...route.reverse().map(p=>new T.Vector3(p.x,0,p.z))];
      break;
    }
    if(points)break;
  }
  if(!points){
    const b=villageBridges[0];
    points=[new T.Vector3(b.side*(b.finish+3),0,b.z),new T.Vector3(b.side*b.start,0,b.z),
      new T.Vector3(palace.x,0,palace.z+palace.d+1)];
  }
  const path=new T.CatmullRomCurve3(points);
  path.arcLengthDivisions=points.length*10;
  const length=path.getLength(),zoom=span;
  span=24;
  let distance=9,elapsed=0;
  function speak(){
    showChapterLine(...lines.shift());
    next.textContent=lines.length?'Continue':'Build a stable';
    next.focus();
  }
  next.disabled=false;
  next.onclick=()=>{
    if(lines.length)return speak();
    next.onclick=null;
    lock.abort();
    keys.clear();
    story.style.pointerEvents='';
    story.classList.remove('talking');
    main.classList.remove('briefing');
    chapterSpeech.hidden=true;
    for(const rider of riders){scene.remove(rider);rider.dispose();}
    span=zoom;
    dirty=true;
    buildStable();
    saveGame();
  };
  cavalryScene=dt=>{
    elapsed+=dt;
    const speed=elapsed<.8?0:Math.min(8,Math.sqrt(Math.max(0,length-distance)*18));
    distance=Math.min(length,distance+speed*dt);
    riders.forEach((unit,i)=>{
      const t=T.MathUtils.clamp((distance-i*3)/length,0,1);
      path.getPointAt(t,unit.position);
      if(bridgePassage(unit.position.x,unit.position.z))unit.position.y=.11;
      const direction=path.getTangentAt(t);
      turnUnit(unit,Math.atan2(direction.x,direction.z),dt);
      unit.animate(dt,speed);
    });
    advanceGates(dt,riders);
    const lead=riders[0].position;
    focus.lerp(lead,elapsed<.1?1:1-Math.exp(-7*dt));
    focus.y=0;
    forest.update(span,focus,innerWidth/innerHeight);
    camera.top=span/2;
    camera.bottom=-camera.top;
    camera.right=camera.top*innerWidth/innerHeight;
    camera.left=-camera.right;
    camera.updateProjectionMatrix();
    camera.position.copy(focus).add(new T.Vector3(0,120,90));
    camera.lookAt(focus);
    renderer.render(scene,camera);
    if(distance>=length){
      cavalryScene=null;
      story.classList.add('talking');
      chapterSpeech.hidden=false;
      speak();
    }
  };
}

function startPeoplesKing(){
  const lines=[
    ['General Sumitta','අපි ජයගත්තා, කුමරුනි! මිත්තගේ සේනාව සුනු විසුනු කර දැමුවා අපේ සෙබළුන්!'],
    ['Chief Abhaya','ඔබතුමාගේ මඟපෙන්වීම අපේ සෙබළුන්ව ජයග්‍රහණය වෙත ගෙන ගියා. මිත්ත තමන්ගේ පරාජය පිළිගත්තා. ඔහු නැවත මාගම දෙස බලන්නේවත් නැති බව මට විශ්වාසයි.'],
    ['Minister Tissa','එය නම් සැබෑවක්. ඔහුගෙන් නැවත අපට කරදරයක් නම් වෙන්නේ නැහැ. කුමරුනි, රටේ ජනතාව ඔබතුමා ගැන බලාපොරොත්තු තබාගෙනයි සිටින්නේ. ඉතින් රාජ්‍යත්වය භාරගැනීමට තවත් හොඳ අවස්ථාවක් තිබේද?'],
    ['Chief Abhaya','එය සැබෑවක්, කුමරුනි. ඔබතුමා අද සිට මේ රුහුණු රාජ්‍යයේ ජනතාවගේ රජුයි!'],
    ['Prince MahaNaga','ජනතාවගේ බලාපොරොත්තුව එය නම්, මා හට එය ගෞරවයක්. මෙතැන් සිට අපි රුහුණු රාජ්‍යය නැවත නොවැටෙන සේ ගොඩනඟමු.']
  ];
  const story=document.querySelector('#story');
  const main=story.parentElement;
  const next=chapterSpeech.querySelector('button');
  keys.clear();
  edgePointer=null;
  story.getAnimations().forEach(animation=>animation.cancel());
  story.className='tutorial talking';
  story.hidden=false;
  story.querySelector('.chapterLabel').textContent='Chapter 2 · Return of a True King';
  story.querySelector('#missionTitle').textContent='Peoples King';
  story.querySelector('#objective').textContent='Hear the council’s appeal';
  main.classList.add('briefing');
  chapterSpeech.hidden=false;
  next.disabled=false;
  function speak(){
    showChapterLine(...lines.shift());
    next.textContent=lines.length?'Continue':'Accept the crown';
    next.focus();
  }
  next.onclick=()=>{
    if(lines.length)return speak();
    next.onclick=null;
    chapterSpeech.hidden=true;
    main.classList.remove('briefing');
    story.classList.remove('talking');
    story.hidden=true;
    completeMission();
    saveGame();
  };
  speak();
}

function startBattlePreparation(checkpoint){
  const story=document.querySelector('#story');
  const main=story.parentElement;
  const next=chapterSpeech.querySelector('button');
  const objective=story.querySelector('#objective');
  story.getAnimations().forEach(animation=>animation.cancel());
  story.className='tutorial';
  story.hidden=false;
  story.querySelector('.chapterLabel').textContent='Chapter 2 · Return of a True King';
  story.querySelector('#missionTitle').textContent='Prepare for Battle';
  story.querySelector('#granaryTip')?.remove();

  function showGoals(){
    partTwoVoice.pause();
    main.classList.remove('briefing');
    story.classList.remove('talking');
    chapterSpeech.hidden=true;
    next.onclick=null;
    granaryTutorial='battlePreparation';
    objective.replaceChildren();
    objective.classList.add('battleGoals');
    const rows=battlePreparationGoals().map(([label])=>{
      const row=document.createElement('span');
      const count=document.createElement('b');
      row.append(label,count);
      objective.append(row);
      return {row,count};
    });
    onVillageProgress=()=>{
      if(scouting||!missionActive('battlePreparation'))return;
      const goals=battlePreparationGoals();
      goals.forEach(([,value,target],i)=>{
        const done=value>=target;
        rows[i].row.classList.toggle('met',done);
        rows[i].count.textContent=(done?'✓ ':'')+value+' / '+target;
      });
      if(!goals.every(([,value,target])=>value>=target))return;
      onVillageProgress=null;
      completeMission();
      saveGame();
      objective.classList.remove('battleGoals');
      objective.textContent='✓ Mission complete · Magama is ready';
      setTimeout(()=>{
        if(!missionActive(granaryTutorial))story.hidden=true;
      },4000);
    };
    onVillageProgress();
    if(checkpoint==='battleBriefing'&&onVillageProgress)saveGame();
  }

  if(checkpoint==='battlePreparation')return showGoals();
  keys.clear();
  edgePointer=null;
  main.classList.add('briefing');
  story.classList.add('talking');
  chapterSpeech.hidden=false;
  next.disabled=false;
  playPartTwoVoice('General Sumitta',28);
  showChapterLine('General Sumitta','මහානාග කුමරුනි, අපගේ ඔත්තුකරුවන් පවසන අන්දමට මිත්ත විශාල සේනාවක් රැගෙන මාගම ආක්‍රමණය කිරීමට සූදානම් වන බව ආරංචියි. ඊට පෙර මාගම ආරක්ෂා කරගැනීමට අප සූදානම් විය යුතුයි.');
  next.textContent='Continue';
  next.onclick=()=>{
    showChapterLine('Prince MahaNaga','එසේ නම් අපි මේ ප්‍රශ්නය දැන්ම විසඳගමු. මාගම ආරක්ෂාව තර කරමු.');
    next.textContent='Prepare for battle';
    playPartTwoVoice('Prince MahaNaga',29);
    next.onclick=showGoals;
  };
  next.focus();
}
function tutorialWorkplace(){
  if(['stone','stoneAssign'].includes(granaryTutorial))return 4;
  if(['wood','woodAssign'].includes(granaryTutorial))return 3;
  return 1;
}

let tutorialTimer;
function startGranaryTutorial(){
  clearTimeout(tutorialTimer);
  const expeditionButton=document.querySelector('#expeditions');
  expeditionButton.classList.remove('questTarget');
  if(!missionActive(granaryTutorial)){
    document.querySelector('#story').hidden=true;
    document.querySelector('main').classList.remove('granaryQuest','briefing');
    return;
  }
  const checkpoint=granaryTutorial;
  const growth=['growthIntro','upgradePalace'].includes(checkpoint);
  const expedition=['nandaIntro','recoverTreasure'].includes(checkpoint);
  const stale=()=>!missionActive(granaryTutorial)||granaryTutorial!==checkpoint;
  if(['towerBuilt','raid','raidLost'].includes(granaryTutorial))return scheduleRaid();
  const tower=['armyReady','watchtower'].includes(granaryTutorial);
  const commerce=['housed','market','tradeOrder'].includes(granaryTutorial);
  const defense=['traded','barrack','train','oneTrained'].includes(granaryTutorial);
  const housing=['recruited','house'].includes(granaryTutorial);
  const hiring=['stoneStaffed','hire'].includes(granaryTutorial);
  const stone=['woodStaffed','stone','stoneAssign'].includes(granaryTutorial);
  const wood=['staffed','wood','woodAssign'].includes(granaryTutorial);
  const staffing=['staffIntro','assign'].includes(granaryTutorial);
  const story=document.querySelector('#story');
  const mission=story.querySelector('.mission');
  const next=chapterSpeech.querySelector('button');
  const main=story.parentElement;
  const title=story.querySelector('#missionTitle');
  const objective=story.querySelector('#objective');
  const granaryButton=document.querySelector('[data-kind="1"]');

  function showQuest(){
    if(stale())return;
    partTwoVoice.pause();
    // Only advance dialogue stages. Resuming a saved quest keeps its checkpoint.
    if(granaryTutorial==='intro')granaryTutorial='build';
    else if(granaryTutorial==='staffIntro')granaryTutorial='assign';
    else if(granaryTutorial==='staffed')granaryTutorial='wood';
    else if(granaryTutorial==='woodStaffed')granaryTutorial='stone';
    else if(granaryTutorial==='stoneStaffed')granaryTutorial='hire';
    else if(granaryTutorial==='housed')granaryTutorial='market';
    else if(granaryTutorial==='traded')granaryTutorial='barrack';
    else if(housing)granaryTutorial='house';
    main.classList.remove('briefing');
    story.classList.remove('talking');
    chapterSpeech.hidden=true;
    next.onclick=null;
    story.hidden=false;
    if(expedition){
      granaryTutorial='recoverTreasure';
      expeditionButton.classList.add('questTarget');
      mission.querySelector('.chapterLabel').textContent='Expeditions  •  Part XII';
      title.textContent='Beyond Magama';
      objective.textContent='Recover an expedition treasure chest';
      mission.querySelector('#granaryTip')?.remove();
      const tip=document.createElement('p');
      tip.id='granaryTip';
      tip.textContent='Open Expeditions and choose either route. Defeat the bosses and get at least one soldier to the chest.';
      mission.append(tip);
      saveGame();
      return;
    }
    if(growth){
      granaryTutorial='upgradePalace';
      main.classList.add('growthQuest');
      mission.querySelector('.chapterLabel').textContent='Growth  •  Part XI';
      title.textContent='Upgrade the Royal Palace';
      objective.textContent='Reach Royal Palace level 2';
      mission.querySelector('#granaryTip')?.remove();
      const tip=document.createElement('p');
      tip.id='granaryTip';
      tip.textContent='Select the Royal Palace and click Upgrade. You need '+Object.entries(palaceUpgradeCost).map(([name,n])=>n+' '+name).join(' · ')+'.';
      mission.append(tip);
      finishPalaceQuest();
      saveGame();
      return;
    }
    main.classList.add('granaryQuest');
    main.classList.toggle('assignQuest',staffing);
    mission.querySelector('.chapterLabel').textContent=hiring?'Tutorial  •  Part V':stone?'Tutorial  •  Part IV':wood?'Tutorial  •  Part III':staffing?'Tutorial  •  Part II':'Tutorial  •  Part I';
    title.textContent=hiring?'Growing Magama':stone?'Stone for Magama':wood?'Timber for Magama':'Food for Magama';
    objective.textContent=staffing?'Assign a granary worker · 0 / 1':'Build a granary · 0 / 1';
    mission.querySelector('#granaryTip')?.remove();
    const tip=document.createElement('p');
    tip.id='granaryTip';
    tip.textContent=staffing?'Select the granary, then click Assign beside an empty worker slot.':'Select a villager, then drag Granary onto open ground.';
    mission.append(tip);
    if(commerce){
      mission.querySelector('.chapterLabel').textContent='Tutorial  •  Part VII';
      title.textContent='Trade in Magama';
      updateMarketQuest();
      saveGame();
      return;
    }
    if(tower){
      granaryTutorial='watchtower';
      main.classList.add('towerQuest');
      mission.querySelector('.chapterLabel').textContent='Tutorial  •  Part IX';
      title.textContent='Guard the Royal Palace';
      objective.textContent='Build a watchtower · 0 / 1';
      tip.textContent='Select a free villager and drag Watchtower near the Royal Palace. Trade at the Marketplace if you need gold.';
      granaryButton.parentElement.scrollTop=0;
      if(!finishTowerQuest())saveGame();
      return;
    }
    if(defense){
      mission.querySelector('.chapterLabel').textContent='Tutorial  •  Part VIII';
      title.textContent='Defending Magama';
      updateArmyQuest();
      saveGame();
      return;
    }
    if(housing){
      main.classList.add('houseQuest');
      mission.querySelector('.chapterLabel').textContent='Tutorial  •  Part VI';
      title.textContent='Homes for Magama';
      objective.textContent='Build a house · 0 / 1';
      tip.textContent='Select a free villager and drag House onto open ground. Each finished house raises the population limit by 5.';
      granaryButton.parentElement.scrollTop=0;
      if(!updateHouseQuest())saveGame();
      return;
    }
    if(hiring){
      main.classList.add('hireQuest');
      tip.textContent='Select the Royal Palace and click Hire Villager. Each hire costs '+hireCost.Food+' Food and '+hireCost.Gold+' Gold.';
      updateHireQuest();
      saveGame();
      return;
    }
    granaryButton.parentElement.scrollTop=0;
    if(!finishGranaryTutorial())saveGame();
  }

  function begin(){
    if(stale())return;
    if(document.querySelector('#journey').open||document.querySelector('#campaignBook').open||document.querySelector('#rankBoard').open||document.querySelector('#raidHistory').open||scouting||placement||drag||kind!==null||!graphicsPanel.hidden||!document.querySelector('#accountPanel').hidden){
      tutorialTimer=setTimeout(begin,500);
      return;
    }
    // Release the prologue's final fade before reusing the chapter overlay.
    story.getAnimations().forEach(animation=>animation.cancel());
    story.className='tutorial';
    story.hidden=false;
    chapterSpeech.hidden=true;
    if(checkpoint==='upgradePalace'||checkpoint==='recoverTreasure')return showQuest();
    if(['watchtower','market','tradeOrder','barrack','train','oneTrained','house','build','assign','wood','woodAssign','stone','stoneAssign','hire'].includes(granaryTutorial))return showQuest();
    keys.clear();
    edgePointer=null;
    main.classList.add('briefing');
    story.classList.add('talking');
    next.disabled=false;
    chapterSpeech.hidden=false;
    const lines=expedition?[
      'මහරජතුමනි, මා නන්ද. ඔබවහන්සේ හමු වී මා සොයාගත් දේ ගැන දැනුම් දෙන්නැයි තිස්ස අමාත්‍යතුමා මට පැවසුවා.',
      'රාජධානියේ වන මායිම් දිගේත්, මිනිසුන් කලාතුරකින් පා තබන ඈත පළාත්වලත් ගවේෂණයේ යෙදෙන එකයි මගේ කාර්යය. මාගමට අවශ්‍ය සම්පත් රැසක් සොයාගත හැකි මාර්ග කිහිපයක් මට හමු වුණා.',
      'ඒත් ඒ මංපෙත්වල වෘකයන් හා කොල්ලකරුවන් ගැවසෙනවා. මට තනිවම ඒ මඟ යන්න බැහැ. ඔබවහන්සේගේ සෙබළුන් මා සමඟ එවන්න. අපි මඟ රැක සිටින සතුරන් පරදවා ඒ සම්පත් මාගමට ගෙන එමු.',
      'අපට විශේෂයෙන්ම වටින්නේ ගල් අඟුරුයි. අපේ කර්මාන්තශාලාවල උදුන් දැල්වීමට ඉන්ධන ලෙස ගල් අඟුරු අවශ්‍ය වෙනවා. ඒ මංපෙත් කෙළවර ඇති නිධන් පෙට්ටිවල රන් හා වෙනත් සම්පත් අතර ගල් අඟුරුත් තිබෙන්න පුළුවන්.'
    ]:growth?[
      'මහානාග කුමරුනි, අපි සතුරු ප්‍රහාරයෙන් මාගම රැකගත්තා. දැන් අපේ නගරය තවත් දියුණු කිරීමට කාලයයි. ඒ සඳහා පළමුව අපේ රජ මැදුර වැඩිදියුණු කළ යුතුයි.',
      'රජ මැදුර දියුණු වන විට අපට තවත් නිවාස හා වැඩබිම් ඉදිකරන්නත්, නිෂ්පාදන ධාරිතාව වැඩි කරන්නත් හැකි වෙනවා. නව ගොඩනැඟිලි ඉදිකිරීමටත් නව පරපුරක සෙබළුන් පුහුණු කිරීමටත් එයින් මඟ පෑදෙනවා.',
      'සෑම ගොඩනැඟිල්ලක්ම වැඩිදියුණු කළ හැක්කේ රජ මැදුරේ මට්ටම දක්වා පමණයි. රජ මැදුර දෙවන මට්ටමට ගෙන එමු. එවිට අපේ බැරැක්කයත් දියුණු කර දුනුවායන් පුහුණු කළ හැකියි.'
    ]:commerce?[
      'මහානාග කුමරුනි, ගම්වැසියන් බඳවා ගැනීමටත් සෙබළුන් පුහුණු කිරීමටත් රන් කාසි අවශ්‍යයි. අපේ අතිරික්ත අස්වැන්නත් අමුද්‍රව්‍යත් වෙළෙඳුන්ට විකුණා රාජ භාණ්ඩාගාරයට ආදායමක් ලබාගන්න පුළුවන්.',
      'අපි මාගම වෙළෙඳපොළක් ඉදි කරමු. වෙළෙඳ කරත්තය එහි පැමිණෙන සෑම වාරයකම අලුත් ඇණවුමක් ලැබෙනවා. වෙළෙඳපොළ තෝරා බැලුවොත් අවශ්‍ය භාණ්ඩ ප්‍රමාණයත් ඒ වෙනුවෙන් ලැබෙන රන් කාසි ගණනත් දැකගන්න පුළුවන්.',
      'ඇණවුමක් ඉටු කරන්න ලැබෙන්නේ මිනිත්තු දෙක තුනක් පමණයි. කාලය අවසන් වීමට පෙර භාණ්ඩ යවන්න. එවිට අපට රන් කාසි ලැබෙනවා. සෙබළුන් දෙදෙනකු පුහුණු කරන්න රන් කාසි විස්සක් වෙන් කර තබමු.'
    ]:tower?[
      'මහානාග කුමරුනි, අපේ සෙබළුන් දැන් සූදානම්. ඔවුන්ගේ ප්‍රධාන වගකීම රජ මාලිගය රැක ගැනීමයි. සතුරන් අතින් මාලිගය විනාශ වුණොත් අපට මුළු රාජ්‍යයම අහිමි වෙනවා.',
      'සතුරන් මාලිගයට ළඟා වීමට පෙර ඔවුන්ගේ පැමිණීම දැකගන්න අපට මුර කුලුනක් අවශ්‍යයි. ගම්වැසියකු තෝරාගෙන මාලිගයට පිවිසෙන මඟ දිස්වන තැනක මුර කුලුනක් ඉදි කිරීමට අණ දෙන්න.'
    ]:defense?[
      'මහානාග කුමරුනි, මාගම යළි ගොඩනැඟෙන මේ මොහොතේ අපේ ගම්වැසියන් සතුරු ප්‍රහාරවලින් රැකගන්න අපට සේනාවක් අවශ්‍යයි.',
      'පළමුව සෙබළුන් පුහුණු කිරීමට හමුදා කඳවුරක් ඉදි කරමු. ඉන්පසු කඩු ශිල්පයට දක්ෂ සෙබළුන් දෙදෙනකු පුහුණු කරන්න.'
    ]:housing?[
      population()>=populationLimit()
        ?'මහානාග කුමරුනි, දැන් මාගම ජනගහනය අපට නවාතැන් සැපයිය හැකි උපරිම සීමාවට ළඟා වෙලා. තවත් පිරිසක් මෙහි පදිංචියට කැඳවන්න නම් අපි අලුත් නිවාස ඉදි කළ යුතුයි.'
        :'මහානාග කුමරුනි, මාගමට තවත් පිරිසක් පදිංචියට කැඳවන්න නම් අපි ඔවුන්ට නවාතැන් සපයන්න ඕනෑ.',
      'දැනට වැඩක් පැවරී නැති ගම්වැසියකු තෝරාගෙන නිවසක් ඉදි කිරීමට අණ දෙන්න. අපි ඉදි කරන සෑම නිවසකින්ම තවත් පස්දෙනකුට නවාතැන් ලැබෙනවා.'
    ]:hiring?[
      'මහානාග කුමරුනි, අපේ ගම්වැසියන් දැන් ධාන්‍යාගාරයේත් දැව කඳවුරේත් ගල් කොරියේත් වැඩ කරනවා. මාගම තවදුරටත් ගොඩනඟන්න අපට තවත් අත් උදව් අවශ්‍යයි.',
      'අපි තවත් ගම්වැසියන් දෙදෙනකු මාගමට කැඳවමු. රජ මාලිගය භාවිතා කර එය අපට සිදු කරගත හැකියි.'
    ]:stone?[
      'කුමරුනි, දැන් අපට දැව ලැබෙනවා. එහෙත් මාගම තවත් ගොඩනැගිලි ඉදි කරන්න නම් ඒවායේ අත්තිවාරම් සඳහා ගල් ද අවශ්‍යයි.',
      'ගල් නිධියක් අසල ගල් කොරියක් ඉදි කරමු. ඉන්පසු ගම්වැසියකු එහි සේවයට පත් කරන්න. ඔහු ගල් කඩා කොරියට ගෙන ඒවි.'
    ]:wood?[
      'කුමරුනි, දැන් අපේ ගම්වැසියන්ට ආහාර සැපයීමට කටයුතු යොදා අවසන්. මාගම තවත් නිවාස හා ගොඩනැගිලි ඉදි කිරීමට අපට දැව අවශ්‍යයි.',
      'වනාන්තරය අසල දැව කඳවුරක් ඉදි කරමු. ඉන්පසු ගම්වැසියකු එහි සේවයට පත් කරන්න. ඔහු ගස් කපා දැව කඳවුරට ගෙන ඒවි.'
    ]:staffing?[
      'කුමරුනි, දැන් ධාන්‍යාගාරය සූදානම්. කුඹුරුවල අස්වැන්න නෙළා ධාන්‍යාගාරයට ගෙන එන්න අපි ගම්වැසියකු පත් කරමු.'
    ]:[
      'කුමරුනි, මාගම යළි ගොඩනැඟීමට නම් අපි මුලින්ම ජනතාවට ආහාර සපයන්න ඕනෑ. අස්වැන්න සුරක්ෂිතව තබාගන්න අපි ධාන්‍යාගාරයක් ඉදි කරමු.',
      'ගම්වැසියකු තෝරාගෙන ධාන්‍යාගාරය ඉදි කිරීමට අණ දෙන්න. එය ඉදි කළ පසු ඔහු ඒ අවට කුඹුරු අස්වද්දාවි.'
    ];
    let line=0;
    function speak(){
      const speaker=expedition?'Nanda':tower||defense?'General Sumitta':growth||commerce||housing||hiring?'Chief Abhaya':'Minister Tissa';
      // Each mission starts at a fixed recording, including when replayed separately.
      const firstClip=expedition?24:growth?21:tower?17:defense?15:commerce?12:
        housing?10:hiring?8:stone?6:wood?4:staffing?3:1;
      showChapterLine(speaker,lines[line]);
      playPartTwoVoice(speaker,firstClip+line);
      next.textContent=line<lines.length-1?'Continue':tower?'Build a watchtower':commerce?'Open trade':defense?'Build a barrack':housing?'Build a house':hiring?'Hire villagers':stone?'Build a stone quarry':wood?'Build a lumber camp':staffing?'Assign a worker':'Build a granary';
      if(growth&&line===lines.length-1)next.textContent=palaceAtLevelTwo()?'Continue':'Upgrade the Royal Palace';
      if(expedition&&line===lines.length-1)next.textContent='Prepare the expedition';
      next.focus();
    }
    next.onclick=()=>{
      if(stale())return;
      if(++line<lines.length)speak();
      else showQuest();
    };
    speak();
  }
  tutorialTimer=setTimeout(begin,checkpoint==='growthIntro'?10000:['intro','nandaIntro'].includes(checkpoint)?5000:['staffIntro','staffed','woodStaffed','stoneStaffed','recruited','housed','traded','armyReady'].includes(granaryTutorial)?1500:0);
}

function palaceAtLevelTwo(){
  return placed.some(site=>site.kind===palaceKind&&site.level>=2);
}
function finishPalaceQuest(){
  if(scouting||granaryTutorial!=='upgradePalace'||!missionActive(granaryTutorial)||!palaceAtLevelTwo())return;
  completeMission();
  document.querySelector('main').classList.remove('growthQuest');
  document.querySelector('#granaryTip')?.remove();
  startGranaryTutorial();
}

function updateHireQuest(){
  if(scouting||granaryTutorial!=='hire')return;
  const story=document.querySelector('#story');
  // Count villagers beyond the three founders, including hires in older saves.
  const count=Math.min(2,Math.max(0,villagers.length-3));
  story.querySelector('#objective').textContent='Hire two villagers · '+count+' / 2';
  if(count<2)return;
  completeMission();
  story.querySelector('#granaryTip')?.remove();
  story.parentElement.classList.remove('hireQuest');
  startGranaryTutorial();
}

function updateHouseQuest(){
  if(scouting||granaryTutorial!=='house'||!placed.some(site=>site.kind===0&&!site.builder))return false;
  completeMission();
  const story=document.querySelector('#story');
  story.querySelector('#granaryTip')?.remove();
  story.querySelector('#objective').textContent='House complete · 1 / 1';
  story.parentElement.classList.remove('houseQuest');
  saveGame();
  startGranaryTutorial();
  return true;
}

// The trade handler calls this only after deducting goods and crediting gold.
function updateMarketQuest(paid=false){
  if(scouting||!['market','tradeOrder'].includes(granaryTutorial))return;
  const story=document.querySelector('#story');
  const main=story.parentElement;
  const objective=story.querySelector('#objective');
  const tip=story.querySelector('#granaryTip');
  const built=placed.some(site=>site.kind===marketKind&&!site.builder);
  main.classList.toggle('marketQuest',!built);
  main.classList.toggle('orderQuest',built&&!paid);
  if(paid){
    completeMission();
    objective.textContent='Trade complete · '+supplies.Gold+' Gold in treasury';
    tip?.remove();
    startGranaryTutorial();
    return;
  }
  if(built)granaryTutorial='tradeOrder';
  objective.textContent=granaryTutorial==='market'?'Build a marketplace · 0 / 1':'Fulfill a cart order · 0 / 1';
  if(tip)tip.textContent=built?
    'Select the Marketplace. When the cart visits, click Send on an order before it expires. Save 20 Gold for two swordsmen.':
    'Select a free villager and drag Marketplace onto open ground.';
}

// The caller saves after construction, demolition, training or quest activation.
function updateArmyQuest(){
  if(scouting||!['barrack','train','oneTrained'].includes(granaryTutorial))return;
  const story=document.querySelector('#story');
  const main=story.parentElement;
  const tip=story.querySelector('#granaryTip');
  const objective=story.querySelector('#objective');
  const built=placed.some(site=>site.kind===barrackKind&&!site.builder);
  if(built&&granaryTutorial==='barrack')granaryTutorial='train';
  main.classList.toggle('barrackQuest',!built);
  main.classList.toggle('trainingQuest',built);
  if(granaryTutorial==='barrack'){
    objective.textContent='Build a barrack · 0 / 1';
    tip.textContent='Select a free villager and drag Barrack onto open ground. Then train two swordsmen.';
    return;
  }
  const count=Math.min(2,Math.max(soldiers.filter(u=>!u.archer&&!u.horseman).length,granaryTutorial==='oneTrained'?1:0));
  if(count===1)granaryTutorial='oneTrained';
  objective.textContent='Train swordsmen · '+count+' / 2';
  if(count<2){
    tip.textContent=built?'Select the barrack and click Train Swordsman. Each costs 25 Food and 10 Gold. Trade at the Marketplace for more gold.':'Build a replacement barrack to continue training.';
    return;
  }
  completeMission();
  main.classList.remove('trainingQuest','barrackQuest');
  tip.remove();
  startGranaryTutorial();
  return true;
}

function finishTowerQuest(){
  if(scouting||granaryTutorial!=='watchtower'||!placed.some(site=>site.kind===2&&!site.builder))return false;
  completeMission();
  const story=document.querySelector('#story');
  story.querySelector('#objective').textContent='Watchtower complete · 1 / 1';
  story.querySelector('#granaryTip')?.remove();
  story.parentElement.classList.remove('towerQuest');
  saveGame();
  startGranaryTutorial();
  return true;
}

function finishGranaryTutorial(){
  if(scouting)return false;
  const story=document.querySelector('#story');
  const objective=story.querySelector('#objective');
  if(granaryTutorial==='build'&&placed.some(site=>site.kind===1&&!site.builder)){
    completeMission();
    story.querySelector('#granaryTip')?.remove();
    objective.textContent='Granary complete · 1 / 1';
    saveGame();
    startGranaryTutorial();
    return true;
  }
  const hasWorker=kind=>villagers.some(v=>v.work?.camp.kind===kind&&v.work.state!=='Workplace unreachable');
  if(granaryTutorial==='assign'){
    const tip=story.querySelector('#granaryTip');
    if(tip)tip.textContent=placed.some(site=>site.kind===1&&!site.builder)
      ?'Select the granary, then click Assign beside an empty worker slot.'
      :'Finish a replacement granary, then select it and click Assign.';
  }
  const workplace=tutorialWorkplace();
  if(workplace!==1){
    const quarry=workplace===4;
    const resource=quarry?'stone':'wood';
    const label=buildings[workplace].name;
    const name=label.toLowerCase();
    const built=placed.some(site=>site.kind===workplace&&!site.builder);
    const advanced=built&&granaryTutorial===resource;
    if(advanced)granaryTutorial=resource+'Assign';
    const main=story.parentElement;
    main.classList.toggle('woodQuest',!built&&!quarry);
    main.classList.toggle('stoneQuest',!built&&quarry);
    main.classList.toggle('assignQuest',built);
    const tip=story.querySelector('#granaryTip');
    if(!built||!hasWorker(workplace)){
      const assigning=granaryTutorial===resource+'Assign';
      objective.textContent=assigning?'Assign a '+name+' worker · 1 / 2':'Build a '+name+' · 0 / 2';
      if(tip){
        const location=quarry?'a stone deposit':'trees';
        tip.textContent=built?'Select the '+name+' and click Assign beside an empty worker slot.':
          assigning?'Finish a replacement '+name+', then select it and click Assign.':
          'Select a villager and drag '+label+' near '+location+'. Then assign a worker.';
      }
      if(advanced)saveGame();
      return advanced;
    }
    completeMission();
    tip?.remove();
    objective.textContent=label+' staffed · 2 / 2';
    main.classList.remove('assignQuest');
    saveGame();
    startGranaryTutorial();
    return true;
  }
  if(granaryTutorial!=='assign'||!hasWorker(1))return false;
  completeMission();
  story.querySelector('#granaryTip')?.remove();
  objective.textContent='Granary worker assigned · 1 / 1';
  story.parentElement.classList.remove('assignQuest');
  saveGame();
  startGranaryTutorial();
  return true;
}

// Part X. Visitors never enter the village population or its worker lists.
let raid=null,savedRaid=null;
let fallenPalace=null, palaceRepair=null;
const repairButton=document.querySelector('#repairPalace');
function palaceDefeat(palace){
  if(palace.health>0)return raidBriefing(true);
  if(fallenPalace)return;
  fallenPalace=palace;
  const story=document.querySelector('#story');
  story.parentElement.classList.add('palaceDown');
  choose(null);
  selectVillager(null);
  selectBuilding(palace);
  focus.set(palace.x,0,palace.z);
  dirty=true;
  const hidden=story.hidden,originalClass=story.className;
  if(hidden)story.classList.add('tutorial');
  story.hidden=false;
  story.querySelector('.raidVictory strong').textContent='Defeated';
  story.querySelector('.raidVictory span').textContent='Royal Palace fallen · Village work halted';
  story.classList.add('defeated','victorious');
  setTimeout(()=>{
    story.classList.remove('defeated','victorious');
    story.querySelector('.raidVictory strong').textContent='Victory';
    story.querySelector('.raidVictory span').textContent='Royal Palace defended';
    story.hidden=hidden;
    if(hidden)story.className=originalClass;
  },4000);
  if(raid)story.querySelector('#objective').textContent='Select the Royal Palace to repair it';
  saveGame();
}
repairButton.onclick=()=>{
  if(!fallenPalace||palaceRepair)return;
  const distance=u=>Math.hypot(u.position.x-fallenPalace.x,u.position.z-fallenPalace.z);
  for(const u of [...villagers].sort((a,b)=>distance(a)-distance(b))){
    const route=findRoute(u,null,fallenPalace);
    if(!route)continue;
    const {x,z}=u.position;
    // Routes are stacks. Retrace the detour before continuing the suspended job.
    palaceRepair={index:villagers.indexOf(u),route,elapsed:0,
      back:[{x,z},...route.slice(1).reverse()]};
    saveGame();
    return;
  }
  // A ring of buildings can isolate the entrance. Dispatch a villager inside
  // the perimeter and return them to their original position after repair.
  const u=villagers[0];
  const {x,z}=u.position;
  u.position.set(fallenPalace.x,0,fallenPalace.z+fallenPalace.d+.5);
  palaceRepair={index:0,route:[],elapsed:0,returnSpot:{x,z}};
  saveGame();
};
function repairStatus(){
  if(!palaceRepair)return 'Village work suspended';
  return 'Villager '+(palaceRepair.index+1)+(palaceRepair.route.length?
    ' · Going to palace':' · Repairing · '+Math.ceil(30-palaceRepair.elapsed)+'s');
}
function advanceRepair(dt){
  if(!palaceRepair)return;
  const u=villagers[palaceRepair.index];
  if(palaceRepair.route.length){
    const paused=u.route;
    u.route=palaceRepair.route;
    advanceVillagers(dt,[u]);
    u.route=paused;
  }else{
    u.desiredYaw=Math.atan2(fallenPalace.x-u.position.x,fallenPalace.z-u.position.z);
    palaceRepair.elapsed+=dt;
  }
  if(raid)raid.story.querySelector('#objective').textContent=repairStatus();
  if(palaceRepair.elapsed<30)return;
  if(palaceRepair.returnSpot)u.position.set(palaceRepair.returnSpot.x,0,palaceRepair.returnSpot.z);
  else if(u.job||u.work||u.route.length)u.route.push(...palaceRepair.back);
  fallenPalace.health=buildingHealth(fallenPalace);
  fallenPalace=palaceRepair=null;
  document.querySelector('main').classList.remove('palaceDown');
  selectVillager(null);
  saveGame();
  if(raid)raidBriefing(true);
}
const southSwordsmen=20,southRangers=5;
const southArmySize=southSwordsmen+southRangers;
function raidInCombat(){
  return granaryTutorial==='raid'||granaryTutorial==='southBattle';
}
function startSouthBattle(stage){
  const story=document.querySelector('#story'),main=story.parentElement;
  const palace=placed.find(b=>b.kind===palaceKind);
  const approach=raidApproach(hireSpot(palace)||palace,palace);
  const route=approach.route.filter(p=>!wallAt(p.x,p.z));
  if(!route.length)route.push(approach.entry);
  // The approach starts at the far end of the path. Keep archers behind the infantry.
  const entries=Array.from({length:southArmySize},(_,i)=>({
    ...route[Math.floor(i*(route.length-1)*.48/(southArmySize-1))],
    archer:i<southRangers
  }));
  raid={story,main,palace,entries,south:true,foes:[],shots:[],cooldowns:new Map(),zoom:span};
  main.classList.add('raiding');
  story.getAnimations().forEach(a=>a.cancel());
  story.className='tutorial';
  story.hidden=false;
  chapterSpeech.hidden=true;
  story.querySelector('.chapterLabel').textContent='Chapter 2 · Return of a True King';
  story.querySelector('#missionTitle').textContent='Battle of South';
  story.querySelector('#objective').textContent='Defend the Royal Palace';
  if(stage==='southBattle')return launchRaid(savedRaid);
  if(stage==='southLost')return palaceDefeat(palace);
  southDialogue(stage==='southSurrender');
}
function southDialogue(surrender){
  const {main,story}=raid;
  const lines=surrender?[
    ['Miththa','මහානාග යුවරජුනි, මා හට සමාවන්න. මාගේ අහංකාරය නිසා රුහුණේ ජනතාවට බොහෝ දුක් විඳින්නට සිදු වුණා. මම පරාජය පිළිගන්නවා. අදින් පසු යළි කිසිදා මාගමට එරෙහිව අවි නොඔසවන බවට ඔබතුමා ඉදිරියේ දිවුරනවා.']
  ]:[
    ['Miththa','මාගමට පැමිණ නගරය මෙහෙයවන්නට නුඹ කවුරුන්ද? මෙහි අයිතිය ඇත්තේ මා හටයි. මම මිත්ත මහ රජුයි! රුහුණ මාගේ භූමියයි. මෙහි පැවතිය හැක්කේ මාගේ අණ පමණයි!'],
    ['Prince MahaNaga','රුහුණේ ජනතාව පීඩාවට පත් කරන්නට නුඹට ඇති අයිතිය කුමක්ද? මම මහානාග. රුහුණත් රජරටත් මා කවුරුන්දැයි නොබෝ දිනකින් දැනගනීවි.'],
    ['Miththa','මොනවා! දෙවනපෑතිස් මහ රජුගේ සොයුරු මහානාග නුඹද? කම් නැත. අපි අද මේකේ ඉවරයක් කරගමු. සෙබළුනි! මුළු මාගම දේශයම ගිනිබත් කර දමනු!']
  ];
  keys.clear();
  edgePointer=null;
  main.classList.add('briefing');
  story.classList.add('talking');
  chapterSpeech.hidden=false;
  const next=chapterSpeech.querySelector('button');
  next.disabled=false;
  function speak(){
    showChapterLine(...lines.shift());
    next.textContent=surrender||lines.length?'Continue':'Defend the Royal Palace';
    next.focus();
  }
  next.onclick=()=>{
    if(lines.length)return speak();
    next.onclick=null;
    chapterSpeech.hidden=true;
    main.classList.remove('briefing');
    story.classList.remove('talking');
    if(surrender)finishRaidVictory();
    else launchRaid();
  };
  speak();
}
function raidSnapshot(){
  if(!raidInCombat())return null;
  if(!raid)return savedRaid;
  return raid.foes.map(({position,hp,archer})=>({x:position.x,z:position.z,hp,archer:!!archer}));
}
function raidApproach(start,palace){
  // Use one reachable approach for all three arrivals, even after palace relocation.
  const distance=(x,z)=>Math.hypot(x-palace.x,z-palace.z);
  // An enclosed palace still needs an approach from outside the defenses.
  const origin={position:start,raidVisitor:true,planBreach:true};
  const route=findRoute(origin,null,null,(x,z)=>distance(x,z)>=120&&Math.abs(x)<=48&&Math.abs(z)<=120)
    ||findRoute(origin,null,null,(x,z)=>distance(x,z)>=60)||[start];
  const atDistance=d=>route.findLast(p=>distance(p.x,p.z)>=d)||route[0];
  return {route,messenger:atDistance(20*5),entry:atDistance(20*6),second:atDistance(17*6)};
}
function scheduleRaid(){
  setTimeout(function begin(){
    if(raid||!missionActive(granaryTutorial)||!['towerBuilt','raid','raidLost'].includes(granaryTutorial))return;
    if(document.querySelector('#journey').open||document.querySelector('#rankBoard').open||document.querySelector('#raidHistory').open||scouting||drag||placement||kind!==null||!graphicsPanel.hidden||!document.querySelector('#accountPanel').hidden)
      return setTimeout(begin,500);
    const story=document.querySelector('#story'),main=story.parentElement;
    const palace=placed.find(b=>b.kind===palaceKind);
    const start=hireSpot(palace)||palace;
    const {messenger,entry,second}=raidApproach(start,palace);
    raid={story,main,palace,entry,second,foes:[],shots:[],cooldowns:new Map(),zoom:span};
    main.classList.add('granaryQuest','raiding');
    story.getAnimations().forEach(a=>a.cancel());
    story.className='tutorial';
    story.hidden=false;
    chapterSpeech.hidden=true;
    story.querySelector('.chapterLabel').textContent='Tutorial  •  Part X';
    story.querySelector('#missionTitle').textContent='Defend the Royal Palace';
    if(granaryTutorial==='raid')return launchRaid(savedRaid);
    if(granaryTutorial==='raidLost')return palaceDefeat(palace);
    story.querySelector('#objective').textContent='A messenger approaches';
    main.classList.add('raidWarning');
    keys.clear();
    edgePointer=null;
    const runner=raid.runner=spawnVillager(messenger.x,messenger.z);
    runner.raidVisitor=true;
    runner.messenger=true;
    runner.route=findRoute(runner,null,palace)||[];
    runner.label=document.createElement('div');
    runner.label.className='raidBubble';
    runner.label.textContent='Enemies are coming!';
    story.append(runner.label);
    raid.time=0;
  },granaryTutorial==='towerBuilt'?1500:0);
}
function raidBriefing(lost){
  const {story,main}=raid;
  main.classList.remove('raidWarning');
  main.classList.add('briefing');
  story.classList.add('talking');
  keys.clear();
  edgePointer=null;
  chapterSpeech.hidden=false;
  const next=chapterSpeech.querySelector('button');
  const lines=lost?['කුමරුනි, රජ මාලිගය සතුරන් අතට පත් වුණා. අපේ සෙබළුන් මුර කුලුන අසල රඳවාගෙන යළි උත්සාහ කරමු.']:[
    'කුමරුනි, සතුරු සෙබළුන් දෙදෙනෙක් රජ මාලිගයට පහර දෙන්න එනවා! අපේ කඩු සෙබළුන් භාවිතා කර ඔවුන්ට පහර දෙන්න.',
    'සතුරන් අපේ සෙබළුන් පසුපස එන විට ඔවුන් මුර කුලුන අසලට කැඳවාගෙන එන්න. එවිට කුලුනේ දුනුවායනුත් ඔවුන්ට පහර දේවි. රජ මාලිගය රැකගත යුතුමයි!'
  ];
  function speak(){
    showChapterLine('General Sumitta',lines.shift());
    if(!lost)playPartTwoVoice('General Sumitta',20-lines.length);
    next.disabled=false;
    next.textContent=lost?'Retry defense':lines.length?'Continue':'Defend Magama';
    next.focus();
  }
  next.onclick=()=>{
    if(lines.length)return speak();
    next.onclick=null;
    chapterSpeech.hidden=true;
    main.classList.remove('briefing');
    story.classList.remove('talking');
    partTwoVoice.pause();
    launchRaid();
  };
  speak();
}
function launchRaid(saved){
  const {entry,second,foes,story,palace}=raid;
  granaryTutorial=raid.south?'southBattle':'raid';
  for(const p of saved?.length?saved:(raid.entries??[entry,second])){
    const foe=spawnForestEnemy(p.x,p.z,!!p.archer);
    foe.raidVisitor=true;
    foe.hp=p.hp??120;
    foe.ring.material.color.setHex(0xff3020);
    foe.ring.visible=true;
    foes.push(foe);
  }
  focus.set(T.MathUtils.clamp(palace.x,-47,47),0,T.MathUtils.clamp(palace.z,-47,47));
  span=Math.max(36,raid.zoom);
  raid.indicator=document.createElement('div');
  raid.indicator.className='raidDirection';
  story.append(raid.indicator);
  const sheet=document.createElement('canvas');
  sheet.className='raidHealth';
  sheet.setAttribute('aria-hidden','true');
  story.prepend(sheet);
  raid.bars=sheet.getContext('2d');
  raid.barRects=[];
  dirty=true;
  saveGame();
}
const defenderHealth=120;
function hitDefender(unit,damage){
  if(unit.hp===0)return;
  unit.hp=Math.max(0,unit.hp-damage);
  if(unit.hp>0){
    unit.stagger=.35;
    return;
  }
  unit.visible=unit.marker.visible=unit.ring.visible=false;
  unit.raidTarget=unit.pursuing=null;
  assignRoute(unit,[]);
  if(selection.includes(unit))selectGroup(selection.filter(other=>other!==unit));
}
function projectRaidLabels(){
  if(!raid)return;
  const ctx=raid.bars;
  const draw=ctx&&!ctx.canvas.hidden&&healthBarsOption.checked;
  if(draw){
    const sheet=ctx.canvas;
    if(sheet.width!==innerWidth||sheet.height!==innerHeight){
      sheet.width=innerWidth;
      sheet.height=innerHeight;
    }
    const rects=raid.barRects;
    for(let i=0;i<rects.length;i+=2)ctx.clearRect(rects[i],rects[i+1],42,6);
    rects.length=0;
  }
  const p=new T.Vector3();
  function project(u,enemy){
    p.copy(u.position);
    p.y+=u.horseman?4.2:3;
    p.project(camera);
    if(u===raid.foes[0]){
      const scale=Math.max(Math.abs(p.x)/.82,Math.abs(p.y)/.72);
      const marker=raid.indicator;
      marker.hidden=scale<=1;
      if(scale>1){
        marker.style.left=(1+p.x/scale)*50+'%';
        marker.style.top=(1-p.y/scale)*50+'%';
        marker.textContent=(p.y>0?'▲':'▼')+' Raiders · '+Math.round(raidDistance(u,raid.palace))+' m';
      }
    }
    if(u===raid.runner){
      u.label.style.left=(1+p.x)*50+'%';
      u.label.style.top=(1-p.y)*50+'%';
      return;
    }
    if(!draw||u.hp<=0)return;
    drawBar(u.hp/(enemy?120:defenderHealth),enemy);
  }
  function drawBar(fraction,enemy){
    const x=Math.round((1+p.x)*innerWidth/2)-21;
    const y=Math.round((1-p.y)*innerHeight/2)-6;
    if(x<=-42||x>=innerWidth||y<=-6||y>=innerHeight)return;
    raid.barRects.push(x,y);
    ctx.fillStyle='#18190fd9';
    ctx.fillRect(x,y,42,6);
    ctx.fillStyle=enemy?'#ef4937':'#8dda49';
    ctx.fillRect(x+1,y+1,Math.max(1,Math.round(40*fraction)),4);
  }
  if(raid.runner)return project(raid.runner,false);
  if(draw)for(const foe of raid.foes)project(foe,true);
  else if(raid.foes[0])project(raid.foes[0],true);
  if(draw)for(const unit of soldiers)if(unit.hp>0&&unit.hp<defenderHealth)project(unit,false);
  if(draw)for(const w of walls.values()){
    const max=w.type==='Tower'?900:600;
    const built=w.pending?1+Math.floor((max-1)*(w.progress||0)):max;
    if(w.hp<=0||w.hp>=built)continue;
    p.set(w.x,w.type==='Tower'?6.2:wallHeight+1.8,w.z).project(camera);
    drawBar(w.hp/max,false);
  }
}
function removeVisitor(u){
  scene.remove(u,u.marker);
  u.label?.remove();
  u.traverse(m=>m.skeleton?.dispose());
  for(const m of [u.marker,u.ring]){
    m.geometry.dispose();
    m.material.dispose();
  }
}
function raidTargetAt(e){
  if(!raid||!raidInCombat()||!selection.some(u=>u.soldier))return null;
  return enemyUnderPointer(e,raid.foes,camera,innerHeight/span);
}
function raidOrder(e){
  if(!raid||!raidInCombat())return false;
  const target=raidTargetAt(e);
  let ordered=false;
  for(const u of selection.filter(u=>u.soldier)){
    u.pursuing=null;
    u.raidTarget=target;
    u.repath=0;
    if(target){
      if(!u.route.some(p=>p.y>0))assignRoute(u,[]);
      ordered=true;
    }
  }
  return ordered;
}
function raidDistance(u,v){
  const p=u.position,q=v.position||v;
  return Math.hypot(p.x-q.x,p.z-q.z);
}
function separateRaidFighters(foes,dt){
  // Give stationary fighters priority while others approach their slots.
  const fighters=[...foes,...soldiers.filter(u=>u.hp>0)];
  for(let i=0;i<fighters.length;i++)for(let j=i+1;j<fighters.length;j++){
    const a=fighters[i],b=fighters[j];
    if(!!a.forestEnemy!==!!b.forestEnemy)continue;
    // Siege positions already have spacing. Avoid pushing fighters off their final step.
    if(a.breachSpot&&b.breachSpot)continue;
    if(a.position.y>0||b.position.y>0)continue;
    if(!a.pursuing&&!b.pursuing)continue;
    const dx=b.position.x-a.position.x,dz=b.position.z-a.position.z;
    if(dx*dx+dz*dz>=1.25*1.25)continue;
    const delta=b.position.clone().sub(a.position);
    const d=delta.length();
    if(d<.001)delta.set(1,0,0);
    else delta.divideScalar(d);
    const share=a.breachSpot?0:b.breachSpot?1:!!a.route.length===!!b.route.length ? .5 : Number(!!a.route.length);
    const push=Math.min(1.25-d,dt*2.8);
    a.position.addScaledVector(delta,-push*share);
    b.position.addScaledVector(delta,push*(1-share));
  }
}
function raidPath(u,target,palace,inReach,free,grids){
  const q=target.position||target;
  const attack=(x,z)=>inReach(x,z)&&free(x,z);
  // Skip exhaustive searches when every melee slot is occupied or impassable.
  if(!palace&&!u.archer)attack.bounds={x:q.x,z:q.z,r:1.8};
  const wait=(x,z)=>(x-q.x)**2+(z-q.z)**2<=3.4**2&&free(x,z);
  if(!palace&&Math.hypot(u.position.x-q.x,u.position.z-q.z)<=12){
    // Try a real attack slot first. Keep the nearest waiting spot in the same pass.
    const local=findRoute(u,null,null,attack,null,grids,{radius:15,wait});
    if(local&&inReach(local[0].x,local[0].z))return local;
    // A waiting spot may be on the wrong side of a wall or a long obstacle.
    if(local&&u.pursuing===target&&u.wideSearchDelay>0)return local;
    if(local&&!u.archer&&attack.noSlot)return local;
    // Repeat expensive detours less often when the surrounding area is packed.
    if(u.pursuing===target&&u.wideSearchDelay>0)return [];
    u.wideSearchDelay=1;
  }
  if(u.forestEnemy&&walls.size){
    // Trace the direct approach, then reserve an attack position on the near side.
    const origin={position:u.position,raidVisitor:u.raidVisitor,planBreach:true,actor:u};
    const path=findRoute(origin,null,palace?target:null,attack,null,grids);
    if(path)for(let i=path.length-1;i>=0;i--){
      const p=path[i],prev=path[i+1]||u.position;
      const wall=wallAt(p.x,p.z)||wallAt(prev.x,p.z)||wallAt(p.x,prev.z);
      if(wall)return breachRoute(u,wall,prev);
    }
    if(path)return path;
  }
  return findRoute(u,null,palace?target:null,attack,null,grids)
    ||findRoute(u,null,null,wait,null,grids);
}
function raidMelee(u,target,dt,grids){
  const p=u.position,q=target.position||target;
  const palace=target===raid.palace;
  const inReach=(x,z)=>palace&&u.archer?
    Math.hypot(Math.max(0,Math.abs(x-q.x)-target.w),Math.max(0,Math.abs(z-q.z)-target.d))<=10:palace?
    Math.abs(x-q.x)<=(target.core??target.w)+1.5&&Math.abs(z-q.z)<=(target.core??target.d)+1.5:
    (x-q.x)**2+(z-q.z)**2<=(u.archer?100:1.8**2);
  const allies=raid.foes.includes(u)?raid.foes:soldiers;
  const free=(x,z)=>!allies.some(other=>{
    if(other===u||other.hp===0)return false;
    const spot=other.route[0]||other.position;
    return (spot.x-x)**2+(spot.z-z)**2<1.32**2;
  });
  // Separation resolves overlaps. A soldier already in striking range need
  // not abandon that position to compete for another reserved slot.
  const close=inReach(p.x,p.z);
  u.repath=(u.repath||0)-dt;
  if(u.wideSearchDelay>0)u.wideSearchDelay-=dt;
  if(!close){
    if(u.pursuing!==target||(u.repath<=0&&(!palace||!u.route.length||u.detourDelay>0))){
      const slot=u.route[0];
      if(u.pursuing===target&&slot&&!u.detourDelay&&inReach(slot.x,slot.z)&&free(slot.x,slot.z)){
        u.repath=.25;
        return;
      }
      // Refresh the request without losing its place in the queue.
      raid.routeRequests.set(u,{target,palace,inReach,free,grids});
    }
    return;
  }
  u.pursuing=target;
  if(u.route.length)assignRoute(u,[]);
  u.desiredYaw=Math.atan2(q.x-p.x,q.z-p.z);
  if(raid.cooldowns.has(u))return;
  raid.cooldowns.set(u,1.2);
  u.attack='attack1';
  if(u.archer){
    shootRaidArrow(p.x,u.horseman?2.9:1.6,p.z,target,17);
    return;
  }
  if(palace)target.health=Math.max(0,target.health-65);
  else if(raid.foes.includes(target))target.hp-=20;
  else hitDefender(target,20);
}
function shootRaidArrow(x,y,z,target,damage){
  const arrow=new T.Mesh(new T.ConeGeometry(.085,1.2,5),new T.MeshBasicMaterial({color:0xffda64}));
  arrow.position.set(x,y,z);
  scene.add(arrow);
  raid.shots.push({arrow,target,damage});
}
function advanceArchers(dt){
  for(const tower of placed){
    if(tower.kind===ballistaKind){advanceBallista(tower,raid,raid.foes,dt);continue;}
    if(tower.kind!==2||tower.builder||raid.cooldowns.has(tower))continue;
    const target=raid.foes.find(f=>f.hp>0&&raidDistance(f,tower)<=(tower.level===2?18:14));
    if(!target)continue;
    shootRaidArrow(tower.x,5,tower.z,target,tower.level===2?20:14);
    raid.cooldowns.set(tower,1.35);
  }
  raid.shots=raid.shots.filter(({arrow,target,damage})=>{
    const palace=target===raid.palace;
    const dir=(palace?new T.Vector3(target.x,2,target.z):target.position.clone()).sub(arrow.position);
    if(!palace)dir.y+=1;
    if(dir.length()<=dt*24||target.hp<=0){
      if(palace)target.health=Math.max(0,target.health-damage);
      else if(target.forestEnemy)target.hp-=damage;
      else hitDefender(target,target.position.y>0?Math.ceil(damage*.6):damage);
      scene.remove(arrow);
      arrow.geometry.dispose();
      arrow.material.dispose();
      return false;
    }
    dir.normalize();
    arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir);
    arrow.position.addScaledVector(dir,24*dt);
    return true;
  });
}
function processRaidRoutes(grids){
  const requests=raid.routeRequests;
  const deadline=performance.now()+2;
  let processed=0;
  for(const [u,request] of requests){
    const {target,palace,inReach,free}=request;
    // Orders, deaths and units already in range invalidate older requests.
    if(request.grids!==grids||u.hp<=0||(!palace&&target.hp<=0)){
      requests.delete(u);
      continue;
    }
    if(processed&&(processed>=6||performance.now()>=deadline))continue;
    requests.delete(u);
    processed++;
    const path=raidPath(u,target,palace,inReach,free,grids)||
      (u.forestEnemy&&walls.size?breachRoute(u):null);
    commitCombatRoute(u,target,path,palace ? .6 : .25);
  }
}
function advanceRaid(dt){
  if(!raid)return;
  const {runner,story,main,foes,palace,cooldowns}=raid;
  const objective=story.querySelector('#objective');
  if(runner){
    raid.time+=dt;
    advanceVillagers(dt,[runner]);
    animateUnit(runner,dt);
    const blend=1-Math.exp(-6*dt);
    focus.lerp(runner.position,blend);
    span+=(17-span)*blend;
    dirty=true;
    if(!runner.route.length&&raid.time>2){
      removeVisitor(runner);
      raid.runner=null;
      raidBriefing(false);
    }
    return;
  }
  if(!raidInCombat())return;
  raid.routeRequests??=new Map();
  const grids=new Map();
  for(const [u,time] of cooldowns){
    if(time<=dt)cooldowns.delete(u);
    else cooldowns.set(u,time-dt);
  }
  for(const u of soldiers){
    if(u.hp===0)continue;
    u.hp??=defenderHealth;
    if(u.stagger>0){u.stagger-=dt;continue;}
    if(u.archer&&(u.position.y>0||u.route.some(p=>p.y>0))){
      defendFromWall(u,foes);
      continue;
    }
    if(u.raidTarget&&!foes.includes(u.raidTarget)){u.raidTarget=null;assignRoute(u,[]);}
    if(!u.raidTarget&&!u.pursuing&&u.route.length)continue;
    let target=u.raidTarget;
    if(!target){
      const current=u.pursuing;
      let best=combatResponseRange;
      if(current?.hp>0&&foes.includes(current)&&raidDistance(u,current)<=best){
        target=current;
        best=raidDistance(u,current)-1.5;
      }
      for(const foe of foes){
        if(foe.hp<=0)continue;
        const distance=raidDistance(u,foe);
        if(distance<=best){best=distance;target=foe;}
      }
    }
    if(target)raidMelee(u,target,dt,grids);
  }
  advanceArchers(dt);
  for(const f of [...foes]){
    if(f.hp<=0){
      fallForestEnemy(f,removeVisitor);
      foes.splice(foes.indexOf(f),1);
      for(const unit of soldiers){
        if(unit.raidTarget===f||unit.pursuing===f){
          unit.raidTarget=unit.pursuing=null;
          assignRoute(unit,[]);
        }
      }
      if(foes.length)saveGame();
      continue;
    }
    if(siegeTick(f))continue;
    if(!f.chase||f.chase.hp===0||(!f.archer&&f.chase.position.y>0)||raidDistance(f,f.chase)>10)
      f.chase=soldiers.find(s=>s.hp>0&&(f.archer||s.position.y===0)&&raidDistance(f,s)<(f.archer?10:6));
    raidMelee(f,f.chase||palace,dt,grids);
  }
  processRaidRoutes(grids);
  advanceVillagers(dt*.64,foes);
  separateRaidFighters(foes,dt);
  for(const f of foes)animateUnit(f,dt);
  const total=raid.waveSize??(raid.south?southArmySize:2);
  const status=(raid.south?'Defend the Royal Palace · '+palace.health+' HP · Enemies defeated ':'Raiders defeated · ')+
    (total-foes.length)+' / '+total+(raid.south?'':' · Palace '+palace.health+' HP');
  if(objective.textContent!==status)objective.textContent=status;
  if(foes.length&&palace.health>0)return;
  for(const f of foes)removeVisitor(f);
  foes.length=0;
  for(const {arrow} of raid.shots){
    scene.remove(arrow);
    arrow.geometry.dispose();
    arrow.material.dispose();
  }
  raid.shots.length=0;
  for(const tower of raid.ballistas?.keys()||[]){
    const bolt=tower.model.getObjectByName('LoadedBolt');
    bolt.visible=true;
    bolt.position.z=6;
  }
  raid.indicator.remove();
  raid.bars.canvas.remove();
  raid.bars=null;
  cooldowns.clear();
  for(const u of soldiers){
    u.visible=true;
    delete u.hp;
    u.raidTarget=u.pursuing=null;
    u.stagger=0;
  }
  const defeated=palace.health<=0;
  if(raid.onWaveEnd)return raid.onWaveEnd(defeated);
  if(raidReplayActive?.id==='battleSouth'){
    palace.health=buildingHealth(palace);
    if(defeated){
      granaryTutorial='southLost';
      const subtitle=story.querySelector('.raidVictory span');
      const heading=story.querySelector('.raidVictory strong');
      heading.textContent='Defeated';
      subtitle.textContent='Replay · Royal Palace restored to full health';
      story.classList.add('defeated','victorious');
      return setTimeout(()=>{
        story.classList.remove('defeated','victorious');
        heading.textContent='Victory';
        subtitle.textContent='Royal Palace defended';
        raidBriefing(true);
      },4000);
    }
  }
  if(defeated){
    granaryTutorial=raid.south?'southLost':'raidLost';
    return palaceDefeat(palace);
  }
  if(raid.south){
    granaryTutorial='southSurrender';
    saveGame();
    setTimeout(()=>southDialogue(true),3000);
    return;
  }
  finishRaidVictory();
}
function finishRaidVictory(){
  const {story,main}=raid;
  clearTimeout(tutorialTimer);
  completeMission();
  story.classList.add('victorious');
  main.classList.remove('raiding');
  raid=savedRaid=null;
  saveGame();
  if(!raidReplayActive&&granaryTutorial==='growthIntro')startGranaryTutorial();
  setTimeout(()=>{
    story.hidden=true;
    story.classList.remove('victorious');
    if(main.classList.contains('raidReplay'))return location.reload();
    main.classList.remove('granaryQuest');
  },4000);
}
