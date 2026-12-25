requireGameOrigin();
// Original eight-bar themes. Each bar holds a bass note and a short flute phrase.
const mapMusic=(()=>{
  const themes={
    village:{beat:.86,bass:[50,47,43,45,50,43,45,50],phrases:[
      [74,78,81],[83,81,78],[],[76,74,69],[78,81,86],[83,81,78],[76,78,76],[74]]},
    prologue:{beat:1.06,bass:[38,38,34,36,38,41,36,38],phrases:[
      [69,72,74],[],[77,76,74],[67,69],[74,72,69],[65,69,72],[],[69,65,62]]}
  };
  const volume=document.querySelector('#musicVolume');
  const mute=document.querySelector('#musicMute');
  try{
    volume.value=localStorage.getItem('lanka.music.volume')??35;
    mute.checked=localStorage.getItem('lanka.music.mute')==='true';
  }catch{}
  let ctx,master,track,theme,timer,bar,next;
  function settings(){
    if(master)master.gain.setTargetAtTime(mute.checked?0:volume.valueAsNumber/100,ctx.currentTime,.05);
    try{
      localStorage.setItem('lanka.music.volume',volume.value);
      localStorage.setItem('lanka.music.mute',mute.checked);
    }catch{}
  }
  volume.oninput=mute.onchange=settings;
  function unlock(){
    if(!window.AudioContext)return;
    if(!ctx){
      ctx=new AudioContext();
      master=ctx.createGain();
      master.connect(ctx.destination);
      settings();
      ctx.onstatechange=play;
    }
    if(ctx.state==='suspended'&&!document.hidden)ctx.resume().catch(()=>{});
    play();
  }
  for(const event of ['pointerdown','keydown'])addEventListener(event,unlock,{capture:true});
  document.addEventListener('visibilitychange',()=>{
    if(!ctx)return;
    if(document.hidden)ctx.suspend().catch(()=>{});
    else unlock();
  });
  const tracks={
    village:[
      'Musics/wowfoxz-village_sound-585324.mp3',
      'Musics/2019-07-29_-_Elven_Forest_-_FesliyanStudios.com_-_David_Renda.mp3'
    ],
    prologue:['Musics/dont-forget-to-feed-your-demons-maciej-sadowski-main-version-04-00-10986.mp3']
  };
  let audio,currentSource,playlist=[];
  function settings(){
    if(audio)audio.volume=mute.checked?0:volume.valueAsNumber/100;
    try{
      localStorage.setItem('lanka.music.volume',volume.value);
      localStorage.setItem('lanka.music.mute',mute.checked);
    }catch{}
  }
  volume.oninput=settings;
  mute.onchange=settings;
  function unlock(){
    if(!audio)return;
    if(!document.hidden&&audio.paused)audio.play().catch(()=>{});
  }
  for(const event of ['pointerdown','keydown'])addEventListener(event,unlock,{capture:true});
  document.addEventListener('visibilitychange',()=>{
    if(!audio)return;
    if(document.hidden)audio.pause();
    else unlock();
  });
  function fadeOut(element){
    if(!element)return;
    const from=element.volume,begin=performance.now();
    function step(now){
      const progress=Math.min(1,(now-begin)/650);
      element.volume=from*(1-progress);
      if(progress<1)return requestAnimationFrame(step);
      element.pause();
      element.remove();
    }
    requestAnimationFrame(step);
  }
  function loadCurrent(){
    if(!audio||!playlist.length)return;
    audio.src=playlist.shift();
    playlist.push(audio.src);
    audio.load();
    audio.play().catch(()=>{});
  }
  return name=>{
    const paths=tracks[name];
    if(!paths||currentSource===name)return;
    currentSource=name;
    playlist=[...paths];
    const previous=audio;
    audio=new Audio();
    audio.loop=false;
    audio.preload='auto';
    audio.volume=mute.checked?0:volume.valueAsNumber/100;
    audio.dataset.musicSource=name;
    document.body.append(audio);
    settings();
    audio.addEventListener('ended',()=>{
      if(audio.dataset.musicSource===name)loadCurrent();
    });
    loadCurrent();
    fadeOut(previous);
  };
})();
