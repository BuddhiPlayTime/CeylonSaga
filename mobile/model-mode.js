// Choose one complete set before the login loader reads the inert script template.
(() => {
  const key='ceylonSaga.android.models';
  const input=document.getElementById('mobileModels');
  const hint=document.getElementById('modelHint');
  let mobile=true;
  try { mobile=localStorage.getItem(key)!=='pc'; } catch {}
  if(!mobile){
    for(const script of document.getElementById('gameScripts').content.querySelectorAll('script[src]')){
      const path=script.getAttribute('src');
      if(/^dist\/(assets|game)\./.test(path))script.setAttribute('src',path.replace('dist/','pc/'));
    }
  }
  function describe(){
    const mode=input.checked?'Mobile':'PC';
    hint.textContent=mobile===input.checked
      ? mode+' buildings and characters'+(mobile?' · Off for PC':' · Higher memory use')
      : 'Reopen app for '+mode+' buildings and characters';
  }
  input.checked=mobile;
  describe();
  input.addEventListener('change',()=>{
    try {
      localStorage.setItem(key,input.checked?'mobile':'pc');
      describe();
    }catch{
      input.checked=!input.checked;
      hint.textContent='Could not save this setting.';
    }
  });
})();
