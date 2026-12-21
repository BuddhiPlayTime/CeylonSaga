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
  const victoryKey=()=> 'TalesOfLanka.raidWon.v1.'+owner;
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
    if(data.palaceRaidWon)try{localStorage.setItem(victoryKey(),'1')}catch{}
    const raw=JSON.stringify(data);
    try{localStorage.setItem('TalesOfLanka.save.v1.'+owner,raw)}catch{}
    if(!writing&&!pending&&lastSave===raw)return;
    pending=JSON.parse(raw);
    if(!writing)writing=flush().finally(()=>{writing=null});
  };
  function chooseName(user){
    const existing=user.user_metadata?.in_game_name;
    if(typeof existing==='string'&&/[\p{L}\p{N}]/u.test(existing))return existing.trim();
    const prompt=el('nameForm'),input=el('playerName'),button=prompt.querySelector('button');
    el('entryTitle').textContent='Choose your name';
    status('Players will see this name when they scout your village.');
    prompt.hidden=false;
    logout.hidden=false;
    input.focus();
    return new Promise(resolve=>{
      prompt.onsubmit=async event=>{
        event.preventDefault();
        if(button.disabled||owner!==user.id)return;
        const name=input.value.trim().replace(/\s+/g,' ');
        if(!/[\p{L}\p{N}]/u.test(name)||name.length>32||/[\u202a-\u202e\u2066-\u2069]/u.test(name)){
          status('Enter up to 32 characters, including a letter or number.');
          input.focus();
          return;
        }
        input.disabled=button.disabled=logout.disabled=true;
        status('Saving your name…');
        try{
          const {data,error}=await client.auth.updateUser({data:{in_game_name:name}});
          if(error)throw error;
          if(data.user.id!==owner||data.user.user_metadata?.in_game_name!==name)
            throw Error('Your name could not be saved. Please try again.');
          prompt.hidden=logout.hidden=true;
          prompt.onsubmit=null;
          el('entryTitle').textContent='Enter the realm';
          resolve(name);
        }catch(error){
          status(error.message||'Could not save your name. Please try again.');
        }finally{
          input.disabled=button.disabled=logout.disabled=false;
          if(!prompt.hidden)input.focus();
        }
      };
    });
  }
  async function openVillage(user){
    if(owner)return;
    owner=user.id;
    form.hidden=true;
    form.reset();
    try{
      const name=await chooseName(user);
      if(owner!==user.id)return;
      el('playerDisplayName').textContent=el('accountName').textContent=name;
      status('Loading your village…');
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
      notice(data?'Cloud village loaded.':'Creating your village…');
      const village=data?.save_data;
      if(village?.prologueCompleted){
        let won=village.palaceRaidWon===true||village.granaryTutorial==='raidWon';
        try{
          const cached=JSON.parse(localStorage.getItem('TalesOfLanka.save.v1.'+owner)||'null');
          won ||= localStorage.getItem(victoryKey())==='1'||cached?.palaceRaidWon===true||cached?.granaryTutorial==='raidWon';
        }catch{}
        if(won){
          village.palaceRaidWon=true;
          try{localStorage.setItem(victoryKey(),'1')}catch{}
        }
      }
      await startGame(village);
      el('accountEmailDisplay').textContent=user.email;
      el('accountButton').title='Account · '+name;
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
    status(create?'Creating account…':'Signing in…');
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
  window.expeditionStatus=async()=>{
    const {data,error}=await client.rpc('expedition_status');
    if(error||!data)throw error||new Error('Missing cooldowns');
    return data;
  };
  window.bankTreasure=async(road,claim)=>{
    const {data,error}=await client.rpc('claim_expedition',{p_route:road,p_claim:claim});
    if(error)throw error;
    return data;
  };
  window.replayMission=async mission=>{
    if(!active||scouting||!savesReady)return 'Return home before starting a replay.';
    saveGame();
    await writing;
    if(pending)return 'Waiting for your village to sync. Try again shortly.';
    location.assign(location.pathname+'?replay='+mission);
  };
  el('replayArrival').onclick=async()=>{
    const error=await replayMission('arrival');
    if(error)notice(error);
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
