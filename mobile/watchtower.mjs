import {workshop,random} from './workshop.mjs';

// One static draw for the shared lookout at both levels. Local +Z faces the player.
export async function makeWatchtower(){
  const rand=random(674),{box,beam,face,lathe,finish}=workshop(rand);
  const cedar=0xdf7630,oak=0xf49542,dark=0x9b4823,end=0xf19c4e;
  const brass=0xffbc51,rope=0xffbf5c,stone=0xc49f89,iron=0x766352;
  const signs=[-1,1],tau=2*Math.PI;
  const pole=(a,b,r,c)=>beam(a,b,r,r,c);
  const spread=y=>1.33-.054*y;
  const corners=[[-1,.71],[-.71,1],[.71,1],[1,.71],[1,-.71],[.71,-1],[-.71,-1],[-1,-.71]];
  // Chamfered timbers and two courses of tapered masonry.
  function pillar(a,b,r,R,c){
    const ring=(p,size)=>corners.map(([x,z])=>[p[0]+x*size,p[1],p[2]+z*size]);
    const low=ring(a,r),high=ring(b,R);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      face([low[i],low[j],high[j],high[i]],c,.91+rand()*.21,[.76,.91,1.08,1],.12);
      face([high[i],high[j],b],c,1.12);
    }
  }
  function pin(x,y,z,r=.05,c=brass){
    const edge=i=>[x+r*Math.sin(tau*i/6),y+r*Math.cos(tau*i/6),z];
    for(let i=0;i<6;i++)face([edge(i),edge(i+1),[x,y,z+r*.7]],c);
  }
  const levels=[1.1,3.18,4.93,6.37];
  for(const s of signs)for(const t of signs){
    const foot=(y,r=1.296)=>[s*r,y,t*r];
    pillar(foot(0),foot(.39),.417,.37,stone);
    pillar(foot(.39),foot(.423),.35,.347,0x765649);
    pillar(foot(.423),foot(.794),.372,.297,stone);
    pillar(foot(.794),foot(.84),.297,.27,0xd2aa88);
    pillar(foot(.82,spread(.82)),foot(6.52,spread(6.52)),.216,.173,cedar);
    for(const y of levels.slice(0,3)){
      const x=s*spread(y),z=t*spread(y);
      box(x,y,z,.487,.345,.487,dark);
      for(const dy of [-.114,0,.114]){
        const yy=y+dy;
        pillar([x,yy-.055,z],[x,yy+.008,z],.247,.27,0xcd792f);
        pillar([x,yy+.008,z],[x,yy+.059,z],.27,.247,rope);
      }
      pole([x-.135,y-.16,z+.26],[x+.077,y+.16,z+.26],.044,brass);
    }
  }
  for(const s of signs){
    for(const y of levels.slice(1)){
      const r=spread(y);
      box(0,y,s*r,2*r,.252,.23,cedar);
      box(s*r,y,0,.23,.252,2*r,cedar);
    }
    for(let i=0;i<3;i++){
      const a=levels[i],b=levels[i+1],l=spread(a),h=spread(b);
      for(const t of signs){
        const u=t*.073;
        beam([t*(l-.087),a,s*(l+u)],[-t*(h-.087),b,s*(h+u)],.294,.16,t>0?oak:cedar);
        beam([s*(l+u),a,t*(l-.087)],[s*(h+u),b,-t*(h-.087)],.21,.192,(i%2?oak:cedar));
      }
      if(s>0)pin(0,(a+b)/2,(l+h)/2+.152,.063,iron);
    }
  }

  // Projecting floor joists, plank deck and low battlements.
  for(const x of [-1.02,0,1.02])box(x,6.33,0,.26,.27,2.99,dark);
  for(let i=0;i<11;i++)box((i-5)*.257,6.57,0,.249,.184,2.83,oak,.83+rand()*.39);
  for(const s of signs){
    box(0,6.47,1.394*s,2.97,.24,.196,cedar);
    box(1.394*s,6.47,0,.196,.24,2.97,cedar);
    for(const t of signs){
      const x=s*1.128,z=t*1.128;
      pillar([x,6.46,z],[x,8.69,z],.166,.149,oak);
      for(const y of [6.88,7.32,8.27]){
        box(x,y,z,.405,.161,.405,cedar);
        box(x,y+.099,z,.423,.073,.423,y>8?rope:end);
      }
      pole([x,8.01,z],[x-s*.586,8.59,z],.116,cedar);
      pole([x,8.01,z],[x,8.59,z-t*.577],.116,cedar);
      pin(x,7.31,z+.216,.054,iron);
    }
    for(let j=-3;j<=3;j++){
      box(j*.282,6.918,s*1.17,.267,.532,.131,cedar,.84+rand()*.27);
      if(s<0||Math.abs(j)>1)box(s*1.17,6.918,j*.282,.131,.532,.267,cedar);
    }
    box(0,7.228,s*1.167,2.64,.162,.233,oak);
    if(s<0)box(-1.167,7.228,0,.233,.162,2.64,oak);
    else for(const t of signs)box(1.167,7.228,t*.865,.233,.162,.901,oak);
  }
  // A bell under the upper crossbeam.
  box(0,8.57,0,2.56,.17,.169,cedar);
  box(0,8.37,0,.112,.39,.105,dark);
  lathe(0,0,[[7.71,.237],[7.79,.226],[7.92,.159],[8.14,.141],[8.2,.05],[8.34,.037]],brass,9);
  lathe(0,0,[[7.66,.045],[7.79,.052]],iron,7);

  // Angled ladder enters through a break in the east railing.
  const rail=y=>2.12-.132*y;
  for(const s of signs){
    pole([rail(.05),.05,s*.42],[rail(6.95),6.95,s*.42],.136,cedar);
    for(const y of [1,3.1,5.2,6.6])box(rail(y),y,s*.42,.176,.132,.177,end);
  }
  for(let i=0;i<16;i++){
    const y=.26+i*.406;
    box(rail(y),y,0,.147,.106,.943,oak);
  }
  // Split cedar shingles with laps, metal studs, and raised verge boards.
  const ridge=9.932;
  for(const s of signs){
    const roof=(x,z,lift=0)=>[s*x,ridge-.71*x+lift,z];
    face([roof(0,-1.97),roof(0,1.97),roof(1.93,1.97),roof(1.93,-1.97)],dark);
    for(let row=0;row<5;row++){
      const x=row*.367;
      for(let tile=0;tile<7;tile++){
        const z=-1.915+tile*.55,b=x+.437;
        const tone=rand()>.32?0xed862f:0xe57525;
        const a=roof(x,z,.064),c=roof(b,z,.162),d=roof(b,z+.552,.162);
        face([a,roof(x,z+.552,.064),d,c],tone,.98+rand()*.22,[.59,.71,1.18,1.03],.27);
        face([c,d,roof(b,z+.552,.066),roof(b,z,.066)],cedar);
        face([a,c,roof(b,z,.066),roof(x,z,.008)],dark);
        const stud=roof(b-.107,z+.098,.15);
        lathe(stud[0],stud[2],[[stud[1]-.021,.032],[stud[1]+.031,.022],[stud[1]+.036,.002]],brass,5);
      }
    }
    for(const z of [-1.956,1.956]){
      beam(roof(0,z,.099),roof(2.023,z,.099),.236,.23,oak);
      pole(roof(.056,z,-.049),roof(1.91,z,-.049),.091,dark);
    }
    box(0,8.653,1.14*s,2.81,.151,.21,cedar);
    box(0,9.068,1.14*s,.167,.93,.17,oak);
    for(const t of signs)pole([0,8.7,1.14*s],[t*.726,9.181,1.14*s],.108,cedar);
    box(s*1.84,8.53,0,.143,.18,4.03,cedar);
  }
  box(0,10.092,0,.357,.342,4.29,oak);
  for(const s of signs){
    box(0,10.092,s*2.149,.245,.239,.027,cedar);
    for(const t of signs)pole([t*.29,9.913,s*1.844],[-t*.267,10.347,s*1.844],.165,cedar);
  }
  for(const z of [-1.79,-.65,.65,1.79]){
    for(const delta of [-.063,.024]){
      const point=(i,v)=>[.265*Math.sin(i*tau/10),10.069+.26*Math.cos(i*tau/10),v];
      for(let j=0;j<10;j++){
        const v=z+delta;
        face([point(j,v),point(j+1,v),point(j+1,v+.079),point(j,v+.079)],rope);
      }
    }
  }
  // Crimson field standard draped over the front rail.
  box(0,7.234,1.542,1.61,.129,.132,oak);
  for(const x of [-.69,.69])box(x,7.231,1.413,.09,.169,.409,brass);
  const hem=x=>5.932+Math.abs(x)*.515;
  for(let i=0;i<10;i++){
    const p=(j,d)=>{const x=j*.107-.535;return [x,hem(x)+d,1.614+.028*Math.cos(j*1.8)]};
    face([[p(i,0)[0],7.23,1.597],[p(i+1,0)[0],7.23,1.597],p(i+1,.04),p(i,.04)],0xd0341b,1.16,[.79,.9,1,.87]);
    face([p(i,.05),p(i+1,.05),p(i+1,0),p(i,0)],brass);
  }
  for(const s of signs){
    const z=1.663+s*.015;
    face([[-s*.256,6.478,z],[-s*.163,6.373,z],[s*.323,6.848,z],[s*.362,6.952,z]],0xffcf64,1.48);
    pole([-s*.122,6.373,z],[-s*.307,6.537,z],.057,brass);
    pole([-s*.198,6.448,z],[-s*.347,6.282,z],.052,brass);
  }
  // Supply chest, spare shield and metal boss at the foot of the tower.
  box(0,.504,1.295,.898,1.01,.727,cedar);
  for(let j=-2;j<=2;j++)box(j*.167,.536,1.677,.153,.929,.07,oak);
  for(const y of [.125,1.02])box(0,y,1.29,1.011,.171,.89,cedar);
  for(const x of [-.442,.442])box(x,.58,1.709,.122,.839,.114,cedar);
  let last;
  for(const [r,z,c] of [[.519,1.775,dark],[.534,1.888,iron],[.441,1.929,stone],[.179,1.964,cedar],[.14,2.053,iron],[.002,2.112,stone]]){
    const next=Array.from({length:16},(_,i)=>[r*Math.sin(i*tau/16),.55+r*Math.cos(i*tau/16),z]);
    if(last)for(let j=0;j<16;j++){
      const n=(j+1)%16;
      face([last[j],last[n],next[n],next[j]],c);
    }
    last=next;
  }
  for(let i=0;i<8;i++){
    const edge=(j,r,z)=>[r*Math.sin(j*tau/8),.55+r*Math.cos(j*tau/8),z];
    face([edge(i,.15,2.032),edge(i-.31,.388,1.966),edge(i+.31,.388,1.966)],iron);
  }
  for(let j=0;j<8;j++)pin(Math.sin(j*tau/8)*.479,.55+Math.cos(j*tau/8)*.479,1.92,.03,brass);
  return finish();
}
