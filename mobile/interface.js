// Only the staged Android page loads this adapter. Move existing controls so
// account permissions, notifications and game event handlers stay attached.
(() => {
  const main=document.querySelector('main');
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
  const panel=get('buildingPanel');
  new MutationObserver(()=>{if(!panel.hidden)panel.scrollLeft=panel.scrollTop=0})
    .observe(panel,{attributes:true,attributeFilter:['hidden']});
})();
