let granaryTutorial='intro';
let marketLessonDone=false,armyResume=null;

function restoreMarketLesson(data){
  const armyStages=['barrack','train','oneTrained','armyReady'];
  marketLessonDone=data?.marketLessonDone===true||granaryTutorial==='traded';
  armyResume=null;
  if(marketLessonDone)return;
  // Older saves could reach the army chapter before trade was introduced.
  if(armyStages.includes(granaryTutorial)){
    armyResume=granaryTutorial;
    granaryTutorial='housed';
  }else if(armyStages.includes(data?.armyResume)){
    armyResume=data.armyResume;
  }
}

function tutorialWorkplace(){
  if(['stone','stoneAssign'].includes(granaryTutorial))return 4;
  if(['wood','woodAssign'].includes(granaryTutorial))return 3;
  return 1;
}

function startGranaryTutorial(){
  if(granaryTutorial==='armyReady')return;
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
    if(scouting||placement||drag||kind!==null||!graphicsPanel.hidden||!document.querySelector('#accountPanel').hidden){
      setTimeout(begin,500);
      return;
    }
    // Release the prologue's final fade before reusing the chapter overlay.
    story.getAnimations().forEach(animation=>animation.cancel());
    story.className='tutorial';
    story.hidden=false;
    chapterSpeech.hidden=true;
    if(['market','tradeOrder','barrack','train','oneTrained','house','build','assign','wood','woodAssign','stone','stoneAssign','hire'].includes(granaryTutorial))return showQuest();
    keys.clear();
    edgePointer=null;
    main.classList.add('briefing');
    story.classList.add('talking');
    next.disabled=false;
    chapterSpeech.hidden=false;
    const lines=commerce?[
      'මහානාග කුමරුනි, ගම්වැසියන් බඳවා ගැනීමටත් සෙබළුන් පුහුණු කිරීමටත් රන් කාසි අවශ්‍යයි. අපේ අතිරික්ත අස්වැන්නත් අමුද්‍රව්‍යත් වෙළෙඳුන්ට විකුණා රාජ භාණ්ඩාගාරයට ආදායමක් ලබාගන්න පුළුවන්.',
      'අපි මාගම වෙළෙඳපොළක් ඉදි කරමු. වෙළෙඳ කරත්තය එහි පැමිණෙන සෑම වාරයකම අලුත් ඇණවුමක් ලැබෙනවා. වෙළෙඳපොළ තෝරා බැලුවොත් අවශ්‍ය භාණ්ඩ ප්‍රමාණයත් ඒ වෙනුවෙන් ලැබෙන රන් කාසි ගණනත් දැකගන්න පුළුවන්.',
      'ඇණවුමක් ඉටු කරන්න ලැබෙන්නේ මිනිත්තු දෙක තුනක් පමණයි. කාලය අවසන් වීමට පෙර “Send” බොත්තම ඔබා භාණ්ඩ යවන්න. එවිට අපට රන් කාසි ලැබෙනවා. සෙබළුන් දෙදෙනකු පුහුණු කරන්න රන් කාසි විස්සක් වෙන් කර තබමු.'
    ]:defense?[
      'මහානාග කුමරුනි, මාගම යළි ගොඩනැඟෙන මේ මොහොතේ අපේ ගම්වැසියන් සතුරු ප්‍රහාරවලින් රැකගන්න අපට සේනාවක් අවශ්‍යයි.',
      'පළමුව සෙබළුන් පුහුණු කිරීමට හමුදා කඳවුරක් ඉදි කරමු. ඉන්පසු කඳවුර තෝරා “Train Swordsman” බොත්තම දෙවරක් ඔබා කඩු ශිල්පයට දක්ෂ සෙබළුන් දෙදෙනකු පුහුණු කරන්න.'
    ]:housing?[
      population()>=populationLimit()
        ?'මහානාග කුමරුනි, දැන් මාගම ජනගහනය අපට නවාතැන් සැපයිය හැකි උපරිම සීමාවට ළඟා වෙලා. තවත් පිරිසක් මෙහි පදිංචියට කැඳවන්න නම් අපි අලුත් නිවාස ඉදි කළ යුතුයි.'
        :'මහානාග කුමරුනි, මාගමට තවත් පිරිසක් පදිංචියට කැඳවන්න නම් අපි ඔවුන්ට නවාතැන් සපයන්න ඕනෑ.',
      'දැනට වැඩක් පැවරී නැති ගම්වැසියකු තෝරාගෙන නිවසක් ඉදි කිරීමට අණ දෙන්න. අපි ඉදි කරන සෑම නිවසකින්ම තවත් පස්දෙනකුට නවාතැන් ලැබෙනවා.'
    ]:hiring?[
      'මහානාග කුමරුනි, අපේ ගම්වැසියන් දැන් ධාන්‍යාගාරයේත් දැව කඳවුරේත් ගල් කොරියේත් වැඩ කරනවා. මාගම තවදුරටත් ගොඩනඟන්න අපට තවත් අත් උදව් අවශ්‍යයි.',
      'අපි තවත් ගම්වැසියන් දෙදෙනකු මාගමට කැඳවමු. රජ මාලිගය තෝරා “Hire Villager” බොත්තම ඔබන්න. එක් අයකු කැඳවීමට ආහාර ඒකක '+hireCost.Food+'ක් සහ රන් කාසි '+hireCost.Gold+'ක් වැය වෙනවා.'
    ]:stone?[
      'කුමරුනි, දැන් අපට දැව ලැබෙනවා. එහෙත් මාගම තවත් ගොඩනැගිලි ඉදි කරන්න නම් ඒවායේ අත්තිවාරම් සඳහා ගල් ද අවශ්‍යයි.',
      'ගල් නිධියක් අසල ගල් කොරියක් ඉදි කරමු. ඉන්පසු ගල් කොරිය තෝරා “Assign” බොත්තම ඔබා ගම්වැසියකු එහි සේවයට පත් කරන්න. ඔහු ගල් කඩා කොරියට ගෙන ඒවි.'
    ]:wood?[
      'කුමරුනි, දැන් අපේ ගම්වැසියන්ට ආහාර සැපයීමට කටයුතු යොදා අවසන්. මාගම තවත් නිවාස හා ගොඩනැගිලි ඉදි කිරීමට අපට දැව අවශ්‍යයි.',
      'වනාන්තරය අසල දැව කඳවුරක් ඉදි කරමු. ඉන්පසු කඳවුර තෝරා “Assign” බොත්තම ඔබා ගම්වැසියකු එහි සේවයට පත් කරන්න. ඔහු ගස් කපා දැව කඳවුරට ගෙන ඒවි.'
    ]:staffing?[
      'කුමරුනි, දැන් ධාන්‍යාගාරය සූදානම්. කුඹුරුවල අස්වැන්න නෙළා ධාන්‍යාගාරයට ගෙන එන්න අපි ගම්වැසියකු පත් කරමු.',
      'පළමුව ධාන්‍යාගාරය තෝරන්න. ඉන්පසු හිස් සේවක ස්ථානයක් අසල ඇති “Assign” බොත්තම ඔබන්න. එවිට වෙනත් කාර්යයක නිරත නොවන ගම්වැසියකු එහි සේවයට එක් වේවි.'
    ]:[
      'කුමරුනි, මාගම යළි ගොඩනැඟීමට නම් අපි මුලින්ම ජනතාවට ආහාර සපයන්න ඕනෑ. අස්වැන්න සුරක්ෂිතව තබාගන්න අපි ධාන්‍යාගාරයක් ඉදි කරමු.',
      'ගම්වැසියකු තෝරාගෙන ධාන්‍යාගාරය ඉදි කිරීමට අණ දෙන්න. එය ඉදි කළ පසු ඔහු ඒ අවට කුඹුරු අස්වද්දාවි.'
    ];
    let line=0;
    function speak(){
      showChapterLine(defense?'General Sumitta':commerce||housing||hiring?'Chief Abhaya':'Minister Tissa',lines[line]);
      next.textContent=line<lines.length-1?'Continue':commerce?'Open trade':defense?'Build a barrack':housing?'Build a house':hiring?'Hire villagers':stone?'Build a stone quarry':wood?'Build a lumber camp':staffing?'Assign a worker':'Build a granary';
      next.focus();
    }
    next.onclick=()=>{
      if(++line<lines.length)speak();
      else showQuest();
    };
    speak();
  }
  setTimeout(begin,granaryTutorial==='intro'?5000:['staffIntro','staffed','woodStaffed','stoneStaffed','recruited','housed','traded'].includes(granaryTutorial)?1500:0);
}

function updateHireQuest(){
  if(scouting||granaryTutorial!=='hire')return;
  const story=document.querySelector('#story');
  // Count villagers beyond the three founders, including hires in older saves.
  const count=Math.min(2,Math.max(0,villagers.length-3));
  story.querySelector('#objective').textContent='Hire two villagers · '+count+' / 2';
  if(count<2)return;
  granaryTutorial='recruited';
  story.querySelector('#granaryTip')?.remove();
  story.parentElement.classList.remove('hireQuest');
  startGranaryTutorial();
}

function updateHouseQuest(){
  if(scouting||granaryTutorial!=='house'||!placed.some(site=>site.kind===0&&!site.builder))return false;
  granaryTutorial='housed';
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
    marketLessonDone=true;
    granaryTutorial=armyResume||'traded';
    armyResume=null;
    objective.textContent='Trade complete · '+supplies.Gold+' Gold in treasury';
    tip?.remove();
    if(granaryTutorial==='armyReady'){
      setTimeout(()=>{
        story.hidden=true;
        main.classList.remove('granaryQuest');
      },4000);
      return;
    }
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
  const count=Math.min(2,Math.max(soldiers.length,granaryTutorial==='oneTrained'?1:0));
  if(count===1)granaryTutorial='oneTrained';
  objective.textContent='Train swordsmen · '+count+' / 2';
  if(count<2){
    tip.textContent=built?'Select the barrack and click Train Swordsman. Each costs 25 Food and 10 Gold. Trade at the Marketplace for more gold.':'Build a replacement barrack to continue training.';
    return;
  }
  granaryTutorial='armyReady';
  main.classList.remove('trainingQuest','barrackQuest');
  tip.remove();
  setTimeout(()=>{
    story.hidden=true;
    story.parentElement.classList.remove('granaryQuest');
  },4000);
  return true;
}

function finishGranaryTutorial(){
  if(scouting)return false;
  const story=document.querySelector('#story');
  const objective=story.querySelector('#objective');
  if(granaryTutorial==='build'&&placed.some(site=>site.kind===1&&!site.builder)){
    granaryTutorial='staffIntro';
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
    granaryTutorial=resource+'Staffed';
    tip?.remove();
    objective.textContent=label+' staffed · 2 / 2';
    main.classList.remove('assignQuest');
    saveGame();
    startGranaryTutorial();
    return true;
  }
  if(granaryTutorial!=='assign'||!hasWorker(1))return false;
  granaryTutorial='staffed';
  story.querySelector('#granaryTip')?.remove();
  objective.textContent='Granary worker assigned · 1 / 1';
  story.parentElement.classList.remove('assignQuest');
  saveGame();
  startGranaryTutorial();
  return true;
}
