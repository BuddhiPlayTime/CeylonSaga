import {temple} from './temple.mjs';
import {workshop,random} from '../workshop.mjs';

export async function makeMarketplace(level){
  const rich=level===2,rand=random(691+level);
  const {face,box,beam,lathe,finish}=workshop(rand);
  const ulu=temple(face,beam,box,rand);
  const timber=0xbd592c,edge=0xf18a48,dark=0x77301b,clay=0xb7421c,
    rope=0xffbc57,straw=rich?0xc84820:0xffaf24,peak=rich?2.74:2.94;
  const pole=(a,b,r,c)=>beam(a,b,r,r,c);
  // Ridge stations around the courtyard. Positive offsets point into the yard.
  const front=rich?3.66:3.79,back=rich?-3.15:-3.32;
  const path=[[-3.83,front],[-3.46,-2.51],[-2.69,back],[2.69,back],[3.46,-2.51],[3.83,front]];
  const lengths=[3,1,3,1,3];
  const normals=lengths.map((_,i)=>{
    const dx=path[i+1][0]-path[i][0],dz=path[i+1][1]-path[i][1],l=Math.hypot(dx,dz);
    return [-dz/l,dx/l];
  });
  const joints=path.map((_,i)=>{
    const [a,b]=normals[i-1]||normals[i],[c,d]=normals[i]||normals[i-1];
    const m=1+a*c+b*d;
    return [(a+c)/m,(b+d)/m];
  });
  function station(i,inset,y){
    return [path[i][0]+joints[i][0]*inset,y,path[i][1]+joints[i][1]*inset];
  }
  function at(i,t,inset,y){
    const a=station(i,inset,y),b=station(i+1,inset,y);
    return [a[0]+(b[0]-a[0])*t,y,a[2]+(b[2]-a[2])*t];
  }
  function post([x,,z]){
    box(x,1.04,z,.155,2.07,.155,timber);
    box(x,.107,z,.281,.214,.281,rich?0xd28961:edge);
    box(x,1.88,z,.22,.143,.22,dark);
    box(x,1.936,z,.226,.055,.226,rope);
  }
  // Continuous mitred straw courses, wrapped at the corners and bound to a ridge pole.
  for(const [i,bays] of lengths.entries()){
    const n=bays===1?6:Math.ceil(Math.hypot(path[i+1][0]-path[i][0],path[i+1][1]-path[i][1])*5);
    for(const s of [-1,1]){
      const pt=(u,v,h=0)=>at(i,u,s*v*.939,peak-(peak-1.91)*v+h);
      ulu.slope((t,u,r)=>pt(u,t,r),n,4,s>0);
      pole(pt(0,1),pt(1,1),.115,dark);
      for(let q=0;q<bays;q++){
        const a=q/bays,b=(q+1)/bays;
        pole(pt(a,.7,-.54),pt(a+.22*(b-a),.7,-.12),.087,timber);
        pole(pt(b,.7,-.54),pt(b-.22*(b-a),.7,-.12),.087,timber);
      }
      pole(pt(0,.76,-.078),pt(1,.76,-.078),.115,dark);
      for(let j=0;j<bays;j++)post(at(i,j/bays,s*.655,0));
      if(i===4)post(at(i,1,s*.655,0));
    }
    pole(at(i,0,0,peak+.025),at(i,1,0,peak+.025),.167,timber);
    const ties=bays===1?1:5;
    for(let j=0;j<ties;j++){
      const t=(j+.5)/ties,k=.044/n*5;
      for(const a of [t-k,t+k])pole(at(i,a-k*.79,0,peak+.025),at(i,a+k*.79,0,peak+.025),.217,rope);
    }
    for(const offset of [-.65,-.56]){
      const wall=[at(i,0,offset,.019),at(i,1,offset,.019),at(i,1,offset,1.85),at(i,0,offset,1.85)];
      face(offset<-.6?wall:wall.reverse(),clay);
    }
    for(const y of [.27,1.55])pole(at(i,0,-.603,y),at(i,1,-.603,y),.108,dark);
    for(const y of [.69,1.255]){
      // Build each counter as a flat board regardless of the run's direction.
      const p=(t,a,h)=>at(i,t,a,y+h);
      face([p(0,.57,0),p(1,.57,0),p(1,-.61,0),p(0,-.61,0)],timber);
      pole(p(0,.57,-.058),p(1,.57,-.058),.11,edge);
    }
  }
  for(const i of [2,3]){
    const [x,z]=path[i];
    box(x,peak+.017,z,.26,.28,.26,timber);
    box(x,peak+.059,z,.273,.054,.273,rope);
  }
  // Woven screens and clay kick panels on the two ends.
  for(const i of [0,5]){
    const [x,z]=path[i];
    box(x,.405,z,1.28,.81,.124,clay);
    box(x,1.38,z,1.24,1.09,.089,dark);
    for(let j=-4;j<=4;j++){
      box(x+j*.131,1.36,z+.06,.029,.98,.027,timber);
      box(x,1.36+j*.109,z+.072,1.16,.026,.025,edge,.79);
    }
    for(const y of [.819,1.89])box(x,y,z,1.41,.106,.175,timber);
    for(let row=0;row<3;row++){
      const cap=(t,u,h=0)=>[x+t*u*.927,peak-t*(peak-1.91)+h,z+.36*t];
      const a=row/3,b=(row+1)/3;
      for(let j=0;j<8;j++){
        const l=j/4-1,r=l+.25;
        const A=cap(a,l),B=cap(a,r),C=cap(b,r,.085),D=cap(b,l,.085);
        face(row?[D,C,B,A]:[D,C,A],straw,.85+.22*rand());
        face([D,cap(b+.052,l+.125,0),C],straw);
      }
    }
    for(const s of [-1,1])pole([x,peak-.064,z],[x+s*.82,1.964,z],.115,edge);
  }
  const palette=[0xffde89,0xde3522,0x863679,0xff9821,0x91aa32];
  function bowl([x,y,z],kind,r){
    const profile=[[0,.56],[.49,1],[.54,.84]];
    lathe(x,z,profile.map(([h,w])=>[y+h*r,w*r]),kind%2?0xcf6425:0xe5903c,6);
    const c=palette[kind];
    lathe(x,z,[[y+.48*r,.87*r],[y+.82*r,.48*r],[y+.93*r,0]],c,6);
    if(kind!==0)for(let j=0;j<4;j++){
      const a=j*1.57+kind;
      const u=x+.42*r*Math.cos(a),v=z+.42*r*Math.sin(a);
      const tip=[u,y+1.05*r,v];
      const ring=[[1,0],[0,1],[-1,0],[0,-1]].map(([dx,dz])=>[u+dx*r*.34,y+.7*r,v+dz*r*.34]);
      for(let k=0;k<4;k++)face([ring[(k+1)%4],ring[k],tip],c,1.35);
    }
  }
  function jar([x,,z]){
    lathe(x,z,[[.01,.136],[.19,.251],[.33,.244],[.436,.125],[.495,.167],[.52,.101],[.43,0,.26]],clay,8);
  }
  for(const i of [0,2,4]){
    for(let j=0;j<6;j++){
      const t=(j+.5)/6;
      bowl(at(i,t,.296,1.255),(j+i)%5,.256);
      if(j%2===0)bowl(at(i,t,.319,.69),(i+j+1)%5,.28);
    }
    for(const t of [.095,.91])jar(at(i,t,.562,0));
    const ends=[.267,.733];
    const a=at(i,ends[0],1.117,.606),b=at(i,ends[1],1.117,.606);
    const point=(u,v)=>[a[0]+(b[0]-a[0])*u+normals[i][0]*v,.663,a[2]+(b[2]-a[2])*u+normals[i][1]*v];
    face([point(0,.32),point(1,.32),point(1,-.32),point(0,-.32)],timber);
    for(const s of [-1,1]){
      const p=point(0,.303*s),q=point(1,.303*s);
      pole(p,q,.082,edge);
      const [x,,z]=point(.5+.39*s,0);
      box(x,.321,z,.147,.642,.152,s<0?timber:dark);
      box(x,.069,z,.221,.138,.216,timber);
    }
    for(let j=0;j<4;j++)bowl(point((j+.5)/4,0),(j+i+1)%5,.264);
  }
  for(const sign of [-1,1]){
    const x=sign*3.84;
    box(x,1.94,3.85,1.65,.16,.2,dark);
    box(x,1.47,3.91,.58,.64,.09,clay);
    ulu.carved(x,1.47,3.97,.25);
    for(const side of [-1,1]){
      box(x+side*.67,1,3.79,.16,2,.15,timber);
      box(x+side*.67,.22,3.79,.27,.42,.3,dark);
      pole([x+side*.65,1.47,3.82],[x+side*.27,1.91,3.82],.084,timber);
    }
    const postX=sign*2.35;
    box(postX,1.52,3.62,.132,3.04,.136,dark);
    box(postX,.27,3.62,.36,.54,.36,timber);
    box(postX,2.72,3.62,.95,.089,.096,rope);
    box(postX,2.15,3.62,.72,1.02,.076,0x00746b);
    ulu.carved(postX,2.17,3.68,.28);
    box(postX,1.65,3.62,.74,.08,.085,rope);
  }
  return finish();
}
