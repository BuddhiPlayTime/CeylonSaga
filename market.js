const marketPanel=document.querySelector('#marketPanel');
const orderList=document.querySelector('#orderList');
const tradeRates={Wood:10,Stone:8,Food:10,Coal:4};
const roadStops=new T.CatmullRomCurve3(tradeRoad.map(([x,z])=>new T.Vector3(x,0,z))).getSpacedPoints(18);
const cart=new T.Group(),wheels=[];
scene.add(cart);
function cartPart(geometry,color,x,y,z,parent=cart){
  const part=new T.Mesh(geometry,new T.MeshLambertMaterial({color}));
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}
function plank(x,y,z,w,h,d,color=0x965326,parent){
  return cartPart(new T.BoxGeometry(w,h,d),color,x,y,z,parent);
}
function oval(x,y,z,w,h,d,color){
  const part=cartPart(new T.SphereGeometry(1,10,8),color,x,y,z);
  part.scale.set(w,h,d);
}
plank(0,.64,0,1.42,.18,2.15);
for(const side of [-1,1]){
  plank(side*.67,.88,0,.1,.43,2.15);
  plank(side*.46,.72,1.65,.08,.08,2);
  const wheel=cartPart(new T.TorusGeometry(.55,.085,6,20),0x51321b,side*.8,.62,0);
  wheel.rotation.y=Math.PI/2;
  wheels.push(wheel);
  for(let i=0;i<4;i++)plank(0,0,0,.065,1.07,.07,0xba7935,wheel).rotation.z=i*Math.PI/4;
  cartPart(new T.SphereGeometry(.13,8,6),0xf5bf50,0,0,0,wheel);
  for(const z of [-.88,.21])plank(side*.62,1.42,z,.065,1.6,.065);
  oval(side*.31,1,-.43,.32,.37,.39,0xe4ba69);
}
for(let i=-3;i<=3;i++)plank(i*.235,2.14-.025*i*i,-.37,.25,.09,1.6,i%2?0xf3cf80:0xb63e26).rotation.z=-i*.18;
// Seated trader and draught ox.
oval(0,1.21,.71,.32,.47,.25,0x21877b);
oval(0,1.78,.73,.23,.26,.22,0x97512e);
oval(0,1.97,.72,.3,.15,.29,0xffbe40);
oval(0,.94,2.1,.44,.46,.85,0xb5875e);
oval(0,1.17,2.87,.31,.35,.44,0xdeb987);
oval(0,1.07,3.22,.23,.15,.16,0x573a2c);
const legs=[];
for(const side of [-1,1]){
  plank(side*.18,.71,1.1,.21,.65,.22,0x493329);
  plank(side*.31,1.29,1,.14,.14,.62,0x97512e);
  cartPart(new T.ConeGeometry(.09,.48,8),0xffebbf,side*.29,1.55,2.88).rotation.z=-side*.6;
  oval(side*.21,1.27,3.14,.045,.045,.045,0x23190f);
  for(const z of [1.65,2.55])legs.push(plank(side*.24,.43,z,.16,.83,.16,0x916443));
}
let trip,cartPath,stopMarket,waitTime,layout,stepPhase=0;
function restoreTrader(state){
  trip=state?{...state}:{x:-51,z:-15,index:1,dir:1,pass:1};
  cart.position.set(trip.x,0,trip.z);

  cartPath=null;
  stopMarket=null;
  waitTime=0;
}
function traderState(){return {...trip,x:cart.position.x,z:cart.position.z}}
restoreTrader();
function nearestStop(site){
  let best=Infinity,index=0;
  roadStops.forEach((p,i)=>{
    const d=(p.x-site.x)**2+(p.z-site.z)**2;
    if(d<best){best=d;index=i;}
  });
  return index;
}
function nextStop(){
  if(trip.index+trip.dir<0||trip.index+trip.dir>=roadStops.length){
    trip.dir*=-1;
    trip.pass++;
    waitTime=4;
  }
  trip.index+=trip.dir;
}
function advanceTrader(dt){
  const markets=placed.filter(s=>s.kind===marketKind&&!s.builder);
  const now=Date.now();
  for(const site of markets){
    site.orders??=[];
    if(site.orders.some(o=>o.expires<=now))site.orders=site.orders.filter(o=>o.expires>now);
  }
  if((waitTime-=dt)>0)return;
  if(!cartPath||layout!==placed.length||stopMarket&&(stopMarket.x!==trip.mx||stopMarket.z!==trip.mz)){
    layout=placed.length;
    stopMarket=markets.find(s=>s.visited!==trip.pass&&nearestStop(s)===trip.index);
    const target=stopMarket||roadStops[trip.index];
    trip.mx=target.x;trip.mz=target.z;
    cartPath=findRoute(cart,null,null,(x,z)=>stopMarket?
      Math.abs(x-target.x)<=target.w+1.6&&Math.abs(z-target.z)<=target.d+1.6:
      Math.hypot(x-target.x,z-target.z)<1.25);
    if(!cartPath){
      if(stopMarket)stopMarket.visited=trip.pass;
      else nextStop();
      return;
    }
  }
  const dest=cartPath.at(-1);
  const dx=dest.x-cart.position.x,dz=dest.z-cart.position.z;
  const distance=Math.hypot(dx,dz),step=Math.min(distance,dt*4);
  if(distance){
    const angle=Math.atan2(dx,dz)-cart.rotation.y;
    cart.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*10);
    cart.position.x+=dx*step/distance;
    cart.position.z+=dz*step/distance;
    for(const wheel of wheels)wheel.rotateZ(-step/.55);
    stepPhase+=step*4;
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
