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
    sites:placed.map(({kind,x,z,w,d,core,delivered,model,fields,health,orders,visited})=>({
      kind,x,z,w,d,core,delivered,health,orders,visited,angle:model.rotation.y,height:model.scale.y,
      fields:fields?.map(f=>({growth:f.growth,visible:f.crop.visible}))
    })),
    soldiers:soldiers.map(({position,rotation,route})=>({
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
    const model=models[saved.kind].clone();
    model.visible=true;
    model.position.set(saved.x,.08,saved.z);
    model.rotation.y=angle;
    model.scale.y=height;
    const site={...saved,name,resource,model};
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
    const unit=spawnSwordsman(saved.x,saved.z);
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

let savesReady=false;
function saveGame(){
  if(savesReady&&!scouting)queueCloudSave({...snapshot(),prologueCompleted:true,granaryTutorial,marketLessonDone,armyResume});
}
function startGame(data){
  const url=new URL(location.href);
  const replay=url.searchParams.get('replay')==='arrival';
  if(replay){
    url.searchParams.delete('replay');
    history.replaceState(history.state,'',url);
  }
  if(data?.prologueCompleted===true&&!replay)startVillage(data);
  else startPrologue(()=>startVillage(data));
}
function startVillage(data){
  // Earlier saves used "done" for the construction step alone.
  const stage=data?.granaryTutorial==='done'?'staffIntro':data?.granaryTutorial;
  granaryTutorial=['build','staffIntro','assign','staffed','wood','woodAssign','woodStaffed','stone','stoneAssign','stoneStaffed','hire','recruited','house','housed','market','tradeOrder','traded','barrack','train','oneTrained','armyReady'].includes(stage)?stage:'intro';
  restoreMarketLesson(data);
  if(data)restoreGame(data);
  const added=ensurePalace();
  savesReady=true;
  if(!data?.prologueCompleted||added)saveGame();
  startGranaryTutorial();
  setInterval(saveGame,5000);
  previous=performance.now();
  requestAnimationFrame(frame);
}
