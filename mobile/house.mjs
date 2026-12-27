// Original Android houses. Bake the carpentry, thatch and garden into one indexed draw.
import sharp from 'sharp';
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const unit=a=>mul(a,1/Math.hypot(...a));
const mix=(a,b,t)=>add(a,mul(sub(b,a),t));
const bytes=a=>Buffer.from(a.buffer).toString('base64');
function random(seed){
  return ()=>((seed=seed*16807%2147483647)/2147483647);
}
// Project the finished mesh against a hemisphere of sky directions at build time.
// Bake shelter under eaves, railings and roof courses without runtime shadow passes.
function bakeShelter(position,index,color){
  const size=320, rays=36, n=position.length/3;
  const depth=new Float32Array(size*size), visible=new Float32Array(n);
  const x=new Float32Array(n),y=new Float32Array(n),z=new Float32Array(n);
  for(let k=0;k<rays;k++){
    const az=k*2.399963,co=Math.cos(az),si=Math.sin(az),h=(k+.5)/rays,r=Math.sqrt(1-h*h);
    for(let i=0;i<n;i++){
      const a=position[i*3],b=position[i*3+1]-3.3,c=position[i*3+2],t=a*co+c*si;
      x[i]=(c*co-a*si)*22+size/2;
      y[i]=(b*r-t*h)*22+size/2;
      z[i]=b*h+t*r;
    }
    depth.fill(-Infinity);
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      const bx=x[b]-x[a],by=y[b]-y[a],cx=x[c]-x[a],cy=y[c]-y[a];
      const det=bx*cy-cx*by;
      if(Math.abs(det)<.001)continue;
      const left=Math.ceil(Math.min(x[a],x[b],x[c])),right=Math.max(x[a],x[b],x[c]);
      const bottom=Math.ceil(Math.min(y[a],y[b],y[c])),top=Math.max(y[a],y[b],y[c]);
      for(let v=bottom;v<=top;v++)for(let u=left;u<=right;u++){
        const f=((u-x[a])*cy-(v-y[a])*cx)/det,g=((v-y[a])*bx-(u-x[a])*by)/det;
        if(f<0||g<0||f+g>1)continue;
        const d=z[a]+f*(z[b]-z[a])+g*(z[c]-z[a]);
        const pixel=v*size+u;
        if(d>depth[pixel])depth[pixel]=d;
      }
    }
    for(let i=0;i<n;i++){
      const gap=depth[Math.round(y[i])*size+Math.round(x[i])]-z[i];
      visible[i]+=gap<.06?1:gap>.8?.32:0;
    }
  }
  for(let i=0;i<color.length;i++)color[i]*=.37+.77*visible[Math.floor(i/3)]/rays;
}
async function grain(){
  const rand=random(400), pixels=Buffer.alloc(256*256);
  const strip=Array.from({length:256},()=>rand()*52);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const p=x+Math.sin(y*.039+x*.075)*1.8+Math.sin(y*.09+x*.11)*.4;
    pixels[y*256+x]=Math.min(255,185+strip[Math.round(p)&255]+rand()*18+14*Math.sin(p*.42));
  }
  const data=await sharp(pixels,{raw:{width:256,height:256,channels:1}}).png().toBuffer();
  return 'data:image/png;base64,'+data.toString('base64');
}

export async function makeHouse(level){
  const rich=level===2,rand=random(214+level);
  const position=[],normal=[],color=[],uv=[],index=[];
  const wood=0xb4622c, dark=0x69311b, trim=0xe39143, rope=0xffc975, recess=0x47221a;
  const wall=rich?0xe4914e:0xd79651, tile=rich?0xd17a29:0xf3a53b;
  const eave=rich?2.27:2.12, peak=rich?3.92:3.68, width=rich?2.18:2.06;
  function face(points,c,light=1,values=[1,1,1,1],grain=.15){
    const first=position.length/3;
    const n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
    const offset=rand()*(1-grain);
    points.forEach((v,i)=>{
      position.push(...mul(v,1/.6));normal.push(...n);
      uv.push(offset+(i===1||i===2?grain:0),i>1?.96:.04);
      for(const shift of [16,8,0])color.push((((c>>shift)&255)/255)**2.2*light*values[i]);
    });
    index.push(first,first+1,first+2);
    if(points.length===4)index.push(first,first+2,first+3);
  }
  function beam(a,b,w,d,c,light=1){
    const dir=unit(sub(b,a));
    const right=mul(unit(cross(dir,Math.abs(dir[2])>.96?[1,0,0]:[0,0,1])),w/2);
    const forward=mul(unit(cross(right,dir)),d/2);
    const ring=p=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,z])=>add(add(p,mul(right,x)),mul(forward,z)));
    const lo=ring(a),hi=ring(b);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face([lo[i],lo[j],hi[j],hi[i]],c,light,[.7,.83,1,.91]);
    }
    face(hi,c,light*1.18);face(lo.reverse(),c,light*.6);
  }
  const box=(x,y,z,w,h,d,c,l)=>beam([x,y-h/2,z],[x,y+h/2,z],w,d,c,l);
  function lathe(x,z,profile,c,sides=9){
    let prev;
    for(const [y,r,light=1] of profile){
      const row=Array.from({length:sides},(_,i)=>{
        const a=i*Math.PI*2/sides;return [x+Math.cos(a)*r,y,z+Math.sin(a)*r];
      });
      if(prev)for(let i=0;i<sides;i++){
        const j=(i+1)%sides;
        face([prev[j],prev[i],row[i],row[j]],c,light,[.72,.72,1,1]);
      }
      prev=row;
    }
  }
  // Soft-edged, irregular ground skirt and stone footings.
  for(let i=0;i<28;i++){
    function rim(j){
      const t=j*Math.PI/14,curve=a=>Math.sign(a)*Math.abs(a)**.55;
      return [2.34*curve(Math.sin(t)),.028,2.28*curve(Math.cos(t))];
    }
    face([[0,.03,0],rim(i),rim(i+1)],0x897033,.88,[.32,1,1]);
  }
  for(const x of [-1.54,0,1.54])for(const z of [-1.43,1.03]){
    box(x,.17,z,.41,.32,.39,0x9e7955);
    box(x,.34,z,.26,.39,.26,dark);
  }
  box(0,.46,0,3.58,.25,3.47,dark);
  for(let i=0;i<12;i++)box(-1.65+i*.3,.6,0,.293,.09,3.46,wood,.9+rand()*.34);
  box(0,1.33,-.28,3.24,1.43,2.46,wall);
  for(const s of [-1,1]){
    for(const z of [-1.5,.94,1.62]){
      const x=s*1.59;
      box(x,1.29,z,.19,1.94,.19,wood);
      for(const y of [.63,1.91]){
        box(x,y,z,.24,.13,.24,dark);
        box(x,y+.06,z,.255,.055,.255,rich?rope:trim);
      }
    }
    for(const y of [.71,1.89])box(s*1.64,y,-.24,.12,.13,2.65,wood);
    box(s*1.63,1.36,-.27,.09,.71,1.22,recess);
    for(let i=-3;i<=3;i++)box(s*1.69,1.36,-.27+i*.16,.09,.72,.074,teak());
    box(s*1.68,1,-.27,.16,.08,1.34,trim);
    beam([s*1.59,1.52,1.62],[s*.99,2.11,1.62],.105,.14,trim);
    box(0,2.06,s*1.62,3.76,.18,.2,wood);
  }
  function teak(){return rand()>.5?wood:trim}
  const door=rich?0:.56;
  box(door,1.3,.99,.99,1.41,.14,recess);
  for(let i=-2;i<=2;i++)box(door+i*.16,1.26,1.08,.151,1.19,.085,wood,.78+rand()*.25);
  for(const y of [.79,1.72])box(door,y,1.15,.83,.1,.07,dark);
  box(door+.23,1.26,1.16,.078,.13,.1,rope);
  for(const x of rich?[-1.02,1.02]:[-.8]){
    box(x,1.34,1,.79,.76,.15,dark);
    for(let i=-2;i<=2;i++)box(x+i*.142,1.34,1.1,.063,.61,.07,trim);
    box(x,.95,1.09,.94,.11,.3,wood);
    for(let i=0;i<4;i++)box(x-.32+i*.213,1.13,1.58,.18,.76,.12,teak());
    box(x,1.53,1.58,.94,.105,.19,trim);
  }
  for(let i=0;i<3;i++){
    box(door,.51-i*.18,1.82+i*.237,rich?1.35:1.04,.155,.29,wood);
    box(door,.573-i*.18,1.95+i*.237,rich?1.38:1.06,.047,.063,trim);
  }
  for(const s of [-1,1]){
    const z=s*1.63;
    const g=[[-1.86,2.08,z],[1.86,2.08,z],[0,peak-.06,z]];
    face(s>0?g:g.reverse(),dark);
    for(let i=0;i<7;i++)box(0,2.18+.18*i,z,3.29-i*.425,.143,.11,wood,.81+rand()*.24);
    for(const sign of [-1,1]){
      beam([0,peak,z],[sign*2.02,eave-.1,z],.16,.18,trim);
      beam([0,2.16,z+s*.09],[sign*.68,2.76,z+s*.09],.09,.11,rich?rope:trim);
    }
    box(0,2.71,z+s*.05,.15,1.24,.14,trim);
  }
  // Overlapping courses of split palm thatch. Each fan has a folded crest and a tapered tip.
  for(const s of [-1,1]){
    const roof=(t,z,bump=0)=>[s*width*t,peak-(peak-eave)*t-.13*Math.sin(t*Math.PI)+bump,z];
    const plane=[roof(0,-1.96,-.17),roof(0,1.96,-.17),roof(1,1.96,-.17),roof(1,-1.96,-.17)];
    face(s>0?plane:plane.reverse(),dark);
    const rows=rich?6:5, bundles=rich?16:19;
    for(let row=0;row<rows;row++)for(let j=0;j<bundles;j++){
      const span=4.02/bundles,z=-2.01+(j+.5)*span+(rand()-.5)*.045,half=span*.65;
      const a=row/rows,b=(row+1)/rows+.045+rand()*(rich?.025:.067);
      const c=rand()<.23?(rich?0xe88d31:0xffbe58):tile,l=.77+rand()*.45;
      const top=roof(a,z,.04),tip=roof(b,z+(rand()-.5)*.1,.20+rand()*.056);
      for(const side of [-1,1]){
        const p=roof(a,z+side*half,.012),q=roof(b-.043,z+side*half,.157);
        const f=[p,top,tip,q];
        face(s*side<0?f:f.reverse(),c,l,s*side<0?[.46,.65,1.23,.87]:[.87,1.23,.65,.46],.1);
        const lip=[tip,q,roof(b-.037,z+side*half,-.012),roof(b,tip[2],-.01)];
        face(s*side>0?lip:lip.reverse(),c,l*.52);
        // Split ends of individual palm leaves catch light at the edge.
        const ends=mix(tip,q,.44),root=mix(top,p,.45);
        face([mix(root,ends,.38),mix(tip,q,.21),add(ends,[s*(.045+rand()*.09),-.067,side*.016])],
          rich?0xf5a847:0xffd680,l,[.48,1.12,.78],.03);
      }
    }
  }
  function ridge(z0,z1,r,c){
    const arc=(i,z)=>[r*Math.cos(i*Math.PI/5),peak+.17+r*Math.sin(i*Math.PI/5),z];
    for(let i=0;i<10;i++){
      face([arc(i,z0),arc(i+1,z0),arc(i+1,z1),arc(i,z1)],c);
      if(z1>2.18)face([arc(i,z1),arc(i+1,z1),[0,peak+.17,z1]],trim);
    }
  }
  ridge(-2.2,2.2,.147,wood);
  for(let i=-3;i<=3;i++){
    const z=i*.655;
    ridge(z-.068,z+.067,.156,dark);
    ridge(z-.056,z-.009,.168,rope);
    ridge(z+.009,z+.056,.168,rope);
  }
  for(const s of [-1,1])for(const z of [-2,2])
    beam([s*.35,peak-.18,z],[-s*.2,peak+.37,z],.105,.115,trim);
  if(rich){
    for(let i=-5;i<=5;i++)beam([i*.205,2.85,1.79],[i*.205,2.42,2.36],.18,.215,0xb64920,1+rand()*.4);
    box(0,2.35,2.33,2.39,.135,.15,trim);
    for(const s of [-1,1])beam([s*1.59,1.85,1.62],[s*.94,2.37,2.32],.11,.11,wood);
  }
  for(const x of rich?[-1.02,1.02]:[-.8]){
    for(const y of [.89,1.37])box(x,y,1.66,.82,.071,.075,wood);
    beam([x-.35,.89,1.68],[x+.35,1.37,1.68],.065,.075,trim);
  }
  if(rich){
    for(const s of [-1,1]){
      beam([0,3.35,1.86],[s*.67,2.82,1.86],.075,.085,rope);
      beam([0,2.88,1.86],[s*.28,3.12,1.86],.075,.085,rope);
    }
    for(const x of [-1.57,1.57])for(const y of [.91,1.76])box(x,y,1.62,.214,.09,.22,rope);
  }
  // Woven cane panels, a brass sun motif and suspended oil lamps.
  for(const x of rich?[-1.02,1.02]:[-.8]){
    for(let j=-3;j<=3;j++){
      const a=x+j*.103;
      beam([a,.95,1.69],[a+.105,1.33,1.69],.034,.038,trim);
    }
  }
  const medallionY=rich?3.18:2.54;
  for(let j=0;j<12;j++){
    const tip=(k,r,z)=>[Math.sin(k*Math.PI/6)*r,medallionY+Math.cos(k*Math.PI/6)*r,z];
    face([tip(j,.103,1.91),tip(j+1,.103,1.91),tip(j,0,1.98)],rope);
    face([tip(j-.38,.114,1.91),tip(j+.38,.114,1.91),tip(j,.215,1.92)],trim);
  }
  for(const x of rich?[-.66,.66]:[-.07]){
    box(x,1.93,1.84,.027,.36,.027,dark);
    lathe(x,1.84,[[1.51,.024],[1.58,.104],[1.74,.092],[1.78,.047]],0xffbb34,7);
    lathe(x,1.84,[[1.74,.135],[1.83,.041]],dark,7);
    lathe(x,1.84,[[1.51,.035],[1.55,.107]],trim,7);
  }
  const pots=[[-1.32,1.99,.32],[1.89,1.34,.245],[-1.93,-.22,.22]];
  for(const [x,z,r] of pots){
    lathe(x,z,[[0,r*.52],[r*.43,r*.93,.69],[r*1.06,r],[r*1.56,r*.57,1.22],
      [r*1.68,r*.73],[r*1.8,r*.73,1.3],[r*1.8,r*.49,1.55],[r*1.31,r*.45,.24]],0xc7622d);
  }
  // Painted pottery bands and dark interiors.
  for(const [x,z,r] of pots){
    lathe(x,z,[[r*1.02,r*1.013],[r*1.14,r*.958]],rope,9);
    lathe(x,z,[[r*1.3,r*.46],[r*1.3,.001]],recess,9);
  }
  for(let i=0;i<16;i++){
    const x=-1.95+i*.26,z=1.8+rand()*.31;
    if(Math.abs(x-door)<.67||Math.abs(x+1.32)<.29)continue;
    const r=.095+rand()*.103;
    lathe(x,z,[[.009,r],[.088,r*.91],[.115,.007]],i%2?0xc59665:0x92765d,5);
  }
  for(let i=0;i<17;i++){
    const x=(i%2?1:-1)*(1.82+rand()*.27),z=-1.85+rand()*3.52;
    for(let j=0;j<7;j++){
      const a=j*.898,dx=Math.cos(a),dz=Math.sin(a),h=.21+rand()*.55;
      const p=[x,.045,z],m=[x+dx*.24,h*.75,z+dz*.24],tip=[x+dx*.5,h*.64,z+dz*.5];
      for(const sign of [-1,1]){
        const q=add(m,[dz*.115*sign,-.09,-dx*.115*sign]);
        const f=[p,q,tip,m];
        const side=sign>0?f:f.reverse();
        face([side[0],side[1],side[2]],0x93ad31,.63+rand()*.37);
        face([side[0],side[2],side[3]],0x829e27,.68+rand()*.32);
      }
    }
  }
  // Broad leaves and hibiscus mark the veranda corners at gameplay zoom.
  for(const [x,z] of [[-1.86,1.7],[1.62,1.93],[-1.86,-1.49],[1.95,-1.41]]){
    for(let i=0;i<10;i++){
      const a=i*2.4,dx=Math.sin(a),dz=Math.cos(a),h=.36+rand()*.47;
      const base=[x,.04,z],mid=[x+dx*.29,h*.76,z+dz*.29],tip=[x+dx*.58,h*.62,z+dz*.58];
      for(const side of [-1,1]){
        const q=add(mid,[side*dz*.14,-.085,-side*dx*.14]);
        const green=side===1?0xaaba29:0x8caa27;
        face([base,q,mid],green,1,[.28,.74,1]);
        face([mid,q,tip],green,1,[1,.7,1.28]);
      }
    }
    for(let i=0;i<3;i++){
      const center=[x+rand()*.31-.15,.48+rand()*.17,z+rand()*.35-.16];
      for(let j=0;j<5;j++){
        const petal=t=>add(center,[.115*Math.sin(t*1.257),.085,.115*Math.cos(t*1.257)]);
        face([center,petal(j),petal(j+1)],0xff3821,1.35,[.57,1,1.25]);
      }
    }
  }
  bakeShelter(position,index,color);
  if(position.length/3>65535||!normal.every(Number.isFinite))throw Error("Invalid Android house mesh");
  const attrs={};
  for(const [name,list] of Object.entries({position,normal,color,uv}))attrs[name]=bytes(new Float32Array(list));
  return {attrs,index:bytes(new Uint16Array(index)),color:await grain()};
}
