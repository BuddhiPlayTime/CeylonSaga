(()=>{
  const el=id=>document.getElementById(id);
  const form=el('accountForm'),gate=el('loginGate'),main=document.querySelector('main');
  const status=message=>el('loginStatus').textContent=message;
  const notice=message=>el('cloudStatus').textContent=message;
  const retry=el('retryLogin'),logout=el('switchUser');
  retry.onclick=()=>location.reload();
  const authReturn=[location.hash.slice(1),location.search.slice(1)]
    .map(value=>new URLSearchParams(value)).find(params=>params.has('error'));
  const client=globalThis.supabase?.createClient(cloudConfig.url,cloudConfig.publishableKey);
  if(!client){
    status('Could not connect to Supabase. Check your connection and retry.');
    retry.hidden=false;
    return;
  }
  let owner=null,active=false,pending=null,writing=null,lastSave=null;
  window.fetchScoutBase=async token=>{
    const {data,error}=await client.rpc('scout_base',{after_base:token});
    if(error)throw error;
    return data;
  };
  const table=()=>client.from('player_saves');
  function fail(error){
    status(error.message||'Could not load your village.');
    retry.hidden=false;
    logout.hidden=!owner;
  }
  async function flush(){
    while(active&&pending){
      const data=pending;
      pending=null;
      try{
        const {error}=await table().upsert({user_id:owner,save_data:data,updated_at:new Date().toISOString()},{onConflict:'user_id'});
        if(error)throw error;
        lastSave=JSON.stringify(data);
        notice('Village saved to cloud.');
      }catch(error){
        pending??=data;
        notice('Sync failed. Retrying on the next autosave. '+error.message);
        return;
      }
    }
  }
  window.queueCloudSave=data=>{
    if(!active)return;
    const raw=JSON.stringify(data);
    try{localStorage.setItem('TalesOfLanka.save.v1.'+owner,raw)}catch{}
    if(!writing&&!pending&&lastSave===raw)return;
    pending=JSON.parse(raw);
    if(!writing)writing=flush().finally(()=>{writing=null});
  };
  async function openVillage(user){
    if(owner)return;
    owner=user.id;
    form.hidden=true;
    form.reset();
    status('Loading your villageâ€¦');
    try{
      const {data,error}=await table().select('save_data').eq('user_id',owner).maybeSingle();
      if(error)throw error;
      if(data&&!data.save_data?.version)throw Error('The cloud save is invalid.');
      const scripts=el('gameScripts').content.querySelectorAll('script');
      await Promise.all(Array.from(scripts,source=>new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.async=false;
        script.onload=resolve;
        script.onerror=()=>reject(Error('Game files could not load. Please retry.'));
        script.src=source.getAttribute('src');
        document.body.append(script);
      })));
      if(!owner)return;
      active=true;
      notice(data?'Cloud village loaded.':'Creating your villageâ€¦');
      startGame(data?.save_data);
      el('accountEmailDisplay').textContent=user.email;
      el('accountButton').title='Account Â· '+user.email;
      gate.hidden=true;
      main.hidden=false;
      resize();
    }catch(error){active=false;fail(error)}
  }
  const resend=el('resendEmail');
  const options=location.protocol.startsWith('http')?
    {emailRedirectTo:location.origin+location.pathname}:{};
  const buttons=form.querySelectorAll('button');
  const disableLogin=disabled=>buttons.forEach(button=>button.disabled=disabled);
  el('googleLogin').onclick=async()=>{
    if(!options.emailRedirectTo)return status('Open the game on a web server to use Google sign-in.');
    disableLogin(true);
    status('Connecting to Google…');
    try{
      const {error}=await client.auth.signInWithOAuth({
        provider:'google',
        options:{redirectTo:options.emailRedirectTo}
      });
      if(error)throw error;
    }catch(error){
      status(error.message||'Google sign-in failed. Please try again.');
      disableLogin(false);
    }
  };
  window.addEventListener('pageshow',event=>{
    if(event.persisted&&!owner){
      disableLogin(false);
      status('Sign in to continue your village or create an account.');
    }
  });
  resend.onclick=async()=>{
    const email=el('accountEmail');
    if(!email.reportValidity())return;
    resend.disabled=true;
    try{
      const {error}=await client.auth.resend({type:'signup',email:email.value.trim(),options});
      status(error?error.message:'Check your inbox and open the newest confirmation link.');
    }catch(error){status(error.message)}
    finally{resend.disabled=false}
  };
  async function login(create){
    if(!form.reportValidity())return;
    const credentials={email:el('accountEmail').value.trim(),password:el('accountPassword').value};
    disableLogin(true);
    status(create?'Creating accountâ€¦':'Signing inâ€¦');
    try{
      const {data,error}=create?await client.auth.signUp({...credentials,options}):await client.auth.signInWithPassword(credentials);
      resend.hidden=!(error?.code==='email_not_confirmed'||(create&&!error&&!data.session));
      if(error)throw error;
      if(data.session)await openVillage(data.session.user);
      else status('Check your email to confirm your account, then sign in.');
    }catch(error){status(error.message)}
    finally{disableLogin(false)}
  }
  form.onsubmit=e=>{e.preventDefault();login(false)};
  el('signUpButton').onclick=()=>login(true);
  el('accountButton').onclick=()=>{
    const panel=el('accountPanel');
    panel.hidden=!panel.hidden;
    el('accountButton').setAttribute('aria-expanded',String(!panel.hidden));
  };
  logout.onclick=el('signOutButton').onclick=async()=>{
    if(active){
      saveGame();
      await writing;
      if(pending)return notice('Sign out paused. Your latest changes have not synced. Try again when online.');
    }
    const {error}=await client.auth.signOut({scope:'local'});
    if(error)(active?notice:status)(error.message);
  };
  client.auth.onAuthStateChange((event,session)=>{
    if(owner&&(event==='SIGNED_OUT'||(session&&session.user.id!==owner))){
      active=false;
      owner=null;
      main.hidden=true;
      location.reload();
    }
  });
  client.auth.getSession().then(({data,error})=>{
    if(error)throw error;
    if(data.session)return openVillage(data.session.user);
    if(authReturn){
      status(authReturn.get('error_description')||'Sign-in was cancelled or failed. Please try again.');
      history.replaceState(history.state,'',location.pathname);
    }else status('Sign in to continue your village or create an account.');
    form.hidden=false;
  }).catch(fail);
})();
