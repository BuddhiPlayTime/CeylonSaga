/* Android only. Keep native controls for menus and forward map gestures to
   the same order, selection and camera handlers used by the web release. */
(() => {
  const fingers = new Map();
  const box = document.createElement('div');
  box.hidden = true;
  box.style.cssText = 'position:fixed;z-index:100;pointer-events:none;border:2px solid #ffe59c;background:#ffcd5724;box-shadow:0 0 7px #13281a99;border-radius:4px';
  document.body.append(box);
  const point = e => ({x:e.clientX,y:e.clientY});
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  let surface, first, mode, timer, gap, id;
  function emit(type,p,button=0){
    surface.dispatchEvent(new PointerEvent(type,{
      pointerId:id,isPrimary:true,pointerType:'pen',bubbles:true,cancelable:true,
      clientX:p.x,clientY:p.y,button,buttons:type==='pointerup'?0:button===2?2:1
    }));
  }
  function click(p,button){
    emit('pointerdown',p,button);
    emit('pointerup',p,button);
    emit('lostpointercapture',p);
  }
  function tap(p){
    if(surface.id==='mist'){
      // The mission owns a private roster. Let its raycast resolve unit taps
      // and special interactions first. Keep the active group for a ground tap.
      const select=clickedUnits;
      let command=false;
      clickedUnits=(event,hit,roster)=>{
        const result=select(event,hit,roster);
        if(hit)return result;
        const active=roster.filter(u=>u.hp>0&&u.ring.visible);
        command=active.length>0;
        return active;
      };
      try{click(p,0)}finally{clickedUnits=select}
      if(command)click(p,2);
      return;
    }
    const e={clientX:p.x,clientY:p.y,target:surface};
    if(!selection.length||kind!==null||relocating||fortMode)return click(p,0);
    if(scouting){
      if(!siege?.active)return;
      const friendly=siege.army.some(u=>{
        if(!u.hp||u.ally)return false;
        const pos=u.position.clone();
        pos.y+=u.horseman?1.8:1;
        pos.project(camera);
        return Math.hypot((1+pos.x)*innerWidth/2-p.x,(1-pos.y)*innerHeight/2-p.y)<Math.max(14,innerHeight/span*1.3);
      });
      click(p,friendly?0:2);
    }else{
      const select=pickVillager(e)||(!raidTargetAt(e)&&(pickBuilding(e)||(!selection.some(u=>u.archer)&&pickFort(e))));
      click(p,select?0:2);
    }
  }
  function endPan(){
    emit('lostpointercapture',first);
    surface.dispatchEvent(new KeyboardEvent('keyup',{code:'Space',key:' ',bubbles:true}));
  }
  function reset(){
    clearTimeout(timer);
    if(mode==='pan')endPan();
    box.hidden=true;
    fingers.clear();
    mode=surface=null;
  }
  function drawBox(p){
    const dx=p.x-first.x,dy=p.y-first.y;
    const dot=Math.hypot(dx,dy)<8;
    box.hidden=false;
    Object.assign(box.style,{
      left:(dot?first.x-10:Math.min(first.x,p.x))+'px',
      top:(dot?first.y-10:Math.min(first.y,p.y))+'px',
      width:(dot?16:Math.abs(dx))+'px',height:(dot?16:Math.abs(dy))+'px'
    });
  }
  let origin;
  function handle(e){
    if(e.pointerType!=='touch')return;
    const down=e.type==='pointerdown';
    if(down){
      if(document.querySelector('main.briefing'))return;
      if(!e.target.matches('#game,#mist')||!e.target.onpointerdown)return;
      if(surface&&surface!==e.target)reset();
    }else if(!fingers.has(e.pointerId))return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const p=point(e);
    if(down){
      e.target.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId,p);
      if(fingers.size===1){
        surface=e.target;first=p;id=e.pointerId;mode='tap';
        if(surface.id==='game'&&window.mobileBuild?.spot){
          const tool=window.mobileBuild;
          origin=tool.spot;
          if(tool.hit(p))mode='ghost';
          else timer=setTimeout(()=>{
            mode='ghost';
            tool.point(first.x,first.y);
            origin=tool.spot;
          },300);
        }else timer=setTimeout(()=>{mode='box';drawBox(first)},380);
      }else{
        clearTimeout(timer);
        if(mode==='pan')endPan();
        box.hidden=true;
        mode='pinch';
        gap=distance(...fingers.values());
      }
      return;
    }
    fingers.set(e.pointerId,p);
    if(e.type==='pointermove'){
      if(mode==='pinch'){
        if(fingers.size===2){
          const next=distance(...fingers.values());
          if(next>12&&gap>12)surface.dispatchEvent(new WheelEvent('wheel',{
            deltaY:1000*Math.log(gap/next),cancelable:true
          }));
          gap=next;
        }
        return;
      }
      if(mode==='ghost'){
        if(window.mobileBuild.spot)window.mobileBuild.set(origin.x+(p.x-first.x)*span/innerHeight,
          origin.z+(p.y-first.y)*span/innerHeight/.8);
        return;
      }
      if(mode==='tap'&&distance(first,p)>9){
        clearTimeout(timer);
        mode='pan';
        // Space-drag bypasses the desktop right-click delay, even in missions.
        const key={code:'Space',key:' ',bubbles:true};
        surface.dispatchEvent(new KeyboardEvent('keydown',key));
        emit('pointerdown',first);
      }
      if(mode==='pan')emit('pointermove',p);
      if(mode==='box')drawBox(p);
      return;
    }
    fingers.delete(e.pointerId);
    if(mode==='pinch'){
      if(fingers.size===2)gap=distance(...fingers.values());
      if(!fingers.size)reset();
      return;
    }
    try{
      if(e.type!=='pointerup')return;
      if(mode==='tap'&&distance(first,p)<=9){
        if(surface.id==='game'&&window.mobileBuild?.spot)window.mobileBuild.point(p.x,p.y);
        else tap(p);
      }
      if(mode==='box'){
        if(distance(first,p)>8){
          emit('pointerdown',first);
          emit('pointermove',p);
          emit('pointerup',p);
          emit('lostpointercapture',p);
        }else if(surface.id==='game'&&(kind!==null||fortMode||relocating))click(p,2);
        else click(p,0);
      }
    }finally{reset()}
  }
  for(const event of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
    window.addEventListener(event,handle,{capture:true,passive:false});
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
})();
