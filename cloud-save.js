requireGameOrigin();
(()=>{
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&
    new URLSearchParams(location.search).get('dev')==='true'){
    const script=document.createElement('script');
    script.src='local-tools/missions.js?v=scout-2';
    script.onerror=()=>document.getElementById('loginStatus').textContent='Local mission tools could not load.';
    document.body.append(script);
    return;
  }
  const el=id=>document.getElementById(id);
  const form=el('accountForm'),gate=el('loginGate'),main=document.querySelector('main');
  const status=message=>el('loginStatus').textContent=message;
  const loading=el('villageLoading');
  function progress(percent,message){
    el('villageProgress').value=percent;
    el('villagePercent').textContent=percent+'%';
    if(el('loginStatus').textContent!==message)status(message);
  }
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
  let onlineChannel=null;
  const onlineBadge=el('onlinePlayers');
  async function showOnlinePlayers(userId){
    // Use a stable presence key across tabs without publishing account details.
    const bytes=new TextEncoder().encode('TalesOfLanka/online/'+userId);
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    if(owner!==userId||!active)return;
    const key=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    const channel=client.channel('lanka-online',{config:{presence:{key}}});
    onlineChannel=channel;
    function refresh(){
      if(onlineChannel!==channel)return;
      const state=channel.presenceState();
      onlineBadge.hidden=!state[key]?.length;
      el('onlineCount').textContent=Object.keys(state).length;
    }
    channel.on('presence',{event:'sync'},refresh).subscribe(async status=>{
      if(onlineChannel!==channel)return;
      if(status!=='SUBSCRIBED'){onlineBadge.hidden=true;return;}
      try{
        if(await channel.track({playing:true})==='ok')refresh();
      }catch{onlineBadge.hidden=true;}
    });
  }
  window.fetchScoutBase=async (token,reportId)=>{
    const {data,error}=reportId?await client.rpc('revenge_base',{report_id:reportId}):await client.rpc('scout_base',{after_base:token});
    if(error)throw error;
    return data;
  };
  const table=()=>client.from('player_saves');
  window.sendRaidReport=async(report_id,base_token,won)=>{
    const {error}=await client.rpc('report_raid',{report_id,base_token,won});
    if(error)throw error;
  };
  window.getRaidReports=async()=>{
    const {data,error}=await client.rpc('raid_history');
    if(error)throw error;
    return data;
  };
  window.readRaidReports=async ids=>{
    const {error}=await client.from('raid_reports').update({seen:true}).in('id',ids);
    if(error)throw error;
  };
  const board=el('rankBoard'),rows=el('rankRows'),summary=el('rankSummary');
  let rankRequest=0;
  async function showRanks(page,focusMine=false){
    const request=++rankRequest;
    rows.replaceChildren();
    summary.textContent='Loading rankings…';
    for(const b of board.querySelectorAll('footer button'))b.disabled=true;
    try{
      if(writing)await writing;
      const {data,error}=await client.rpc('global_leaderboard',{page_number:page});
      if(request!==rankRequest)return;
      if(error||!data)throw error;
      const pages=Math.max(1,Math.ceil(data.total/25));
      if(page>pages)return showRanks(pages);
      summary.textContent=(data.myRank?'Your rank #'+data.myRank+' of '+data.total:data.total+' players')+' · Page '+page+' of '+pages;
      for(const player of data.players){
        const row=document.createElement('li');
        row.classList.toggle('mine',player.mine);
        const position=document.createElement('strong');
        position.textContent='#'+player.position;
        if(player.position<=3)position.className='medal rank'+player.position;
        const profile=document.querySelector('#scoutProfile .playerDetails').cloneNode(true);
        const name=profile.querySelector('bdi');
        name.removeAttribute('id');
        name.textContent=player.player_name;
        name.title=player.player_name;
        profile.querySelector('small').textContent='Level '+xpProgress(player.xp).level+(player.mine?' · You':'');
        const xp=document.createElement('span');
        xp.textContent=player.xp.toLocaleString()+' XP';
        row.append(position,document.querySelector('#scoutProfile .royalPortrait').cloneNode(true),profile,xp);
        rows.append(row);
      }
      rows.scrollTop=0;
      if(focusMine)rows.querySelector('.mine')?.scrollIntoView({block:'center'});
      el('rankPrev').disabled=page===1;
      el('rankNext').disabled=page===pages;
      el('rankMine').disabled=!data.myRank;
      el('rankMine').textContent='My rank';
      el('rankPrev').onclick=()=>showRanks(page-1);
      el('rankNext').onclick=()=>showRanks(page+1);
      el('rankMine').onclick=()=>showRanks(Math.ceil(data.myRank/25),true);
    }catch(error){
      if(request!==rankRequest)return;
      console.warn('Rankings unavailable',error);
      summary.textContent='Rankings are unavailable. Please try again.';
      el('rankMine').disabled=false;
      el('rankMine').textContent='Retry';
      el('rankMine').onclick=()=>showRanks(page);
    }
  }
  el('rankButton').onclick=()=>{
    if(!savesReady||scouting||raid||placement||drag)return;
    keys.clear();
    edgePointer=null;
    board.showModal();
    saveGame();
    showRanks(1);
  };
  board.onkeydown=e=>e.stopPropagation();
  board.onclose=()=>{rankRequest++;keys.clear();edgePointer=null;};
  function fail(error){
    status(error.message||'Could not load your village.');
    retry.hidden=false;
    logout.hidden=!owner;
  }
  let baseTime=null,hasRow=false,inFlight=null,conflict=false;
  const journalKey=()=> 'TalesOfLanka.pending.v2.'+owner;
  function remember(entry){
    try{
      localStorage.setItem(journalKey(),JSON.stringify({baseTime,hasRow,inFlight,entry}));
    }catch{}
  }
  function forget(id){
    try{
      if(JSON.parse(localStorage.getItem(journalKey()))?.entry?.id===id)localStorage.removeItem(journalKey());
    }catch{}
  }
  function resumeCloudSave(row){
    hasRow=!!row;
    baseTime=row?.updated_at??null;
    let journal;
    try{journal=JSON.parse(localStorage.getItem(journalKey()))}catch{}
    if(!journal?.entry)return row?.save_data;
    const {entry}=journal;
    const remoteId=row?.save_data?.writeId;
    if(remoteId===entry.id){
      forget(entry.id);
      return row.save_data;
    }
    // Recover only writes based on this cloud version or its acknowledged predecessor.
    if((journal.hasRow===hasRow&&journal.baseTime===baseTime)||
       (journal.inFlight&&journal.inFlight===remoteId)){
      pending=entry;
      return JSON.parse(entry.raw);
    }
    return row?.save_data;
  }
  async function flush(){
    while(active&&pending&&!conflict){
      const entry=pending;
      pending=null;
      inFlight=entry.id;
      remember(entry);
      try{
        const save_data={...JSON.parse(entry.raw),writeId:entry.id};
        const updated_at=new Date(Math.max(Date.now(),(Date.parse(baseTime)||0)+1)).toISOString();
        let query;
        if(hasRow){
          query=table().update({save_data,updated_at}).eq('user_id',owner);
          query=baseTime===null?query.is('updated_at',null):query.eq('updated_at',baseTime);
        }else query=table().insert({user_id:owner,save_data,updated_at});
        const {data,error}=await query.select('updated_at').maybeSingle();
        if(!active)return;
        if(error&&error.code!=='23505')throw error;
        if(!data){
          const {data:latest,error:readError}=await table().select('updated_at,save_data').eq('user_id',owner).maybeSingle();
          if(readError)throw readError;
          if(!active)return;
          if(latest?.save_data?.writeId!==entry.id){
            conflict=true;
            pending??=entry;
            notice('Saving paused. A different village session saved changes. Reload to continue.');
            el('accountPanel').hidden=false;
            el('accountButton').setAttribute('aria-expanded','true');
            return;
          }
          baseTime=latest.updated_at;
        }else baseTime=data.updated_at;
        hasRow=true;
        lastSave=entry.raw;
        inFlight=null;
        if(pending)remember(pending);
        else forget(entry.id);
        notice('Village saved to cloud.');
      }catch(error){
        pending??=entry;
        notice('Sync failed. Retrying on the next autosave. '+error.message);
        return;
      }
    }
  }
  window.queueCloudSave=data=>{
    if(!active||conflict)return;
    const raw=JSON.stringify(data);
    if(!writing&&!pending&&lastSave===raw)return;
    if(pending?.raw!==raw){
      const id=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      pending={id,raw};
    }
    remember(pending);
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
      el('entryTitle').textContent='Loading your village';
      loading.hidden=false;
      progress(0,'Checking your cloud save…');
      const {data,error}=await table().select('save_data,updated_at').eq('user_id',owner).maybeSingle();
      if(error)throw error;
      if(data&&!data.save_data?.version)throw Error('The cloud save is invalid.');
      const scripts=el('gameScripts').content.querySelectorAll('script');
      let loaded=0;
      let description='Preparing the landscape…';
      const stages={
        'build/villager.js':'Loading villagers and soldiers…',
        'build/granary.js':'Loading village buildings…',
        'game.js':'Preparing the village map…',
        'council.js':'Preparing stories and missions…'
      };
      progress(5,description);
      await Promise.all(Array.from(scripts,source=>new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.async=false;
        script.onload=()=>{
          loaded++;
          if(!loading.hidden){
            const next=scripts[loaded]?.getAttribute('src').split('?')[0];
            description=stages[next]||description;
            progress(5+Math.floor(85*loaded/scripts.length),description);
          }
          resolve();
        };
        script.onerror=()=>reject(Error('Game files could not load. Please retry.'));
        script.src=source.getAttribute('src');
        document.body.append(script);
      })));
      if(!owner)return;
      progress(92,data?'Restoring your village…':'Creating your village…');
      active=true;
      notice(data?'Cloud village loaded.':'Creating your village…');
      const village=resumeCloudSave(data);
      if(pending){
        progress(94,'Syncing your latest changes…');
        writing=flush().finally(()=>{writing=null});
        await writing;
        if(conflict)throw Error('Village changed during recovery. Reload to load the latest save.');
        if(pending)throw Error('Your recent village changes are stored on this device. Reconnect and retry to sync them.');
      }
      progress(97,'Preparing the map…');
      await startGame(village,owner);
      el('accountEmailDisplay').textContent=user.email;
      el('accountButton').title='Account · '+name;
      progress(100,'Ready to play');
      await new Promise(resolve=>setTimeout(resolve,200));
      if(!owner)return;
      gate.hidden=true;
      main.hidden=false;
      resize();
      showOnlinePlayers(owner).catch(()=>{onlineBadge.hidden=true;});
      startRaidInbox();
    }catch(error){
      active=false;
      loading.hidden=true;
      el('entryTitle').textContent='Enter the realm';
      fail(error);
    }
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
  document.addEventListener('pointerdown',event=>{
    const panel=el('accountPanel'),button=el('accountButton');
    if(panel.hidden||panel.contains(event.target)||button.contains(event.target))return;
    panel.hidden=true;
    button.setAttribute('aria-expanded','false');
  },true);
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
  // The reward RPC changes the village on the server. Preserve that new inventory.
  window.recordExpeditionXP=async(road,claim)=>{
    const {data:row,error}=await table().select('save_data,updated_at').eq('user_id',owner).single();
    if(error)throw error;
    const village=row.save_data;
    const prior=village.expeditionClaims?.[road];
    if(prior?.claim===claim)return prior;
    const finished=village.granaryTutorial==='recoverTreasure'&&!village.completedMissions?.includes('firstExpedition');
    const reward={claim,finished,xp:xpRewards[road]+(finished?xpRewards.mission:0)};
    const save_data={...village,playerXP:savedXP(village)+reward.xp,
      expeditionClaims:{...village.expeditionClaims,[road]:reward}};
    if(finished){
      save_data.completedMissions=[...village.completedMissions,'firstExpedition'];
      save_data.granaryTutorial='raidWon';
    }
    const updated_at=new Date(Math.max(Date.now(),Date.parse(row.updated_at)+1)).toISOString();
    const result=await table().update({save_data,updated_at}).eq('user_id',owner)
      .eq('updated_at',row.updated_at).select('updated_at').single();
    if(result.error)throw result.error;
    return reward;
  };
  window.replayMission=async mission=>{
    if(conflict)return 'Another session saved changes. Reload to continue.';
    if(!active||scouting||!savesReady)return 'Return home before starting a replay.';
    saveGame();
    await writing;
    if(pending)return 'Waiting for your village to sync. Try again shortly.';
    location.assign(location.pathname+'?replay='+mission);
  };
  logout.onclick=el('signOutButton').onclick=async()=>{
    if(active&&!conflict){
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
      onlineBadge.hidden=true;
      if(onlineChannel)client.removeChannel(onlineChannel);
      onlineChannel=null;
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
