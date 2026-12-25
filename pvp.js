// Scouting owns the disposable village. Invaders never join its saved army.
let siege=null;
const raidUI=id=>document.getElementById(id);
const siegePanel=raidUI('siegePanel'),siegeBars=raidUI('siegeBars');
const siegeResult=raidUI('siegeResult'),bridgeChoices=raidUI('bridgeChoices');
const siegeInk=siegeBars.getContext('2d');
function chooseLanding(index){
  if(!siege||siege.started)return;
  const b=siege.bridge=villageBridges[index];
  [...bridgeChoices.children].forEach((button,i)=>button.setAttribute('aria-pressed',i===index));
  span=33;
  move(b.x-focus.x-b.side*6,b.z-focus.z);
}
[...bridgeChoices.children].forEach((button,i)=>button.onclick=()=>chooseLanding(i));
raidUI('attackVillage').onclick=()=>{
  if(!scouting||siege||!homeVillage?.soldiers.length||nextBaseButton.disabled)return;
  siege={bridge:null,army:[],palace:placed.find(b=>b.kind===palaceKind),shots:[],
    name:raidUI('scoutOwner').textContent,token:scoutToken,id:crypto.randomUUID()};
  scoutBar.hidden=true;
  siegePanel.hidden=siegeBars.hidden=bridgeChoices.hidden=false;
  raidUI('siegeTitle').textContent='Raid · '+siege.name;
  raidUI('siegeGoal').textContent='Choose a bridge';
  raidUI('siegeHint').textContent=homeVillage.soldiers.length+' troops · Destroy the Royal Palace. Both villages keep their troops and buildings.';
  raidUI('deployArmy').textContent='Deploy army';
  raidUI('withdrawArmy').textContent='Cancel';
  chooseLanding(0);
};
function selectInvaders(list){
  selection=list;
  for(const u of siege.army){
    u.ring.visible=list.includes(u);
    u.marker.visible=u.ring.visible&&!!u.route.length&&!u.order;
  }
}
function stageInvaders(bridge,army){
  const grids=new Map(),reserved=new Set();
  for(const unit of army){
    unit.awaitingOrders=true;
    // Search from the bridge for reachable ground, without planning a breach.
    const path=findRoute(unit,null,null,(x,z)=>{
      const inland=bridge.start-bridge.side*x;
      return inland>=2&&inland<=14&&Math.abs(z-bridge.z)<=10&&
        !reserved.has(x+','+z)&&!touchesRiver(x,z,.45,.45);
    },null,grids);
    if(!path)continue;
    const spot=path[0];
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)
      reserved.add((spot.x+dx)+','+(spot.z+dz));
    assignRoute(unit,path);
  }
}
raidUI('deployArmy').onclick=()=>{
  if(!siege)return;
  if(siege.started)return selectInvaders(siege.army.filter(u=>u.hp));
  const b=siege.bridge;
  const rows=Math.ceil(homeVillage.soldiers.length/4);
  const spacing=Math.min(1.5,(b.finish+3-b.start)/Math.max(1,rows-1));
  for(const [i,role] of homeVillage.soldiers.entries()){
    const row=Math.floor(i/4);
    const u=spawnSoldier(b.side*(b.start+1+row*spacing),b.z+(i%4-1.5)*1.1,role);
    u.invader=true;
    u.rotation.y=-b.side*Math.PI/2;
    u.order=null;
    u.hp=u.maxHP=120;
    siege.army.push(u);
  }
  for(const u of soldiers){
    u.hp=u.maxHP=120;
    if(!wallAt(u.position.x,u.position.z))u.position.y=0;
    u.ring.material.color.setHex(0xf54b36);
    u.ring.visible=true;
  }
  for(const site of placed)site.hp=site.maxHP=buildingHealth(site);
  for(const wall of walls.values())wall.maxHP=wall.hp;
  siege.active=siege.started=true;
  stageInvaders(b,siege.army);
  selectInvaders(siege.army.slice());
  bridgeChoices.hidden=true;
  raidUI('deployArmy').textContent='Select army';
  raidUI('withdrawArmy').textContent='Retreat';
  raidUI('siegeHint').textContent='Troops will hold near the bridge · Right-click to move or attack';
  renderer.shadowMap.needsUpdate=dirty=true;
};
function selectSiege(e){
  const list=[];
  let best=Infinity;
  for(const u of siege.army){
    if(!u.hp)continue;
    const p=u.position.clone();
    p.y+=u.horseman?1.8:1;
    p.project(camera);
    const x=(1+p.x)*innerWidth/2,y=(1-p.y)*innerHeight/2;
    if(drag.moved){
      if((x-drag.start.clientX)*(x-e.clientX)<=0&&(y-drag.start.clientY)*(y-e.clientY)<=0)list.push(u);
    }else{
      const d=Math.hypot(x-e.clientX,y-e.clientY);
      if(d<best&&d<Math.max(14,innerHeight/span*1.3)){list[0]=u;best=d;}
    }
  }
  selectInvaders(drag.moved?list:clickedUnits(e,list[0],siege.army));
}
function siegeTarget(e){
  if(!e||e.target!==canvas)return null;
  const enemy=enemyUnderPointer(e,soldiers,camera,innerHeight/span);
  if(enemy)return enemy;
  const ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera);
  const x=focus.x+(e.clientX-innerWidth/2)*span/innerHeight;
  const z=focus.z+(e.clientY-innerHeight/2)*span/innerHeight/.8;
  let closest=Infinity,target=null;
  for(const obj of [...placed,...walls.values()]){
    if(!obj.hp||Math.abs(x-obj.x)>(obj.w||2)+2||Math.abs(z-obj.z)>(obj.d||2)+12)continue;
    const hit=ray.intersectObject(obj.mesh||obj.model,true)[0];
    if(hit&&hit.distance<closest){closest=hit.distance;target=obj;}
  }
  return target;
}
function orderSiege(e){
  if(!selection.length)return;
  const target=siegeTarget(e);
  for(const u of selection){
    u.awaitingOrders=false;
    u.order=target;
    u.manual=!!target;
    u.blocker=u.pursuing=null;
    u.repath=0;
    assignRoute(u,[]);
  }
  if(!target)orderGroup(e);
}
function siegeDistance(x,z,target){
  const p=target.position||target;
  return Math.hypot(Math.max(0,Math.abs(p.x-x)-(target.core??target.w??(target.mesh?2:0))),
    Math.max(0,Math.abs(p.z-z)-(target.core??target.d??(target.mesh?2:0))));
}
function nearestHostile(source,group,range){
  const p=source.position||source;
  let nearest=null;
  for(const u of group){
    if(!u.hp)continue;
    const d=Math.hypot(u.position.x-p.x,u.position.z-p.z);
    if(d<=range){range=d;nearest=u;}
  }
  return nearest;
}
function siegeDamage(target,amount){
  if(!target.hp)return;
  target.hp=Math.max(0,target.hp-amount);
  if((target.model||target.mesh)&&target.hp<=target.maxHP*.75){
    siege.effects??=createRaidEffects();
    siege.effects.damage(target);
  }
  if(target.hp)return;
  if(target.model){
    target.razed=true;
    target.model.visible=false;
    for(const f of target.fields||[])f.crop.parent.visible=false;
    demolitionDust(target);
  }else if(target.mesh){
    breakFort(target);
  }else{
    target.visible=target.marker.visible=false;
    assignRoute(target,[]);
    if(target.invader)selection=selection.filter(u=>u!==target);
  }
  renderer.shadowMap.needsUpdate=dirty=true;
}
function siegeShot(source,target,damage){
  const p=source.position||source;
  const arrow=new T.Mesh(new T.ConeGeometry(.085,1.15,5),new T.MeshBasicMaterial({color:0xffcf68}));
  arrow.position.set(p.x,source.position?p.y+(source.horseman?2.9:1.6):5,p.z);
  scene.add(arrow);
  siege.shots.push({arrow,target,damage});
}
function removeShot(arrow){
  scene.remove(arrow);
  arrow.geometry.dispose();
  arrow.material.dispose();
}
function siegeCombat(u,dt,grids){
  if(!u.hp||u.awaitingOrders)return;
  u.cooldown=Math.max(0,(u.cooldown||0)-dt);
  u.repath=(u.repath||0)-dt;
  if(u.order&&!u.order.hp){u.order=null;u.manual=false;u.blocker=null;}
  if(u.blocker&&!u.blocker.hp)u.blocker=null;
  if(u.invader&&!u.order&&u.route.length&&!u.pursuing)return;
  const allies=u.invader?siege.army:soldiers;
  const enemies=u.invader?soldiers:siege.army;
  const range=u.position.y>0?10:combatResponseRange;
  const current=u.pursuing;
  const retain=current?.hp>0&&enemies.includes(current)&&siegeDistance(u.position.x,u.position.z,current)<=range;
  const near=retain?nearestHostile(u,enemies,siegeDistance(u.position.x,u.position.z,current)-1.5)||current:
    nearestHostile(u,enemies,range);
  const target=u.blocker||(u.manual?u.order:near||u.order);
  if(!target){
    if(u.pursuing){assignRoute(u,[]);u.pursuing=null;}
    return;
  }
  const p=u.position,q=target.position||target;
  const reach=u.archer?10:target.position?1.95:1.55;
  const inRange=(x,z)=>siegeDistance(x,z,target)<=reach;
  if(!inRange(p.x,p.z)){
    if(p.y>0||u.fallSpeed!==undefined)return;
    if(u.pursuing===target&&(u.repath>0||(!target.position&&u.route.length&&!u.detourDelay)))return;
    const free=(x,z)=>inRange(x,z)&&!allies.some(a=>{
      if(a===u||!a.hp)return false;
      const slot=a.route[0]||a.position;
      return Math.hypot(slot.x-x,slot.z-z)<1.2;
    });
    const slot=u.route[0];
    if(slot&&u.pursuing===target&&!u.detourDelay&&free(slot.x,slot.z)){
      u.repath=.35;
      return;
    }
    let route=findRoute(u,null,null,free,null,grids);
    if(!route&&u.invader&&!target.mesh&&walls.size){
      const plan=findRoute({position:p,planBreach:true},null,null,inRange,null,grids);
      for(let i=(plan?.length||0)-1;i>=0;i--){
        const step=plan[i],prev=plan[i+1]||p;
        const w=wallAt(step.x,step.z)||wallAt(prev.x,step.z)||wallAt(step.x,prev.z);
        if(w){u.blocker=w;break;}
      }
    }
    // When all attack slots are reserved, wait nearby instead of stopping on the bridge.
    if(!route&&!u.blocker)route=findRoute(u,null,null,(x,z)=>
      siegeDistance(x,z,target)<=reach+3&&!allies.some(a=>a!==u&&a.hp&&
        Math.hypot((a.route[0]||a.position).x-x,(a.route[0]||a.position).z-z)<1.2),null,grids);
    assignRoute(u,route||[]);
    u.marker.visible=false;
    u.pursuing=target;
    u.repath=target.position ? .45 : .95;
    return;
  }
  u.pursuing=target;
  if(u.route.length)assignRoute(u,[]);
  u.desiredYaw=Math.atan2(q.x-p.x,q.z-p.z);
  if(u.cooldown)return;
  u.attack='attack1';
  u.cooldown=1.2;
  if(u.archer)siegeShot(u,target,17);
  else siegeDamage(target,target.position?20:target.mesh?40:65);
}
function advanceSiege(dt){
  const grids=new Map();
  for(const u of siege.army)siegeCombat(u,dt,grids);
  for(const u of soldiers)siegeCombat(u,dt,grids);
  for(const tower of placed){
    if(tower.hp&&tower.kind===ballistaKind){advanceBallista(tower,siege,siege.army,dt);continue;}
    if(!tower.hp||tower.kind!==2||tower.model.scale.y<.99)continue;
    tower.cooldown=(tower.cooldown||0)-dt;
    if(tower.cooldown>0)continue;
    const victim=nearestHostile(tower,siege.army,tower.level===2?18:14);
    if(victim){siegeShot(tower,victim,tower.level===2?20:14);tower.cooldown=1.35;}
  }
  siege.shots=siege.shots.filter(({arrow,target,damage})=>{
    const p=target.position||target;
    const dir=new T.Vector3(p.x,(p.y||0)+(target.position?1:2),p.z).sub(arrow.position);
    if(!target.hp||dir.length()<=dt*24){
      siegeDamage(target,damage);
      removeShot(arrow);
      return false;
    }
    dir.normalize();
    arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir);
    arrow.position.addScaledVector(dir,24*dt);
    return true;
  });
  const alive=siege.army.filter(u=>u.hp);
  advanceVillagers(dt,alive.concat(soldiers.filter(u=>u.hp)));
  for(const u of alive)animateUnit(u,dt);
  const goal='Palace '+siege.palace.hp+' HP · '+alive.length+' troops · '+selection.length+' selected';
  if(raidUI('siegeGoal').textContent!==goal)raidUI('siegeGoal').textContent=goal;
  if(!siege.palace.hp||!alive.length)finishSiege(!siege.palace.hp);
}
function drawSiege(){
  if(siegeBars.width!==innerWidth||siegeBars.height!==innerHeight){
    siegeBars.width=innerWidth;
    siegeBars.height=innerHeight;
  }
  const ctx=siegeInk;
  ctx.clearRect(0,0,innerWidth,innerHeight);
  const point=new T.Vector3();
  if(!siege.started){
    const b=siege.bridge;
    point.set(b.x,.4,b.z).project(camera);
    const x=(1+point.x)*innerWidth/2,y=(1-point.y)*innerHeight/2;
    ctx.strokeStyle='#ffdc7c';
    ctx.fillStyle='#ffc75242';
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.ellipse(x,y,b.w*innerHeight/span,2*innerHeight/span,0,0,Math.PI*2);
    ctx.fill();ctx.stroke();
    return;
  }
  if(!healthBarsOption.checked)return;
  for(const u of [...siege.army,...soldiers,...placed,...walls.values()]){
    if(!u.hp||(u.hp===u.maxHP&&(u.invader||u.mesh||u.model&&u!==siege.palace)))continue;
    const p=u.position||u;
    point.set(p.x,(p.y||0)+(u.model?7:u.mesh?5:u.horseman?4:2.75),p.z).project(camera);
    const x=Math.round((1+point.x)*innerWidth/2),y=Math.round((1-point.y)*innerHeight/2);
    ctx.fillStyle='#181d13';ctx.fillRect(x-21,y-1,42,6);
    ctx.fillStyle=u.invader?'#a4dc61':'#ef604e';ctx.fillRect(x-20,y,40*u.hp/u.maxHP,4);
  }
}
async function notifyDefender(){
  const battle=siege;
  const label=siegeResult.querySelector('small');
  raidUI('retryReport').hidden=true;
  label.textContent='Sending battle report…';
  try{
    await sendRaidReport(battle.id,battle.token,battle.won);
    window.dispatchEvent(new Event('raidRecorded'));
    if(battle===siege)label.textContent='Battle report delivered.';
  }catch(error){
    if(battle!==siege)return;
    label.textContent=error.message?.includes('15 seconds')?'Retry in 15 seconds.':'Battle report could not be delivered.';
    raidUI('retryReport').hidden=false;
  }
}
function finishSiege(won,retreat=false){
  if(!siege?.active)return;
  siege.active=false;
  siege.won=won;
  keys.clear();release();
  siegeResult.classList.toggle('lost',!won);
  siegeResult.querySelector('h2').textContent=won?'Victory':'Defeat';
  siegeResult.querySelector('p').textContent=won?'The Royal Palace has fallen.':retreat?'Your army withdrew.':'Your army was defeated.';
  siegeResult.showModal();
  notifyDefender();
}
function withdrawSiege(){
  if(!siege||siegeResult.open)return;
  if(siege.started){
    if(confirm('Retreat from the raid? This counts as a defeat.'))finishSiege(false,true);
    return;
  }
  siege=null;
  siegePanel.hidden=siegeBars.hidden=true;
  scoutBar.hidden=false;
}
raidUI('withdrawArmy').onclick=withdrawSiege;
raidUI('retryReport').onclick=notifyDefender;
siegeResult.oncancel=e=>e.preventDefault();
raidUI('endSiege').onclick=()=>{
  siegeResult.close();
  selectInvaders([]);
  for(const u of siege.army){
    scene.remove(u,u.marker);
    if(u.horseman)u.bodyGroup.dispose();
    else u.traverse(m=>m.skeleton?.dispose());
  }
  for(const shot of siege.shots)removeShot(shot.arrow);
  siege.effects?.dispose();
  advanceDemolitionDust(Infinity);
  siege=null;
  siegePanel.hidden=siegeBars.hidden=true;
  returnHome();
};

function startRaidInbox(){
  const badge=raidUI('raidInbox'),history=raidUI('raidHistory');
  const opener=raidUI('raidLogButton'),status=raidUI('raidStatus');
  opener.hidden=false;
  async function revenge(report){
    if(!soldiers.length){status.textContent='Train an army before seeking revenge.';return;}
    if(raid||fallenPalace||placement||kind!==null||relocating||drag||fortMode||scouting){
      status.textContent='Finish your current action before seeking revenge.';return;
    }
    history.close();
    if(await findBase(report.id))raidUI('attackVillage').click();
  }
  const tabs=[...history.querySelectorAll('nav button')];
  let busy=false,filter=0,reports=[];
  function render(){
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',i===filter));
    const list=raidUI('raidRows');
    const rows=reports.filter(r=>!filter||r.attacking===(filter===1));
    list.replaceChildren(...rows.map(report=>{
      const line=document.createElement('article'),result=document.createElement('b');
      result.textContent=report.won?'Victory':'Defeat';
      result.classList.toggle('lost',!report.won);
      const date=document.createElement('small');
      date.textContent=new Date(report.created_at).toLocaleString();
      const opponent=document.createElement('div');
      opponent.append((report.attacking?'Attack · ':'Defence · ')+report.opponent,date);
      line.append(opponent,result);
      if(!report.attacking&&report.won===false){
        const button=document.createElement('button');
        button.textContent='Revenge';
        button.title='Choose a bridge to attack '+report.opponent;
        button.onclick=()=>revenge(report);
        line.append(button);
      }
      return line;
    }));
    if(!rows.length)list.textContent=filter===1?'No attacks yet.':filter===2?'No defences yet.':'No raids yet.';
  }
  tabs.forEach((tab,i)=>tab.onclick=()=>{filter=i;render();refresh();});
  async function refresh(){
    if(busy||document.hidden)return;
    busy=true;
    try{
      reports=await getRaidReports();
      status.textContent='';
      render();
      const unread=reports.filter(r=>!r.seen);
      badge.textContent='⚔ '+unread.length+' new raid report'+(unread.length===1?'':'s');
      badge.hidden=!unread.length;
      if(history.open&&filter!==1&&unread.length){
        await readRaidReports(unread.map(r=>r.id));
        badge.hidden=true;
      }
    }catch(error){
      status.textContent='Could not refresh raid reports. Try again shortly.';
    }finally{busy=false;}
  }
  function openLog(tab){
    if(!savesReady||scouting||raid||placement||drag)return;
    keys.clear();edgePointer=null;
    filter=tab;
    render();
    history.showModal();
    raidUI('raidRows').scrollTop=0;
    refresh();
  }
  history.onkeydown=e=>e.stopPropagation();
  history.onclose=()=>{keys.clear();edgePointer=null;};
  opener.onclick=()=>openLog(0);
  badge.onclick=()=>openLog(2);
  window.addEventListener('raidRecorded',refresh);
  const timer=setInterval(refresh,30000);
  refresh();
}
