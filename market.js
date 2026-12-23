const marketPanel=document.querySelector('#marketPanel');
const orderList=document.querySelector('#orderList');
const tradeRates={Wood:10,Stone:8,Food:10,Coal:4};
const roadStops=new T.CatmullRomCurve3(tradeRoad.map(([x,z])=>new T.Vector3(x,0,z))).getSpacedPoints(18);
const farLanding=b=>new T.Vector3(b.side*(b.finish+4),0,b.z);
// Keep the saved stop indices and extend both ends of the trade route.
roadStops[0]=farLanding(villageBridges[0]);
roadStops[roadStops.length-1]=farLanding(villageBridges[1]);
const cart=new T.Group(),wheels=[],legs=[];
cart.wideCart=true;
scene.add(cart);
function makeTrader(){
  const wood=0x985329,edge=0xe29a48,iron=0x443b36,gold=0xf7bb47,hide=0xbf8555;
  const body=new T.Group(),ox=new T.Group(),driver=new T.Group();
  cart.add(body,ox,driver);
  const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  // Bake the decorative pieces into one mesh per moving part.
  function batch(parent,draw){
    const vertices=[],colors=[],normals=[];
    function part(g,tint,x,y,z,rx=0,ry=0,rz=0){
      if(g.index)g=g.toNonIndexed();
      g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
      const c=new T.Color(tint);
      vertices.push(...g.attributes.position.array);
      normals.push(...g.attributes.normal.array);
      for(let i=0;i<g.attributes.position.count;i++)colors.push(c.r,c.g,c.b);
    }
    const box=(x,y,z,w,h,d,c,...r)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,...r);
    const oval=(x,y,z,w,h,d,c,...r)=>part(new T.SphereGeometry(1,12,8).scale(w,h,d),c,x,y,z,...r);
    const cord=(points,r,c)=>part(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),12,r,6,false),c,0,0,0);
    draw(box,oval,cord,part);
    const geometry=new T.BufferGeometry();
    for(const [name,values] of Object.entries({position:vertices,color:colors,normal:normals}))
      geometry.setAttribute(name,new T.Float32BufferAttribute(values,3));
    const mesh=new T.Mesh(geometry,paint);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
  }
  batch(body,(box,oval,cord,part)=>{
    box(0,.63,0,1.48,.17,2.28,wood);
    box(0,.61,0,2,.14,.15,iron);
    box(0,1,.69,1.38,.14,.54,edge);
    for(const side of [-1,1]){
      for(let j=0;j<3;j++)box(side*.7,.77+j*.14,-.19,.085,.122,1.9,j===1?wood:edge);
      for(const z of [-1.04,.41]){
        box(side*.68,1.41,z,.08,1.58,.08,wood);
        for(const y of [1.1,1.93])box(side*.68,y,z,.11,.08,.11,gold);
      }
      box(side*.49,.85,1.76,.08,.09,2.28,wood,-.23);
      cord([[side*.22,1.45,1.13],[side*.53,1.13,1.87],[side*.37,1.25,3.05]],.019,iron);
      oval(side*.32,1.06,-.66,.34,.4,.38,0xe2b46c);
      oval(side*.32,1.44,-.66,.1,.11,.1,0xffda91);
      box(side*.32,1.39,-.66,.19,.05,.18,wood);
    }
    for(let j=0;j<3;j++)box(0,.78+.14*j,-1.11,1.39,.12,.08,j===1?wood:edge);
    for(let i=0;i<9;i++){
      const color=i%2?0xffdf9b:0xb52f20,z=-1.2+i*.2;
      part(new T.CylinderGeometry(.83,.83,.202,20,1,true,-Math.PI/2,Math.PI).scale(1,1,.66),color,0,1.96,z, -Math.PI/2);
      for(const side of [-1,1])oval(side*.826,1.94,z,.034,.125,.108,color);
    }
    for(const z of [-1.305,.505])cord(Array.from({length:13},(_,i)=>[.83*Math.cos(i*Math.PI/12),1.96+.548*Math.sin(i*Math.PI/12),z]),.033,gold);
  });
  batch(driver,(box,oval,cord)=>{
    oval(0,1.39,.75,.29,.39,.23,0x16766b);
    oval(0,1.88,.83,.208,.25,.207,0x9b502c);
    oval(0,2.07,.81,.27,.14,.25,0xffb232);
    oval(0,2.027,.82,.276,.062,.256,0xb83f22,0,0,.13);
    oval(0,1.77,.96,.169,.127,.113,0x38221c);
    for(const side of [-1,1]){
      oval(side*.08,1.91,1.02,.023,.023,.018,iron);
      oval(side*.18,1.12,.93,.165,.15,.29,0xffe1a1);
      oval(side*.2,.84,1.14,.119,.31,.12,0xecc180);
      oval(side*.2,.55,1.2,.1,.08,.16,0x67381e);
      cord([[side*.24,1.59,.74],[side*.33,1.35,.92],[side*.22,1.45,1.14]],.079,0xa95830);
    }
    cord([[-.2,1.68,.84],[0,1.42,.99],[.21,1.29,.87]],.05,gold);
  });
  batch(ox,(box,oval,cord,part)=>{
    oval(0,.99,2.11,.445,.465,.85,hide);
    oval(0,1.31,2.46,.35,.325,.38,0xdeb381);
    oval(0,1.12,2.72,.34,.42,.43,hide);
    oval(0,1.25,3,.298,.345,.42,0xf1d8ac);
    oval(0,1.09,3.34,.255,.17,.17,0x624237);
    box(0,1.19,2.78,1.34,.118,.14,wood);
    for(const side of [-1,1]){
      oval(side*.29,1.39,2.95,.212,.072,.095,hide,0,0,side*.28);
      oval(side*.206,1.33,3.26,.049,.049,.042,0x241911);
      oval(side*.108,1.12,3.48,.039,.03,.023,0x231711);
      cord([[side*.18,1.47,2.96],[side*.4,1.63,2.87],[side*.415,1.83,2.83]],.058,0xffe8b8);
      part(new T.ConeGeometry(.061,.19,8),iron,side*.39,1.91,2.83,0,0,side*.27);
      box(side*.52,1.19,2.78,.085,.15,.17,gold);
    }
    cord([[-.3,1.33,3.02],[0,1.2,3.43],[.3,1.33,3.02]],.028,0xad3021);
    oval(0,1.5,3.22,.075,.064,.07,gold);
  });
  for(const side of [-1,1]){
    const wheel=new T.Group();
    wheel.position.set(side*.86,.62,0);
    cart.add(wheel);wheels.push(wheel);
    batch(wheel,(box,oval,cord,part)=>{
      for(const [r,t,c] of [[.54,.079,wood],[.603,.026,iron],[.49,.025,edge]])
        part(new T.TorusGeometry(r,t,7,32),c,0,0,0,0,Math.PI/2);
      for(let i=0;i<6;i++)box(0,0,0,.065,1,.055,edge,i*Math.PI/6);
      oval(0,0,0,.143,.15,.15,wood);
      oval(side*.12,0,0,.059,.09,.09,gold);
    });
    for(const z of [1.64,2.55]){
      const leg=new T.Group();
      leg.position.set(side*.25,.88,z);
      cart.add(leg);legs.push(leg);
      batch(leg,(box,oval)=>{
        oval(0,-.175,0,.131,.31,.146,hide);
        oval(0,-.56,0,.078,.26,.084,0xe0b580);
        oval(0,-.801,.025,.093,.086,.13,iron);
      });
    }
  }
  return {ox,driver};
}
const traderParts=makeTrader();
let trip,cartPath,stopMarket,waitTime,layout,stepPhase=0;
function restoreTrader(state){
  trip=state?{...state}:{x:roadStops[0].x,z:roadStops[0].z,index:1,dir:1,pass:1};
  if(trip.bankWait){
    const landing=trip.dir===1?roadStops[0]:roadStops.at(-1);
    trip.x=landing.x;trip.z=landing.z;
  }
  cart.position.set(trip.x,0,trip.z);

  cartPath=null;
  stopMarket=null;
  waitTime=trip.bankWait||0;
  cart.visible=!trip.bankWait;
  cart.rotation.y=trip.angle??Math.PI/2;
}
function traderState(){return {...trip,angle:cart.rotation.y,x:cart.position.x,z:cart.position.z}}
restoreTrader();
function nearestStop(site,stops=roadStops){
  let best=Infinity,index=0;
  stops.forEach((p,i)=>{
    const d=(p.x-site.x)**2+(p.z-site.z)**2;
    if(d<best){best=d;index=i;}
  });
  return index;
}
function nextStop(atBank=true){
  if(trip.index+trip.dir<0||trip.index+trip.dir>=roadStops.length){
    trip.dir*=-1;
    trip.pass++;
    if(atBank){
      trip.bankWait=waitTime=4;
      cart.visible=false;
    }
    dirty=true;
  }
  trip.index+=trip.dir;
}
function advanceTrader(dt){
  const markets=placed.filter(s=>s.kind===marketKind&&!s.builder);
  advanceShoppers(dt,markets);
  const now=Date.now();
  for(const site of markets){
    site.orders??=[];
    if(site.orders.some(o=>o.expires<=now))site.orders=site.orders.filter(o=>o.expires>now);
  }
  waitTime=Math.max(0,waitTime-dt);
  if(trip.bankWait)trip.bankWait=waitTime;
  if(waitTime>0)return;
  if(!cartPath||layout!==placed.length||stopMarket&&(stopMarket.x!==trip.mx||stopMarket.z!==trip.mz)){
    layout=placed.length;
    const landing=trip.index===0||trip.index===roadStops.length-1;
    stopMarket=markets.find(s=>s.visited!==trip.pass&&T.MathUtils.clamp(nearestStop(s),1,roadStops.length-2)===trip.index);
    const target=stopMarket||roadStops[trip.index];
    trip.mx=target.x;trip.mz=target.z;
    cartPath=findRoute(cart,null,null,(x,z)=>stopMarket?
      Math.abs(x-target.x)<=target.w+1.6&&Math.abs(z-target.z)<=target.d+1.6:
      landing?x===target.x&&z===target.z:Math.hypot(x-target.x,z-target.z)<1.25);
    if(!cartPath){
      if(stopMarket)stopMarket.visited=trip.pass;
      else if(landing)waitTime=2;
      else nextStop(false);
      return;
    }
  }
  const dest=cartPath.at(-1);
  const dx=dest.x-cart.position.x,dz=dest.z-cart.position.z;
  const distance=Math.hypot(dx,dz),step=Math.min(distance,dt*4);
  if(distance){
    if(!cart.visible){
      cart.rotation.y=Math.atan2(dx,dz);
      cart.visible=true;
    }
    const angle=Math.atan2(dx,dz)-cart.rotation.y;
    cart.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*10);
    cart.position.x+=dx*step/distance;
    cart.position.z+=dz*step/distance;
    for(const wheel of wheels)wheel.rotateX(step/.62);
    stepPhase+=step*4;
    traderParts.ox.position.y=.026*Math.sin(2*stepPhase);
    traderParts.driver.position.y=.014*Math.cos(2*stepPhase);
    dirty=true;
    legs.forEach((leg,i)=>leg.rotation.x=Math.sin(stepPhase)*.38*(i===0||i===3?1:-1));
  }
  if(step===distance)cartPath.pop();
  if(cartPath.length)return;
  cartPath=null;
  if(!stopMarket){nextStop();return;}
  const site=stopMarket;
  site.visited=trip.pass;
  const resource=Object.keys(tradeRates)[Math.floor(Math.random()*4)];
  const gold=[5,10,15][Math.floor(Math.random()*3)];
  site.orders.push({resource,gold:site.level===2?Math.round(gold*1.5):gold,amount:gold*tradeRates[resource],expires:now+120000+Math.floor(Math.random()*60001)});
  waitTime=3;
  scoutNotice('New Marketplace order · '+site.orders.at(-1).amount+' '+resource+' for '+site.orders.at(-1).gold+' Gold');
  saveGame();
}
function trade(site,order){
  if(scouting||site!==selectedBuilding||site.builder||!site.orders.includes(order)||
    Date.now()>=order.expires||supplies[order.resource]<order.amount)return;
  supplies[order.resource]-=order.amount;
  supplies.Gold+=order.gold;
  site.orders.splice(site.orders.indexOf(order),1);
  updateMarketQuest(true);
  updateStock();
  showMarket(site,document.querySelector('#buildingInfo'));
  saveGame();
}
let lastMarket,lastRows;
function showMarket(site,info){
  displayStall(site);
  marketPanel.hidden=false;
  const orders=site.orders??[];
  info.textContent=orders.length+' active orders';
  const key=orders.map(o=>o.expires).join(',');
  if(lastMarket!==site||key!==lastRows){
    lastMarket=site;lastRows=key;
    orderList.replaceChildren();
    if(!orders.length)orderList.textContent='Waiting for the next trader visit';
    for(const order of orders){
      const row=document.createElement('div');
      row.innerHTML='<span><b></b><small></small></span><button>Send</button>';
      row.querySelector('b').textContent=order.amount+' '+order.resource+' → '+order.gold+' Gold';
      row.querySelector('button').onclick=()=>trade(site,order);
      orderList.append(row);
    }
  }
  orders.forEach((order,i)=>{
    const seconds=Math.max(0,Math.ceil((order.expires-Date.now())/1000));
    const row=orderList.children[i],short=order.amount-supplies[order.resource];
    row.querySelector('button').disabled=short>0||!seconds;
    const label=row.querySelector('small');
    const text=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' left'+(short>0?' · Need '+short+' more':'');
    if(label.textContent!==text)label.textContent=text;
  });
}
const stall=document.querySelector('#stall');
const [goods,batch,price,lots]=stall.querySelectorAll('select,input');
const listButton=stall.querySelector('button');
const advice=stall.querySelector('#stallAdvice');
const stallRows=stall.querySelector('#stallListings');
let stallKey='',listingKey='',stallSite;
function suggestedGold(good,size){
  return Math.max(1,Math.floor(size/tradeRates[good]));
}
function purchaseChance(good,size,gold){
  return .4*Math.min(1,suggestedGold(good,size)/gold)**3;
}
function stallOpen(site){
  return !scouting&&!relocating&&site===selectedBuilding&&site?.kind===marketKind&&!site.builder&&placed.includes(site);
}
function displayStall(site){
  const good=goods.value,size=batch.valueAsNumber,gold=price.valueAsNumber,count=lots.valueAsNumber;
  const listings=site.listings??=[];
  const rows=JSON.stringify(listings);
  const key=[good,size,gold,count,supplies[good],rows].join('|');
  if(key===stallKey&&site===stallSite)return;
  const refresh=site!==stallSite||listingKey!==rows;
  stallKey=key;stallSite=site;listingKey=rows;
  stall.querySelector('#stallStock').textContent=supplies[good]+' '+good+' available';
  const valid=[size,gold,count,size*count].every(n=>Number.isSafeInteger(n)&&n>0)&&gold<=10000;
  const existing=listings.find(l=>l.good===good);
  const mismatch=existing&&(existing.size!==size||existing.gold!==gold);
  const chance=100*purchaseChance(good,size,gold);
  const hint=!valid?'Enter positive whole numbers. Gold limit is 10,000.':
    mismatch?'Withdraw this listing before changing its rate.':
    size*count>supplies[good]?'Need '+(size*count-supplies[good])+' more '+good:
    'List '+size*count+' '+good;
  listButton.disabled=!valid||!!mismatch||size*count>supplies[good];
  listButton.title=hint;
  advice.textContent=(valid?'Suggested '+size+' for '+suggestedGold(good,size)+' Gold · '+(chance<1?'<1':Math.round(chance))+'% buy chance · ':'')+hint;
  advice.title=advice.textContent;
  if(!refresh)return;
  stallRows.replaceChildren();
  for(const listing of listings){
    const row=document.createElement('div'),withdraw=document.createElement('button');
    withdraw.type='button';
    const total=listing.lots*listing.size;
    row.title=listing.lots+' × '+listing.size+' '+listing.good+' · '+listing.gold+' Gold per batch';
    row.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40" stroke="#251e16" stroke-width="1.4" stroke-linejoin="round">'+resourceIcons[listing.good]+'</svg>';
    const amount=document.createElement('strong');
    amount.textContent=total;
    withdraw.textContent='×';
    withdraw.title='Withdraw '+total+' '+listing.good;
    withdraw.setAttribute('aria-label',withdraw.title);
    withdraw.onclick=()=>{
      if(!stallOpen(site)||!listings.includes(listing))return;
      supplies[listing.good]+=listing.size*listing.lots;
      listings.splice(listings.indexOf(listing),1);
      updateStock();displayStall(site);saveGame();
    };
    row.append(amount,withdraw);
    stallRows.append(row);
  }
}
stall.onkeydown=e=>{if(e.key!=='Escape')e.stopPropagation()};
stall.oninput=e=>{
  if(e.target===goods){
    batch.value=tradeRates[goods.value];
    price.value=1;lots.value=1;
  }
  if(e.target===batch&&batch.valueAsNumber>0)price.value=suggestedGold(goods.value,batch.valueAsNumber);
  if(stallOpen(selectedBuilding))displayStall(selectedBuilding);
};
stall.onsubmit=e=>{
  e.preventDefault();
  const site=selectedBuilding;
  if(!stallOpen(site))return;
  displayStall(site);
  if(listButton.disabled)return;
  const good=goods.value,size=batch.valueAsNumber,gold=price.valueAsNumber,count=lots.valueAsNumber;
  const existing=site.listings.find(l=>l.good===good);
  supplies[good]-=size*count;
  if(existing)existing.lots+=count;
  else site.listings.push({good,size,gold,lots:count});
  updateStock();displayStall(site);saveGame();
};
function shopAt(site){
  const listings=site.listings;
  if(!listings?.length||scouting)return;
  const i=Math.floor(Math.random()*listings.length),l=listings[i];
  if(Math.random()>=purchaseChance(l.good,l.size,l.gold))return;
  supplies.Gold+=l.gold;
  if(--l.lots===0)listings.splice(i,1);
  updateStock();
  scoutNotice('Sold '+l.size+' '+l.good+' · +'+l.gold+' Gold');
  saveGame();
}

const shoppers=[];
// Split the painted roads at the shared crossroads so visitors can turn there.
const visitorPaths=[tradeRoad,villageRoad].flatMap(road=>{
  const curve=new T.CatmullRomCurve3(road.map(([x,z])=>new T.Vector3(x,0,z)));
  const points=curve.getPoints((road.length-1)*12);
  const junction=nearestStop({x:-4,z:4},points);
  return [points.slice(0,junction+1).reverse(),points.slice(junction)].map(branch=>{
    const stops=[];
    for(const p of branch){
      if(Math.max(Math.abs(p.x),Math.abs(p.z))>villageWalkRadius||touchesRiver(p.x,p.z,1,1))break;
      if(!stops.length||p.distanceTo(stops.at(-1))>=3)stops.push(p);
    }
    return stops;
  });
});
const northRoad=visitorPaths.pop();
visitorPaths.forEach((path,i)=>{
  const b=villageBridges[i];
  path.push(new T.Vector3(b.side*(b.start-1),0,b.z),farLanding(b));
});
let visitorDelay=0;
function resetShoppers(){
  visitorDelay=0;
  for(const u of shoppers){u.visible=false;u.route=[];u.destination=null;}
}
function newShopper(){
  const u=spawnVillager(0,0);
  u.scale.setScalar(.88+Math.random()*.1);
  const head=u.getObjectByName('head');
  if(head){
    const hat=new T.Mesh(new T.ConeGeometry(17,8,12),new T.MeshLambertMaterial({color:0xe6b560}));
    head.updateWorldMatrix(true,false);
    hat.quaternion.copy(head.getWorldQuaternion(new T.Quaternion())).invert();
    hat.position.copy(head.worldToLocal(new T.Vector3(0,2.05*u.scale.y,0)));
    head.add(hat);
  }
  u.shopper=true;
  shoppers.push(u);
  return u;
}
function advanceShoppers(dt,markets){
  if(!markets.length){if(shoppers.some(u=>u.visible))resetShoppers();return;}
  visitorDelay-=dt;
  if(visitorDelay<=0&&shoppers.filter(u=>u.visible).length<5){
    const u=shoppers.find(u=>!u.visible)||newShopper();
    const west=Math.random()<.5?0:2;
    const [entry,exit]=Math.random()<.5?[west,1]:[1,west];
    const detour=Math.random()<.25?northRoad.slice(1).concat(northRoad.slice(0,-1).reverse()):[];
    u.stops=visitorPaths[entry].slice().reverse().concat(detour,visitorPaths[exit].slice(1));
    u.position.copy(u.stops[0]);
    u.rotation.y=-villageBridges[entry].side*Math.PI/2;
    u.visible=true;u.wait=0;u.destination=null;u.route=[];
    u.pace=2.2+Math.random()*.8;
    u.market=Math.random()<.78?markets[Math.floor(Math.random()*markets.length)]:null;
    u.index=1;
    visitorDelay=5+Math.random()*12;
  }
  for(const u of shoppers){
    if(!u.visible)continue;
    if(u.wait>0){u.wait-=dt;u.mixer.update(dt);continue;}
    if(u.destination&&(!markets.includes(u.destination)||u.mx!==u.destination.x||u.mz!==u.destination.z)){
      u.destination=null;u.route=[];
    }
    if(!u.route.length){
      if(u.destination){
        shopAt(u.destination);
        u.destination=null;u.wait=1+Math.random()*2;
        animateUnit(u,dt);
        continue;
      }
      const market=u.market;
      if(market&&markets.includes(market)&&Math.max(1,Math.min(u.stops.length-2,nearestStop(market,u.stops)))===u.index){
        u.market=null;
        u.mx=market.x;u.mz=market.z;
        const path=findRoute(u,null,market);
        if(path){u.route=path;u.destination=market;}
      }
      if(!u.route.length){
        const target=u.stops[u.index++];
        if(!target){u.visible=false;continue;}
        if(u.index===u.stops.length){
          u.route=findRoute(u,target)||[];
          if(!u.route.length){u.index--;u.wait=2;}
        }else{
          const x0=target.x+Math.random()*1.2-.6,z0=target.z+Math.random()*1.2-.6;
          u.route=findRoute(u,null,null,(x,z)=>Math.hypot(x-x0,z-z0)<1.25)||[];
        }
      }
    }
    if(u.route.length){
      const p=u.route.at(-1),dx=p.x-u.position.x,dz=p.z-u.position.z;
      const d=Math.hypot(dx,dz),step=Math.min(d,dt*u.pace);
      if(d){
        const angle=Math.atan2(dx,dz)-u.rotation.y;
        u.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*12);
        u.position.x+=step*dx/d;u.position.z+=step*dz/d;
      }
      if(step===d)u.route.pop();
    }
    animateUnit(u,dt);
  }
}
