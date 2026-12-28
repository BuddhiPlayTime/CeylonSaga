// Only the staged Android page loads this adapter. Move existing controls so
// account permissions, notifications and game event handlers stay attached.
(() => {
  const main=document.querySelector('main');
  main.dataset.unitScale='2';
  // Keep WebGL independent of the dock's changing CSS size and visibility.
  // Training and group portraits also read the full frame from this canvas.
  window.mobilePortraitRenderer=(target,Three)=>{
    const buffer=document.createElement('canvas');
    const view=new Three.WebGLRenderer({canvas:buffer,alpha:true,antialias:true});
    view.setSize(220,240,false);
    const ctx=target.getContext('2d');
    // Keep the shared training/group scratch canvas out of the visible dock.
    // A direct tap can change selected without ever hiding the panel.
    let visible=target.cloneNode(false),pending=false;
    target.replaceWith(visible);
    function present(){
      pending=false;
      if(!selected||document.getElementById('build').hidden)return;
      const next=target.cloneNode(false);
      next.getContext('2d').drawImage(target,0,0);
      visible.replaceWith(next);
      visible=next;
    }
    const frames=new WeakMap();
    return {
      render(scene,camera){
        // Only publish the final portrait after any intermediate roster draws.
        if(!pending){pending=true;queueMicrotask(present);}
        // The first group contains the three foot units. Mounted actors are
        // separate groups. Snapshot only the requested model, never its peers.
        const foot=scene.children[0];
        const actor=foot.visible ? foot.children.find(child=>child.visible)
          : scene.children.find(child=>child.isGroup&&child!==foot&&child.visible);
        if(!actor){ctx.clearRect(0,0,target.width,target.height);return;}
        let frame=frames.get(actor);
        if(!frame){
          frame=new Three.Scene();
          for(const light of scene.children)if(light.isLight)frame.add(light.clone());
          frames.set(actor,frame);
        }
        // Keep the original rig and its bones intact. The source parents
        // are identity groups and the renderer only needs the actor subtree.
        frame.children.push(actor);
        view.setViewport(0,0,220,240);
        try{
          view.clear();
          view.render(frame,camera);
        }finally{
          frame.children.pop();
        }
        ctx.globalCompositeOperation='copy';
        ctx.drawImage(buffer,0,0,target.width,target.height);
      }
    };
  };
  const get=id=>document.getElementById(id);
  const toggle=document.createElement('button');
  toggle.id='realmToggle';
  toggle.setAttribute('aria-label','Kingdom menu');
  toggle.setAttribute('aria-controls','realmMenu');
  toggle.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" fill="none" stroke-width="1.8"><path d="M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z"/></svg>';
  const menu=document.createElement('nav');
  menu.id='realmMenu';
  menu.setAttribute('aria-label','Kingdom');
  for(const id of ['allianceButton','rankButton','raidLogButton']){
    const button=get(id);
    const label=document.createElement('span');
    label.textContent=button.getAttribute('aria-label');
    button.append(label);
    menu.append(button);
  }
  main.append(toggle,menu);
  const open=value=>{
    menu.hidden=!value;
    toggle.setAttribute('aria-expanded',String(value));
  };
  open(false);
  toggle.onclick=()=>open(menu.hidden);
  menu.addEventListener('click',()=>open(false));
  window.addEventListener('pointerdown',e=>{
    if(!menu.hidden&&!toggle.contains(e.target)&&!menu.contains(e.target))open(false);
  },true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')open(false)});

  // Keep text fields above the keyboard on devices using visual viewport resize.
  const view=window.visualViewport;
  function fit(){
    document.documentElement.style.setProperty('--view-height',(view?.height||innerHeight)+'px');
    if(document.activeElement.matches('input:not([type=range],[type=checkbox])'))
      document.activeElement.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  view?.addEventListener('resize',fit);
  window.addEventListener('resize',fit);
  fit();
  for(const input of document.querySelectorAll('input[type=number]'))input.inputMode='numeric';
  const tray=document.createElement('div');
  tray.id='placementTools';
  const rotate=document.createElement('button'),cancel=document.createElement('button');
  rotate.textContent='Rotate';
  cancel.textContent='Cancel';
  rotate.onclick=()=>{
    for(const type of ['keydown','keyup'])
      rotate.dispatchEvent(new KeyboardEvent(type,{key:'r',code:'KeyR',bubbles:true}));
  };
  cancel.onclick=()=>choose(null);
  tray.append(rotate,cancel);
  main.append(tray);

  for(const id of ['siegeHint','buildingInfo','march']){
    const el=get(id);
    // Only rewrite plain instructions, never replace party rosters or buttons.
    const adapt=()=>{
      if(el.childElementCount)return;
      const text=el.textContent.replaceAll('Right-click','Tap').replaceAll('Right-drag','Drag')
        .replaceAll('Left-click','Tap').replaceAll('Click','Tap').replace(' \u00b7 R rotates \u00b7 Esc cancels','');
      if(text!==el.textContent)el.textContent=text;
    };
    new MutationObserver(adapt).observe(el,{childList:true});
  }
  // Keep selection tools outside the stats subtree, which refreshes during combat.
  for(const id of ['build','groupPanel','fieldStats']){
    const dock=get(id);
    const tools=document.createElement('div');
    tools.className='selectionTools';
    tools.innerHTML='<button aria-label="Selection details" aria-expanded="false">i</button><button aria-label="Deselect units">&#215;</button>';
    const info=tools.firstElementChild;
    function expand(on){
      dock.classList.toggle('showDetails',on);
      info.setAttribute('aria-expanded',String(on));
      dock.scrollLeft=0;
    }
    info.onclick=()=>expand(!dock.classList.contains('showDetails'));
    tools.lastElementChild.onclick=()=>{
      if(id==='fieldStats'){
        const chosen=dock.querySelector('.stanceCommands')?.mission?.chosen();
        if(!chosen)return;
        for(const unit of chosen)unit.ring.visible=false;
        chosen.length=0;
        dock.hidden=true;
      }else{
        if(document.body.classList.contains('placing'))choose(null);
        selectVillager(null);
      }
    };
    dock.append(tools);
    new MutationObserver(()=>{if(dock.hidden)expand(false)})
      .observe(dock,{attributes:true,attributeFilter:['hidden']});
  }
  const panel=get('buildingPanel');
  const buildingInfo=document.createElement('button');
  buildingInfo.setAttribute('aria-label','Building details');
  buildingInfo.textContent='i';
  const details=on=>{
    panel.classList.toggle('showDetails',on);
    buildingInfo.setAttribute('aria-expanded',String(on));
    panel.scrollLeft=0;
  };
  details(false);
  buildingInfo.onclick=()=>details(!panel.classList.contains('showDetails'));
  get('closeBuilding').before(buildingInfo);
  new MutationObserver(()=>{if(panel.hidden)details(false)})
    .observe(panel,{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(()=>{if(!panel.hidden)panel.scrollLeft=panel.scrollTop=0})
    .observe(panel,{attributes:true,attributeFilter:['hidden']});
})();
