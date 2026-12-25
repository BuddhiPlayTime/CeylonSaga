requireGameOrigin();
let scouting=false;
let homeVillage=null,scoutToken=null,searchId=0,noticeTimer;
const findBaseButton=document.querySelector('#findBase');
const nextBaseButton=document.querySelector('#nextBase');
const scoutBar=document.querySelector('#scoutBar');
function scoutNotice(message){
  const notice=document.querySelector('#scoutNotice');
  clearTimeout(noticeTimer);
  notice.textContent=message;
  if(message)noticeTimer=setTimeout(()=>notice.textContent='',5000);
}
function setScoutMode(enabled){
  scouting=enabled;
  cart.visible=!enabled&&!trip.bankWait;
  document.querySelector('main').classList.toggle('scouting',enabled);
  scoutBar.hidden=!enabled;
  edgePointer=null;
}
function returnHome(){
  if(!scouting)return;
  if(siege){withdrawSiege();return;}
  searchId++;
  restoreGame(homeVillage);
  setScoutMode(false);
  homeVillage=scoutToken=null;
  findBaseButton.disabled=nextBaseButton.disabled=false;
  scoutNotice('');
}
function scoutingView(data){
  function requireValid(ok){if(!ok)throw Error('Invalid village')}
  function validPosition(x,z,angle){
    requireValid([x,z,angle].every(Number.isFinite)&&Math.abs(x)<=65&&Math.abs(z)<=65);
  }
  requireValid(typeof data.token==='string'&&Array.isArray(data.sites)&&data.sites.length<=800);
  requireValid(Array.isArray(data.removed)&&data.removed.every(Number.isInteger));
  requireValid(Array.isArray(data.deposits)&&data.deposits.length===stones.length&&
    data.deposits.every(n=>Number.isInteger(n)&&n>=0&&n<=6));
  const sites=data.sites.map(({kind,x,z,angle,height,growth,level})=>{
    validPosition(x,z,angle);
    requireValid(Number.isInteger(kind)&&buildings[kind]&&Number.isFinite(height)&&height>0&&height<=1.01);
    const size=buildings[kind].size,rotated=Math.abs(Math.round(angle/(Math.PI/2)))%2;
    const site={kind,level:level===2?2:1,x,z,angle,height,w:size[rotated]/2,d:size[1-rotated]/2,delivered:0};
    if(kind===1&&Array.isArray(growth)&&growth.length===4){
      site.core=3;
      site.fields=growth.map(g=>({visible:Number.isFinite(g),growth:Number.isFinite(g)?T.MathUtils.clamp(g,0,1):0}));
    }
    return site;
  });
  const palace=sites.find(s=>s.kind===palaceKind);
  requireValid(palace&&Array.isArray(data.units)&&data.units.length>=1);
  function people(list){
    requireValid(Array.isArray(list)&&list.length<=250);
    return list.map(([x,z,angle,archer,horseman,y])=>{
      validPosition(x,z,angle);
      return {x,z,angle,y:archer&&Number.isFinite(y)?T.MathUtils.clamp(y,0,wallHeight):0,archer:archer===true,horseman:horseman===true,built:0,route:[]};
    });
  }
  const walls=(data.walls||[]).map(({x,z,type,dir})=>{
    validPosition(x,z,0);
    requireValid(x%4===0&&z%4===0&&['Tower','Wall','Corner','Gate','Stairs'].includes(type));
    return {x,z,type,dir:Number.isInteger(dir)?dir&3:0,hp:type==='Tower'?900:600};
  });
  return {version:1,sites,walls,units:people(data.units),soldiers:people(data.soldiers||[]),
    camera:[T.MathUtils.clamp(palace.x,-47,47),T.MathUtils.clamp(palace.z,-47,47),48],
    resources:{...supplies},removed:data.removed,deposits:data.deposits};
}
async function findBase(reportId=null){
  if(siege||raid||fallenPalace||placement||kind!==null||relocating||drag||fortMode)return;
  const id=++searchId;
  findBaseButton.disabled=nextBaseButton.disabled=true;
  scoutNotice('Looking for a village…');
  try{
    const data=await fetchScoutBase(scoutToken,reportId);
    if(id!==searchId)return;
    if(raid||fallenPalace||placement||kind!==null||relocating||drag||fortMode||
      document.querySelector('dialog[open],main.briefing'))return scoutNotice('');
    if(!data)return scoutNotice(reportId?'This attacker’s village is no longer available.':scouting?'No other villages available.':'No other players have a village to scout yet.');
    const view=scoutingView(data);
    if(!scouting){
      saveGame();
      homeVillage=structuredClone(snapshot());
      setScoutMode(true);
    }
    try{restoreGame(view)}catch(error){returnHome();scoutNotice('Could not display that village.');return}
    const name=typeof data.ownerName==='string'?data.ownerName.trim().slice(0,32):'';
    document.querySelector('#scoutOwner').textContent=name||'Unnamed village';
    document.querySelector('#scoutProfile small').textContent=Number.isSafeInteger(data.playerXP)&&data.playerXP>=0?
      'Level '+xpProgress(data.playerXP).level:'';
    scoutToken=data.token;
    const attack=document.querySelector('#attackVillage');
    attack.disabled=data.raidVersion!==1||!homeVillage.soldiers.length;
    attack.title=data.raidVersion!==1?'Raid setup required':!homeVillage.soldiers.length?'Train an army first':'Attack this village';
    scoutNotice('');
    if(reportId)return true;
  }catch(error){
    console.error('Scout village failed',error);
    if(id===searchId)scoutNotice(error.code==='PGRST202'?'Scouting needs the Supabase setup.':'Unable to load a village. Please try again.');
  }finally{
    if(id===searchId)findBaseButton.disabled=nextBaseButton.disabled=false;
  }
}
findBaseButton.onclick=nextBaseButton.onclick=()=>findBase();
document.querySelector('#returnHome').onclick=returnHome;
