function startPrologue(complete){
  const story=document.querySelector('#story');
  const mist=document.querySelector('#mist');
  const waypoint=document.querySelector('#waypoint');
  const speech=document.querySelector('#speech');
  const next=speech.querySelector('button');


  const main=story.parentElement;
  const world=new T.Scene();
  const view=new T.OrthographicCamera(-1,1,1,-1,.1,200);
  world.background=new T.Color(0x17272b);
  // Warm low sun, cool skylight and a narrow backlight separate silhouettes.
  const daylight=new T.DirectionalLight(0xffd29a,3.05);
  const backlight=new T.DirectionalLight(0x96dafa,.93);
  backlight.position.set(12,8,-24);
  world.add(daylight,daylight.target,backlight,new T.HemisphereLight(0xbadfff,0xad7960,1.32));
  let shadowSize=quality.value==='high'?2048:1024;
  daylight.shadow.mapSize.set(shadowSize,shadowSize);
  Object.assign(daylight.shadow.camera,{left:-33,right:33,top:33,bottom:-33,near:1,far:135});
  daylight.shadow.camera.updateProjectionMatrix();
  daylight.shadow.normalBias=.026;
  daylight.shadow.bias=-.00015;
  const shapes=new Set(),materials=new Map();
  function part(parent,shape,color,x,y,z,w,h,d){
    shapes.add(shape);
    if(!materials.has(color))materials.set(color,new T.MeshLambertMaterial({color,flatShading:true}));
    const mesh=new T.Mesh(shape,materials.get(color));
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    parent.add(mesh);
    return mesh;
  }
  const box=new T.BoxGeometry(),ball=new T.IcosahedronGeometry(1,1);
  const terrain=new T.Group();
  const bridgeZ=-4;
  const spawnZ=bridgeZ+330;
  const ambushZ=(spawnZ+bridgeZ)/2;
  const south=spawnZ+19;
  const palace=models[palaceKind].clone();
  palace.position.set(0,.08,-37);
  palace.visible=true;
  world.add(palace);
  const entranceZ=palace.position.z+buildings[palaceKind].size[1]/2+2;
  let palaceRevealed=false;
  const road=[];
  for(let z=-48;z<=south;z+=3)road.push([roadX(z),z]);
  createTerrain(terrain,road);
  world.add(terrain);
  const foliage=new T.Group();
  const missionTrees=[];
  for(let i=0;i<210;i++){
    const z=Math.random()*90-45;
    if(Math.abs(z-bridgeZ)<7)continue;
    const x=(i%2?1:-1)*(13+Math.random()*10);
    const slender=Math.random()<.3;
    missionTrees.push({
      x,z,variant:slender?Math.floor(Math.random()*3):3+Math.floor(Math.random()*10),
      height:(slender?6.2:4.7)+Math.random()*2.3,angle:Math.random()*Math.PI*2
    });
  }
  const missionForest=plantForest(foliage,missionTrees);
  const groves=[foliage];
  for(let i=1;i<4;i++){
    const grove=foliage.clone();
    grove.position.z=i*96;
    grove.rotation.y=i%2?Math.PI:0;
    groves.push(grove);
  }
  world.add(...groves);
  function updateMissionQuality(){
    const level=['high','medium','low'].indexOf(quality.value);
    missionForest.setDetail?.(level);
    for(const grove of groves.slice(1)){
      grove.children.forEach((mesh,i)=>{
        mesh.geometry=foliage.children[i].geometry;
        mesh.boundingSphere=null;
      });
    }
    terrain.getObjectByName('Grass tufts').visible=level!==2;
    shadowSize=level===0?2048:1024;
    daylight.shadow.map?.dispose();
    daylight.shadow.map=null;
    daylight.shadow.mapSize.set(shadowSize,shadowSize);
  }
  updateMissionQuality();
  quality.addEventListener('change',updateMissionQuality);

  const objective=document.querySelector('#objective');
  const followRange=7;
  let escorting=false,waiting=false,arrived=false;
  const crossing=createPrologueCrossing(world,bridgeZ,shapes,materials);
  const guide=createStandingCharacter(abhayaAsset,abhayaTextures);
  guide.position.z=bridgeZ;
  guide.ring=part(guide,new T.RingGeometry(.82,.94,40),0xffd066,0,.08,0,1,1,1);
  guide.ring.rotation.x=-Math.PI/2;
  guide.speed=2.3;
  let guideVelocity=0;
  function roadX(z){
    return 3*Math.sin(z*.16)*Math.min(1,Math.abs(z-bridgeZ)/10,Math.abs(z-entranceZ)/6);
  }
  function bridgeLimit(z){
    return Math.min(7,2.8+Math.max(0,Math.abs(z-bridgeZ)-6));
  }
  world.add(guide);
  const company=new T.Group();
  world.add(company);

  const escort=[[-2,2],[2,2],[0,3.6]].map(([x,z])=>{
    const unit=spawnVillager(x,z+spawnZ,true);
    company.add(unit,unit.marker);
    unit.rotation.y=Math.PI;
    unit.speed=5;
    return unit;
  });
  const horse=createMountedKing();
  company.add(horse);
  horse.rotation.y=Math.PI;
  horse.position.z=spawnZ;
  horse.ring=escort[0].ring.clone();
  horse.ring.scale.setScalar(1.4);
  horse.add(horse.ring);
  const units=[horse,...escort],targets=new Map();
  function spawnWolf(side){
    const wolf=new T.Group();

    world.add(wolf);
    const coat=side<0?0x53545a:0x76695e;
    const fur=0x332f33;
    function body(color,x,y,z,w,h,d){
      return part(wolf,ball,color,x,y,z,w,h,d);
    }
    body(coat,0,.82,0,.44,.46,.94);
    body(fur,0,1.04,-.15,.36,.29,.78);
    body(0xccc1a5,0,.91,.57,.39,.49,.38);
    body(coat,0,1.28,.76,.44,.43,.47);
    body(0xc5b9a5,0,1.15,1.15,.24,.18,.32);
    body(0x201d1e,0,1.2,1.43,.15,.12,.12);
    body(coat,0,.68,-1.12,.21,.22,.67).rotation.x=-.48;
    wolf.legs=[];
    for(const sign of [-1,1]){
      part(wolf,new T.ConeGeometry(.19,.52,4),fur,sign*.25,1.68,.69,1,1,1);
      body(0xffb331,sign*.22,1.36,1.12,.065,.055,.045);
      for(const end of [-1,1]){
        const leg=body(coat,sign*.26,.43,end*.54,.14,.46,.16);
        wolf.legs.push({leg,phase:sign*end});
      }
    }
    return wolf;
  }
  const wolves=[spawnWolf(-1),spawnWolf(1),spawnWolf(-1),spawnWolf(1)];
  function placePack(){
    wolves.forEach((wolf,i)=>wolf.position.set(i%2?5:-5,0,ambushZ-Math.floor(i/2)*3));
  }
  placePack();
  const fighters=[...units,...wolves];
  for(const actor of [guide,...fighters])actor.traverse(mesh=>{
    if(mesh.isMesh&&mesh.geometry.type!=='RingGeometry'&&(mesh.isSkinnedMesh||wolves.includes(actor)))mesh.castShadow=true;
  });
  for(const fighter of fighters){
    fighter.maxHp=wolves.includes(fighter)?216:fighter===horse?2000:120;
    fighter.hp=fighter.maxHp;
    fighter.cooldown=0;
  }
  let fighting=false,packDefeated=false;
  const bridgeObjective=objective.textContent;
  function nearest(actor,opponents){
    let enemy=null,range=Infinity;
    for(const other of opponents){
      const distance=actor.position.distanceTo(other.position);
      if(other.hp>0&&distance<range){
        enemy=other;
        range=distance;
      }
    }
    return {enemy,range};
  }
  function disengage(actor){
    actor.opponent=null;
    actor.attack=null;
    if(actor===horse&&actor.windingUp){
      actor.windingUp=false;
      actor.cooldown=0;
      actor.cancelSwing();
    }
    actor.holding=false;
    actor.rotation.x=0;
  }
  function reservePosition(actor,enemy){
    const offset=actor.position.clone().sub(enemy.position);
    const heading=Math.atan2(offset.x,offset.z);
    const reach=actor===horse||enemy===horse?2.6:2.05;
    let bestScore=Infinity;
    for(let i=0;i<12;i++){
      const angle=heading+i*Math.PI/6;
      const slot=new T.Vector3(Math.sin(angle)*reach,0,Math.cos(angle)*reach);
      const point=enemy.position.clone().add(slot);
      let score=point.distanceTo(actor.position);
      for(const other of fighters){
        if(!other.hp||other===actor||other===enemy)continue;
        const occupied=other.opponent===enemy?other.slot:other.position;
        const distance=other.opponent===enemy?slot.distanceTo(occupied):point.distanceTo(occupied);
        score+=Math.max(0,2.1-distance)*10;
      }
      if(score<bestScore){
        bestScore=score;
        actor.slot=slot;
      }
    }
    actor.opponent=enemy;
    actor.holding=false;
  }
  function separateFighters(){
    const alive=fighters.filter(actor=>actor.hp);
    for(let pass=0;pass<3;pass++){
      for(let i=0;i<alive.length;i++){
        for(let j=i+1;j<alive.length;j++){
          const a=alive[i],b=alive[j];
          const delta=b.position.clone().sub(a.position);
          const distance=delta.length();
          const overlap=(a===horse||b===horse?2.1:1.65)-distance;
          if(overlap<=0)continue;
          if(distance===0)delta.set(1,0,0);
          else delta.divideScalar(distance);
          const priorityA=a.movingAway?2:a.holding?1:0;
          const priorityB=b.movingAway?2:b.holding?1:0;
          const share=priorityA===priorityB ? .5 : Number(priorityA<priorityB);
          a.position.addScaledVector(delta,-overlap*share);
          b.position.addScaledVector(delta,overlap*(1-share));
        }
      }
    }
  }
  function fight(actor,enemy,dt){
    const beast=wolves.includes(actor);
    if(actor.opponent!==enemy){
      if(actor===horse&&actor.windingUp)disengage(actor);
      reservePosition(actor,enemy);
    }
    const delta=enemy.position.clone().sub(actor.position);
    const range=delta.length();
    const approach=delta.clone().add(actor.slot);
    const reach=actor.slot.length();
    actor.holding=range<=reach+(actor.holding ? .45 : .15)&&
      (actor.holding||approach.length()<.45||range<reach);
    const moving=!actor.holding;
    const facing=moving?approach:delta;
    actor.rotation.y=Math.atan2(facing.x,facing.z);
    actor.cooldown=Math.max(0,actor.cooldown-dt);
    if(moving){
      if(actor===horse&&actor.windingUp){
        actor.windingUp=false;
        actor.cooldown=0;
        actor.cancelSwing();
      }
      const stride=Math.min(approach.length(),dt*(beast?4:5));
      actor.position.addScaledVector(approach.normalize(),stride);
      if(actor===horse)travel+=stride;
    }else if(actor===horse&&!actor.cooldown&&!actor.windingUp){
      actor.swing();
      actor.windingUp=true;
      actor.cooldown=.32;
    }else if(!actor.cooldown){
      if(actor===horse)actor.windingUp=false;
      actor.cooldown=beast ? 1.2 : actor===horse ? .63 : .95;
      enemy.hp=Math.max(0,enemy.hp-(beast?9:19));
      if(!enemy.hp)enemy.visible=false;
    }
    if(beast){
      for(const {leg,phase} of actor.legs)leg.rotation.x=moving?phase*Math.sin(last*.018)*.65:0;
      actor.rotation.x=-Math.max(0,actor.cooldown-1)*.75;
    }else{
      reveal(actor.position);
      if(actor!==horse){
        actor.route.length=moving?1:0;
        if(!moving&&!actor.attack)actor.attack='attack1';
        animateUnit(actor,dt);
      }
    }
  }
  function advancePack(dt){
    if(packDefeated)return;
    if(!fighting){
      if(!units.some(unit=>unit.position.z<=ambushZ+8))return;
      fighting=true;

    }
    for(const wolf of wolves){
      if(!wolf.hp)continue;
      const enemy=wolf.opponent?.hp&&!wolf.opponent.movingAway
        ?wolf.opponent:nearest(wolf,units).enemy;
      if(enemy&&Math.abs(enemy.position.z-ambushZ)<17){
        fight(wolf,enemy,dt);
      }else{
        disengage(wolf);
      }
    }
    if(units.every(unit=>!unit.hp)){
      targets.clear();
      follow=null;
      fighting=false;
      aimX=centerX=0;
      aimZ=center=ambushZ+17;
      units.forEach((unit,i)=>unit.position.set((i%2-.5)*2.5,0,center+Math.floor(i/2)*3));
      placePack();
      for(const actor of fighters){
        actor.visible=true;
        actor.hp=actor.maxHp;
        actor.cooldown=0;
        disengage(actor);
        actor.movingAway=false;
        actor.holdGround=false;
      }
      objective.textContent='Regroup and defeat the wolves';
      return;
    }
    const defeated=wolves.filter(wolf=>!wolf.hp).length;
    const goal='Defeat the wolf pack · '+defeated+' / '+wolves.length;
    if(objective.textContent!==goal)objective.textContent=goal;
    if(defeated===wolves.length){
      fighting=false;
      packDefeated=true;
      objective.textContent=bridgeObjective;
      horse.rotation.x=0;
      for(const unit of units){
        disengage(unit);
        unit.movingAway=false;
        unit.holdGround=false;
        if(!unit.hp){
          unit.hp=1;
          unit.visible=true;
        }
      }
    }
  }
  function drawHealth(){
    if(!fighting)return;
    for(const actor of fighters){
      if(!actor.hp)continue;
      const point=actor.position.clone();
      point.y=actor===horse?3.65:2.6;
      point.project(view);
      const x=(1+point.x)*innerWidth/2-19,y=(1-point.y)*innerHeight/2;
      screen.fillStyle='#161513';
      screen.fillRect(x,y,38,6);
      screen.fillStyle=wolves.includes(actor)?'#ff6346':'#96db55';
      screen.fillRect(x+1,y+1,36*actor.hp/actor.maxHp,4);
    }
  }
  let zoom=27,space=false,panning=false;
  let chosen=[],start=null,cursor=null,follow=null;
  const fog=document.createElement('canvas');
  fog.width=480;
  fog.height=(south+48)*10;
  const mask=fog.getContext('2d');
  const screen=mist.getContext('2d');
  let scale,centerX=0,center=spawnZ-3,step=-1,last=performance.now(),travel=0;
  function reveal(point,radius=115){
    const x=240+point.x*10,y=480+point.z*10;
    const gradient=mask.createRadialGradient(x,y,radius*.65,x,y,radius);
    gradient.addColorStop(0,'black');
    gradient.addColorStop(1,'transparent');
    mask.fillStyle=gradient;
    mask.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  for(const unit of units)reveal(unit.position);
  let aimX=centerX,aimZ=center,viewSpan=zoom;
  function command(x,z){
    if(step>=0||!chosen.length)return;
    chosen.forEach((unit,i)=>{
      if(fighting){
        disengage(unit);
        unit.movingAway=true;
        unit.holdGround=true;
      }
      const dx=chosen.length===1 ? 0 : (i%2-.5)*2.5;
      const endZ=T.MathUtils.clamp(z+Math.floor(i/2)*2.5,escorting?entranceZ:bridgeZ,spawnZ+6);
      const limit=bridgeLimit(endZ);
      targets.set(unit,new T.Vector3(T.MathUtils.clamp(x+dx,-limit,limit),0,endZ));
    });
    dragged=false;
    follow=chosen[0];
  }
  mist.oncontextmenu=waypoint.oncontextmenu=e=>e.preventDefault();
  let dragged=false;
  waypoint.onpointerdown=mist.onpointerdown=e=>{
    if(step>=0||!e.isPrimary||!(e.button===2||(e.button===0&&e.target===mist)))return;
    mist.setPointerCapture(e.pointerId);
    panning=e.button===2||space;
    dragged=false;
    start=cursor=e;
  };
  mist.onpointermove=e=>{
    if(start?.pointerId!==e.pointerId||step>=0)return;
    if(panning){
      if(!dragged){
        if(start.button===2&&!isRightDrag(start,e)){
          cursor=e;
          return;
        }
        // Take control at the visible camera position, ignoring the click tolerance.
        aimX=centerX;
        aimZ=center;
        follow=null;
        dragged=true;
        mist.classList.add('panning');
      }
      aimX=T.MathUtils.clamp(aimX+(cursor.clientX-e.clientX)/scale,-18,18);
      aimZ=T.MathUtils.clamp(aimZ+(cursor.clientY-e.clientY)/(scale*.8),-39,spawnZ+6);
    }
    cursor=e;
  };
  mist.onlostpointercapture=()=>{start=null;mist.classList.remove('panning');};
  mist.onpointerup=e=>{
    if(start?.pointerId!==e.pointerId||step>=0)return;
    if(start.button===2){
      if(e.button===2&&!dragged&&!isRightDrag(start,e)){
        if(start.target===waypoint)command(guide.position.x,guide.position.z);
        else command(centerX+(e.clientX-innerWidth/2)/scale,center+(e.clientY-innerHeight/2)/(scale*.8));
      }
      start=null;
      return;
    }
    if(panning||e.button!==0)return;
    const x=start.clientX,y=start.clientY;
    if(Math.hypot(x-e.clientX,y-e.clientY)<5){
      const ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),view);
      const hit=ray.intersectObjects(units,true).find(h=>h.object.visible);
      chosen=units.filter(unit=>hit&&unit.getObjectById(hit.object.id));
    }else{
      chosen=units.filter(unit=>{
        const point=unit.position.clone();
        point.y=1;
        point.project(view);
        const px=(1+point.x)*innerWidth/2,py=(1-point.y)*innerHeight/2;
        return (px-x)*(px-e.clientX)<=0&&(py-y)*(py-e.clientY)<=0;
      });
    }
    for(const unit of units)unit.ring.visible=chosen.includes(unit);
    start=null;
  };
  mist.onwheel=e=>{
    e.preventDefault();
    if(step<0){
      zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),15,55);
    }
  };
  function blockKeys(e){
    if(e.key==='Escape'&&!graphicsPanel.hidden){
      toggleSettings(false);
      settingsButton.focus();
      e.stopImmediatePropagation();
      return;
    }
    if(graphicsPanel.contains(e.target)||e.target===settingsButton){
      e.stopImmediatePropagation();
      return;
    }
    if(e.code==='Space')space=e.type==='keydown';
    if(e.key!=='Tab'&&e.key!=='Enter'&&e.key!==' ')e.preventDefault();
    e.stopImmediatePropagation();
  }
  window.addEventListener('keydown',blockKeys,true);
  window.addEventListener('keyup',blockKeys,true);
  let council=null;
  const welcome=[
    ['Chief Abhaya','මහානාග කුමරුනි, ඔබතුමාගේ පැමිණීම අපේක්ෂාවෙන් මා මෙහි රැඳී සිටියා. මෙතෙක් පැමිණි ගමන බොහෝ දුෂ්කර වන්නට ඇති.'],
    ['Prince MahaNaga','මා සිතුවාටත් වඩා රුහුණු දේශය සුන්දරයි, අභය කුමරුනි. මෙවන් සුන්දර දේශයකට පැමිණි පසු ගමන් විඩාවක් කෙසේ නම් දැනෙන්නද?'],
    ['Chief Abhaya','ඔබතුමා එසේ පැවසීම අපට මහත් සතුටක්. රුහුණේ ප්‍රාදේශීය පාලකයන් මේ වන විටත් මාගමට රැස්ව සිටිනවා. ඔවුන් සියලු දෙනාම ඔබතුමාගේ පැමිණීම අපේක්ෂාවෙන් සිටින්නේ. එබැවින් අප සමඟ මාගම වෙත පැමිණෙන ලෙස ගෞරවයෙන් ආරාධනා කරනවා.'],
    ['Prince MahaNaga','එසේ නම් අපි පිටත් වෙමු. රුහුණේ පාලකයන් හමුවීමට මමත් මහත් උනන්දුවෙන් සිටිනවා.']
  ];
  function dialogue(){
    step++;
    if(escorting&&!council){
      mist.style.display='none';
      story.classList.add('council');
      council=createCouncilHall(part,box,ball,guide);
      step=0;
    }
    const lines=council ? council.lines : welcome;
    if(step===lines.length&&!council){
      escorting=true;
      document.querySelector('#missionPart').textContent='Part II';
      step=-1;
      speech.hidden=true;
      story.classList.remove('talking');
      start=null;
      space=false;
      last=performance.now();
      requestAnimationFrame(tick);
      return;
    }
    if(step===lines.length){
      council.stop();
      next.disabled=true;
      const fade=story.animate([{backgroundColor:'#0004'},{backgroundColor:'#101e19'}],350,{fill:'forwards'});
      fade.onfinish=()=>{
        quality.removeEventListener('change',updateMissionQuality);
        toggleSettings(false);
        story.hidden=true;
        main.classList.remove('storyMode');
        window.removeEventListener('keydown',blockKeys,true);
        window.removeEventListener('keyup',blockKeys,true);
        mist.onpointerdown=mist.onpointermove=mist.onpointerup=mist.onwheel=null;
        mist.onlostpointercapture=waypoint.onpointerdown=next.onclick=null;
        const treeGeometries=new Set(),treeMaterials=new Set(),treeTextures=new Set();
        for(const mesh of groves.flatMap(grove=>grove.children)){
          mesh.dispose();
          treeGeometries.add(mesh.geometry);
          for(const material of mesh.material){
            treeMaterials.add(material);
            if(material.map)treeTextures.add(material.map);
          }
        }
        treeGeometries.forEach(geometry=>geometry.dispose());
        treeMaterials.forEach(material=>material.dispose());
        treeTextures.forEach(texture=>texture.dispose());
        for(const shape of shapes)shape.dispose();
        for(const material of materials.values())material.dispose();
        for(const mesh of terrain.children){
          mesh.geometry.dispose();
          mesh.material.map?.dispose();
          mesh.material.dispose();
        }
        daylight.shadow.dispose();
        crossing.dispose();
        renderer.shadowMap.needsUpdate=true;
        horse.dispose();
        guide.dispose();
        complete();
      };
      return;
    }
    story.classList.add('talking');
    speech.hidden=false;
    const [speaker]=lines[step];
    if(council)council.highlight(speaker);
    showChapterLine(...lines[step]);
    next.textContent=step<lines.length-1?'Continue':council?'Enter village':'Follow Abhaya';
    next.focus();
  }
  next.onclick=dialogue;
  function tick(now){
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const previousTravel=travel;
    advancePack(dt);
    for(const unit of units){
      if(!unit.hp)continue;
      if(fighting&&!unit.movingAway){
        const enemy=unit.opponent?.hp?unit.opponent:nearest(unit,wolves).enemy;
        const engageRange=unit.holdGround ? (unit===horse?2.7:2.2) : 11;
        if(enemy&&unit.position.distanceTo(enemy.position)<engageRange){
          fight(unit,enemy,dt);
          continue;
        }
      }
      const target=targets.get(unit);
      if(target){
        const delta=target.clone().sub(unit.position);
        const length=delta.length();
        const speed=unit===horse?T.MathUtils.clamp(length*1.7,1.8,5):5;
        const distance=Math.min(length,dt*speed);
        unit.rotation.y=Math.atan2(delta.x,delta.z);
        unit.position.addScaledVector(delta.normalize(),distance);
        const limit=bridgeLimit(unit.position.z);
        unit.position.x=T.MathUtils.clamp(unit.position.x,-limit,limit);
        if(unit===horse)travel+=distance;
        if(distance===length){
          targets.delete(unit);
          unit.movingAway=false;
        }
        reveal(unit.position);
      }
      if(unit!==horse){
        unit.route.length=target?1:0;
        animateUnit(unit,dt);
      }
    }
    if(fighting)separateFighters();
    horse.animate(dt,dt>0?(travel-previousTravel)/dt:0);
    const guideX=guide.position.x,guideZ=guide.position.z;
    const survivors=units.filter(unit=>unit.hp>0);
    const gap=Math.min(...survivors.map(unit=>unit.position.distanceTo(guide.position)));
    if(escorting){
      if(!palaceRevealed&&units.some(unit=>unit.position.z<entranceZ+11)){
        reveal(palace.position,165);
        palaceRevealed=true;
      }
      waiting=gap>(waiting?followRange-.4:followRange);
      guide.walking=!waiting&&!arrived;
      if(guide.walking){
        const lead=Math.min(...survivors.map(unit=>unit.position.z));
        const catchUp=T.MathUtils.smoothstep(guide.position.z-lead,.6,3.6);
        const desired=T.MathUtils.lerp(guide.speed,5,catchUp);
        guideVelocity=T.MathUtils.damp(guideVelocity,desired,7,dt);
        // Account for bends so lateral travel does not accelerate the gait.
        const slope=(roadX(guideZ)-roadX(guideZ-.1))/.1;
        const z=Math.max(entranceZ,guideZ-guideVelocity*dt/Math.hypot(1,slope));
        const x=roadX(z);
        guide.rotation.y=Math.atan2(x-guide.position.x,z-guide.position.z);
        guide.position.set(x,0,z);
        arrived=z===entranceZ;
      }else{
        guideVelocity=0;
        guide.rotation.y=0;
      }
      objective.textContent=arrived?'Join Abhaya at the Royal Palace':waiting?'Abhaya is waiting · Move closer':'Follow Abhaya · Stay within 7 m';
    }
    const guideDistance=Math.hypot(guide.position.x-guideX,guide.position.z-guideZ);
    guide.animate(dt,dt>0?guideDistance/dt:0);
    if(fighting&&follow&&!follow.hp)follow=units.find(unit=>unit.hp);
    if(follow&&(!start||(start.button===2&&!dragged))){
      const approach=escorting?T.MathUtils.clamp((entranceZ+11-follow.position.z)/11,0,1):0;
      aimX=follow.position.x;
      aimZ=follow.position.z-3-approach*4;
      if(!targets.has(follow))follow=null;
    }
    // Ease both axes together and limit the speed of distant recentering.
    const dx=aimX-centerX,dz=aimZ-center;
    const manual=panning&&dragged;
    const blend=1-Math.exp(-(manual?30:6)*dt);
    const fraction=manual?blend:Math.min(blend,viewSpan*1.4*dt/Math.max(.001,Math.hypot(dx,dz)));
    centerX+=dx*fraction;
    center+=dz*fraction;
    const desiredSpan=palaceRevealed&&center<entranceZ+8?Math.max(zoom,25):zoom;
    viewSpan=T.MathUtils.damp(viewSpan,desiredSpan,10,dt);
    scale=Math.min(innerHeight/viewSpan,innerWidth/18);
    const halfX=innerWidth/(2*scale),halfY=innerHeight/(2*scale);
    Object.assign(view,{left:-halfX,right:halfX,top:halfY,bottom:-halfY});
    view.position.set(centerX,80,center+60);
    view.lookAt(centerX,0,center);
    view.updateProjectionMatrix();
    for(const grove of groves)grove.visible=Math.abs(grove.position.z-center)<60+halfY/.8;
    missionForest.update(innerHeight/scale,{x:centerX,z:center},innerWidth/innerHeight);
    crossing.update(now*.001,center,halfY/.8);
    daylight.castShadow=renderer.shadowMap.enabled;
    const focus=Math.round(center*shadowSize/66)*66/shadowSize;
    daylight.position.set(-38,34,focus+21);
    daylight.target.position.z=focus;
    if(daylight.castShadow)renderer.shadowMap.needsUpdate=true;
    renderer.render(world,view);
    if(mist.width!==innerWidth||mist.height!==innerHeight){
      mist.width=innerWidth;
      mist.height=innerHeight;
    }

    screen.fillStyle='#000000';
    screen.fillRect(0,0,innerWidth,innerHeight);
    // Cut only explored areas out of the full-screen black layer.
    screen.globalCompositeOperation='destination-out';
    screen.drawImage(fog,innerWidth/2-(24+centerX)*scale,innerHeight/2-(48+center)*scale*.8,48*scale,(south+48)*scale*.8);
    screen.globalCompositeOperation='source-over';
    // Project the base movement ring above fog without revealing the destination.
    const marker=escort[0].marker;
    const {innerRadius,outerRadius}=marker.geometry.parameters;
    screen.strokeStyle='#'+marker.material.color.getHexString();
    screen.lineWidth=(outerRadius-innerRadius)*scale;
    const radius=(outerRadius+innerRadius)*scale/2;
    for(const unit of chosen){
      const target=targets.get(unit);
      if(!target)continue;
      const point=target.clone().setY(.07).project(view);
      screen.beginPath();
      screen.ellipse((1+point.x)*innerWidth/2,(1-point.y)*innerHeight/2,radius,radius*.8,0,0,Math.PI*2);
      screen.stroke();
    }
    if(start&&!panning){
      screen.fillStyle='#adff5b24';
      screen.strokeStyle='#edffb5';
      const rect=[start.clientX,start.clientY,cursor.clientX-start.clientX,cursor.clientY-start.clientY];
      screen.fillRect(...rect);
      screen.strokeRect(...rect);
    }
    drawHealth();
    const markerY=innerHeight/2+(guide.position.z-center)*scale*.8;
    waypoint.hidden=fighting&&units.some(unit=>unit.hp&&Math.abs(unit.position.z-ambushZ)<17);
    waypoint.style.left=T.MathUtils.clamp(innerWidth/2+(guide.position.x-centerX)*scale,30,innerWidth-30)+'px';
    waypoint.style.top=T.MathUtils.clamp(markerY-3.6*scale,157,innerHeight-90)+'px';
    waypoint.textContent=(markerY>innerHeight?'↓ ':'↑ ')+Math.ceil(gap)+'m';
    if((!escorting||arrived)&&gap<=3){
      targets.clear();
      follow=null;
      start=null;
      dialogue();
    }else requestAnimationFrame(tick);
  }
  main.classList.add('storyMode');
  story.hidden=false;
  requestAnimationFrame(tick);
}
